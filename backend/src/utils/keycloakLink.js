// 只有已验证的 OIDC 回调能发起绑定。浏览器持有 HttpOnly Cookie 和页面确认码，
// 账号、签发者和 subject 均保留在服务端，不能由表单指定。
const crypto = require('crypto')
const withTransaction = require('./withTransaction')

const pending = new Map()
const lifetime = 5 * 60 * 1000
const cookieName = 'kc_pending_link'
const cookieOptions = {
  path: '/api/auth',
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'strict'
}
const random = () => crypto.randomBytes(32).toString('base64url')

function start(res, identity) {
  const key = random()
  pending.set(key, { ...identity, code: random(), expires: Date.now() + lifetime })
  res.cookie(cookieName, key, { ...cookieOptions, maxAge: lifetime })
}

setInterval(() => {
  const now = Date.now()
  for (const [key, item] of pending) if (item.expires <= now) pending.delete(key)
}, lifetime).unref()

function details(cookies) {
  const item = pending.get(cookies[cookieName])
  if (!item || item.expires <= Date.now()) return null
  const { code, methodName, preferredUsername, email } = item
  return { code, methodName, preferredUsername, email }
}

// /login 已验证本地密码。只允许持有原 Cookie 的浏览器确认一次。
async function confirm(cookies, res, code, user) {
  const key = cookies[cookieName]
  const item = pending.get(key)
  if (!item || item.code !== code || item.expires <= Date.now() || item.userId !== user.id) return false
  pending.delete(key)
  res.clearCookie(cookieName, cookieOptions)
  const result = await claim(item, user.password)
  return !!result?.user
}

// 锁内复查账号和登录方法，唯一索引拒绝并发绑定。已绑定身份永不重写。
async function claim(item, passwordHash) {
  if (!passwordHash && !item.legacy && !item.verified) return { pendingLink: item }
  try {
    return await withTransaction(async connection => {
      const [methods] = await connection.execute(
        "SELECT method_key, is_enabled, config FROM auth_methods WHERE method_key <> 'local' FOR UPDATE"
      )
      const method = methods.find(row => row.method_key === item.methodKey)
      if (!method?.is_enabled || !method.config?.clientSecret ||
          method.config.issuer !== item.issuerUrl || method.config.clientId !== item.clientId) return null
      // 旧 subject 没有 issuer。不同来源的同名 subject 或邮箱不能跨域自动认领。
      const singleIssuer = methods.every(row => row.config?.issuer === item.issuer)
      if (item.legacy && !singleIssuer) return null
      if (!singleIssuer && !passwordHash) return { pendingLink: item }
      const [[current]] = await connection.execute(
        'SELECT id, username, role, email, password, auth_provider, keycloak_id FROM users WHERE id = ? FOR UPDATE',
        [item.userId]
      )
      if (!current || current.email !== item.email || (passwordHash && current.password !== passwordHash)) return null
      const eligible = item.legacy
        ? current.keycloak_id === item.subject
        : current.auth_provider === 'local' && !current.keycloak_id
      if (!eligible) return null
      const { id, username, email, role } = current
      await connection.execute(
        'INSERT INTO oidc_identities (user_id, issuer, subject) VALUES (?, ?, ?)', [id, item.issuer, item.subject]
      )
      await connection.execute("UPDATE users SET auth_provider = 'keycloak' WHERE id = ?", [id])
      const proof = passwordHash ? '本地密码' : item.legacy ? '旧身份标识' : '已验证邮箱'
      await connection.execute(
        'INSERT INTO activity_logs (user_id, action, resource_type, description) VALUES (?, ?, ?, ?)',
        [id, 'update', 'auth', `通过${proof}绑定 Keycloak 登录方法 ${item.methodKey}`]
      )
      return { user: { id, username, email, role }, created: false, claimed: true }
    })
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return null
    throw error
  }
}

module.exports = { start, details, confirm, claim }
