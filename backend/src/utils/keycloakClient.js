// Keycloak SSO 客户端封装（方法实例化：每个方法的连接配置存 auth_methods.config）
// - 每实例独立 issuer discovery 懒加载单例 + 失败熔断（5 分钟内不再重试）
// - 配置变更（签名比对）时自动重建 client
// - 已绑定账号按已验证的 issuer + sub 匹配；首次开户遵守方法的角色配置。
const { Issuer, generators } = require('openid-client')
const bcrypt = require('bcryptjs')
const crypto = require('crypto')
const db = require('../config/database')
const linking = require('./keycloakLink')

const BREAKER_MS = 5 * 60 * 1000

// 每实例独立缓存：key → { signature, client, discoveryPromise, breakerUntil }
const methodClients = new Map()

const configSignature = (config) => JSON.stringify(config || {})

// 用实例配置创建（或复用缓存的）OIDC client
const getMethodClient = async (methodKey, config) => {
  if (!config || !config.issuer || !config.clientId || !config.clientSecret) {
    throw new Error(`登录方法 ${methodKey} 连接配置不完整`)
  }

  const signature = configSignature(config)
  let entry = methodClients.get(methodKey)
  if (entry && entry.signature !== signature) {
    // 配置已变更：丢弃缓存（保留熔断状态防止配置错误时反复 discovery）
    entry = { ...entry, signature, client: null, discoveryPromise: null }
    methodClients.set(methodKey, entry)
  }
  if (!entry) {
    entry = { signature, client: null, discoveryPromise: null, breakerUntil: 0 }
    methodClients.set(methodKey, entry)
  }
  if (Date.now() < entry.breakerUntil) {
    throw new Error('Keycloak 暂不可用（熔断中）')
  }
  if (entry.client) return entry.client

  if (!entry.discoveryPromise) {
    entry.discoveryPromise = (async () => {
      const issuer = await Issuer.discover(config.issuer)
      return new issuer.Client({
        client_id: config.clientId,
        client_secret: config.clientSecret,
        response_types: ['code']
      })
    })()
    try {
      entry.client = await entry.discoveryPromise
    } catch (error) {
      // 熔断：一段时间内直接走降级分支
      entry.breakerUntil = Date.now() + BREAKER_MS
      entry.discoveryPromise = null
      throw error
    }
  } else {
    entry.client = await entry.discoveryPromise
  }
  return entry.client
}

// 实例是否可用（未熔断）——用于状态提示
const isMethodAvailable = (methodKey) => {
  const entry = methodClients.get(methodKey)
  return !entry || Date.now() >= entry.breakerUntil
}

const claimText = value => typeof value === 'string' ? value.trim() : ''
const extractClaims = (claims) => ({
  sub: claims.sub,
  preferredUsername: claimText(claims.preferred_username) || claims.sub,
  email: claimText(claims.email) || null,
  givenName: claims.given_name || '',
  familyName: claims.family_name || ''
})

const logActivity = async ({ userId, action, description, req, connection }) => {
  await connection.execute(
    'INSERT INTO activity_logs (user_id, action, resource_type, description, ip_address, user_agent) VALUES (?, ?, ?, ?, ?, ?)',
    [userId, action, 'auth', description, req.ip || req.connection?.remoteAddress || null, req.get('User-Agent') || null]
  ).catch(() => {})
}

const findIdentity = async (connection, issuer, subject) => {
  const [rows] = await connection.execute(
    `SELECT u.id, u.username, u.email, u.role
       FROM oidc_identities i JOIN users u ON u.id = i.user_id
      WHERE i.issuer = ? AND i.subject = ?`, [issuer, subject]
  )
  return rows[0] || null
}

const resolveSsoUser = async ({ claims, method, req }) => {
  // callback() validated the issuer, audience, nonce, and signature before this point.
  const issuer = claims.iss
  const { sub, preferredUsername, email, givenName, familyName } = extractClaims(claims)
  if (typeof issuer !== 'string' || !issuer || typeof sub !== 'string' || !sub ||
      Buffer.byteLength(issuer) > 1024 || Buffer.byteLength(sub) > 255) return null

  const existing = await findIdentity(db, issuer, sub)
  if (existing) return { user: existing, created: false, claimed: false }
  // 已有账号优先于建户开关。用户名和分组都不能证明账号归属。
  const [reserved] = await db.execute(
    `SELECT u.id, u.email, u.auth_provider, u.keycloak_id, i.user_id AS mapped
       FROM users u LEFT JOIN oidc_identities i ON i.user_id = u.id
      WHERE u.email = ? OR (u.keycloak_id = ? AND i.user_id IS NULL) LIMIT 2`, [email, sub]
  )
  if (reserved.length) {
    const candidate = reserved[0]
    const legacy = candidate.keycloak_id === sub
    const local = !candidate.keycloak_id && candidate.auth_provider === 'local' &&
      email && candidate.email?.toLowerCase() === email.toLowerCase()
    if (reserved.length === 1 && !candidate.mapped && (legacy || local)) {
      const result = await linking.claim({
        userId: candidate.id, email: candidate.email, issuer, subject: sub, legacy,
        preferredUsername: claimText(claims.preferred_username) || email,
        verified: claims.email_verified === true,
        methodKey: method.key, methodName: method.displayName,
        issuerUrl: method.config.issuer, clientId: method.config.clientId
      })
      if (result) return result
    }
    // 另一个回调可能刚好在两次查询之间完成认领。只能复用同一签发者下的同一身份。
    const concurrent = await findIdentity(db, issuer, sub)
    return concurrent ? { user: concurrent, created: false, claimed: false } : { error: 'identity_conflict' }
  }
  const { autoCreate, autoCreateRole } = method
  if (!autoCreate) return null
  if (!email || claims.email_verified !== true) return { error: 'email_unverified' }

  const role = ['admin', 'editor', 'viewer'].includes(autoCreateRole) ? autoCreateRole : 'viewer'
  const unusablePassword = await bcrypt.hash(crypto.randomBytes(48).toString('hex'), 12)
  const connection = await db.getConnection()
  try {
    await connection.beginTransaction()
    const baseName = preferredUsername.slice(0, 50)
    let username = baseName
    let suffix = 1
    while (true) {
      const [rows] = await connection.execute('SELECT id FROM users WHERE username = ? LIMIT 1', [username])
      if (!rows.length) break
      const number = String(++suffix)
      username = baseName.slice(0, 50 - number.length) + number
    }
    const [result] = await connection.execute(
      `INSERT INTO users (username, email, password, role, first_name, last_name, language, auth_provider, last_login)
       VALUES (?, ?, ?, ?, ?, ?, 'zh-CN', 'keycloak', NOW())`,
      [username, email, unusablePassword, role, givenName || null, familyName || null]
    )
    const user = { id: result.insertId, username, email, role }
    await connection.execute(
      'INSERT INTO oidc_identities (user_id, issuer, subject) VALUES (?, ?, ?)', [user.id, issuer, sub]
    )
    await connection.commit()
    await logActivity({ userId: user.id, action: 'create', description: `[Keycloak] SSO 首次登录创建账号 ${username}（角色 ${role}）`, req, connection })
    return { user, created: true, claimed: false }
  } catch (error) {
    await connection.rollback()
    if (error.code !== 'ER_DUP_ENTRY') throw error
    const user = await findIdentity(connection, issuer, sub)
    return user ? { user, created: false, claimed: false } : null
  } finally {
    connection.release()
  }
}

// OIDC 一次性 state / 一次性 exchange code 的内存存储（单实例部署）
const oidcStates = new Map()
const ssoCodes = new Map()

const TTL_STATE = 10 * 60 * 1000
const TTL_CODE = 60 * 1000

// 定时清理过期条目
setInterval(() => {
  const now = Date.now()
  for (const [key, val] of oidcStates) {
    if (val.expiresAt <= now) oidcStates.delete(key)
  }
  for (const [key, val] of ssoCodes) {
    if (val.expiresAt <= now) ssoCodes.delete(key)
  }
}, 5 * 60 * 1000).unref()

const createOidcState = (methodKey) => {
  const state = generators.state()
  const codeVerifier = generators.codeVerifier()
  const entry = {
    methodKey,
    nonce: generators.nonce(),
    codeVerifier,
    codeChallenge: generators.codeChallenge(codeVerifier),
    expiresAt: Date.now() + TTL_STATE
  }
  oidcStates.set(state, entry)
  return { state, ...entry }
}

const consumeOidcState = (state) => {
  const entry = oidcStates.get(state)
  // 无论成败立即删除，防重放
  oidcStates.delete(state)
  if (!entry || entry.expiresAt <= Date.now()) return null
  return entry
}

const createSsoCode = (userId) => {
  const code = crypto.randomBytes(32).toString('base64url')
  ssoCodes.set(code, { userId, expiresAt: Date.now() + TTL_CODE, used: false })
  return code
}

// 一次性核销 exchange code（Node 单线程下「检查并置 used」原子安全）
const consumeSsoCode = (code) => {
  const entry = ssoCodes.get(code)
  ssoCodes.delete(code)
  if (!entry || entry.used || entry.expiresAt <= Date.now()) return null
  entry.used = true
  return entry.userId
}

module.exports = {
  isMethodAvailable,
  getMethodClient,
  extractClaims,
  resolveSsoUser,
  createOidcState,
  consumeOidcState,
  createSsoCode,
  consumeSsoCode
}
