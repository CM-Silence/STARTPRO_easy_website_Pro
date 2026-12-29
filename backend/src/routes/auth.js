const express = require('express')
const bcrypt = require('bcryptjs')
const crypto = require('crypto')
const router = express.Router()
const db = require('../config/database')
const withTransaction = require('../utils/withTransaction')
const { 
  authenticateToken, 
  generateToken, 
  verifyToken,
  logActivity 
} = require('../middleware/auth')
const {
  validateLogin,
  validateUpdateProfile,
  validateSsoExchange
} = require('../middleware/validation')
const kc = require('../utils/keycloakClient')
const linking = require('../utils/keycloakLink')

const REFRESH_COOKIE_NAME = 'refresh-token'
const REFRESH_TOKEN_DAYS = Number(process.env.REFRESH_TOKEN_EXPIRES_DAYS || 30)

const parseCookies = (req) => {
  const header = req.headers?.cookie
  if (!header) return {}
  const out = {}
  header.split(';').forEach((part) => {
    const [rawKey, ...rawValueParts] = part.trim().split('=')
    if (!rawKey) return
    out[rawKey] = decodeURIComponent(rawValueParts.join('=') || '')
  })
  return out
}

const sha256Hex = (value) => crypto.createHash('sha256').update(value).digest('hex')

const generateRefreshToken = () => crypto.randomBytes(64).toString('base64url')

const getRefreshCookieOptions = () => {
  const isProd = process.env.NODE_ENV === 'production'
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/api/auth',
    maxAge: REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000
  }
}

const setRefreshCookie = (res, token) => {
  res.cookie(REFRESH_COOKIE_NAME, token, getRefreshCookieOptions())
}

const clearRefreshCookie = (res) => {
  res.clearCookie(REFRESH_COOKIE_NAME, { ...getRefreshCookieOptions(), maxAge: 0 })
}

const saveRefreshToken = async ({ userId, token, req }, connection = db) => {
  const tokenHash = sha256Hex(token)
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000)
  const ipAddress = req.ip || req.connection?.remoteAddress || null
  const userAgent = req.get('User-Agent') || null

  const [result] = await connection.execute(
    `INSERT INTO refresh_tokens (user_id, token_hash, expires_at, ip_address, user_agent)
     VALUES (?, ?, ?, ?, ?)`,
    [userId, tokenHash, expiresAt, ipAddress, userAgent]
  )

  return { id: result.insertId, expiresAt }
}

const issueAuthTokens = async ({ userId, req, res, expectedPasswordHash }) => {
  const accessToken = generateToken(userId)
  const refreshToken = generateRefreshToken()
  if (expectedPasswordHash) {
    const issued = await withTransaction(async (connection) => {
      const [users] = await connection.execute('SELECT password FROM users WHERE id = ? FOR UPDATE', [userId])
      if (users[0]?.password !== expectedPasswordHash) return false
      await saveRefreshToken({ userId, token: refreshToken, req }, connection)
      return true
    })
    if (!issued) return null
  } else {
    await saveRefreshToken({ userId, token: refreshToken, req })
  }
  setRefreshCookie(res, refreshToken)
  return { accessToken }
}

// 用户登录
router.post('/login', validateLogin, async (req, res) => {
  try {
    const { username, password } = req.body

    // 查找用户
    const [users] = await db.execute(
      'SELECT id, username, password, email, role FROM users WHERE username = ?',
      [username]
    )

    if (users.length === 0) {
      return res.status(401).json({
        success: false,
        message: '用户名或密码错误'
      })
    }

    const user = users[0]

    // 验证密码
    const isValidPassword = await bcrypt.compare(password, user.password)

    if (!isValidPassword) {
      return res.status(401).json({
        success: false,
        message: '用户名或密码错误'
      })
    }

    if (req.body.linkCode && !await linking.confirm(parseCookies(req), res, req.body.linkCode, user)) {
      return res.status(409).json({
        success: false, message: '本地账号不匹配、绑定已失效或账号已有绑定，请重新发起单点登录'
      })
    }

    // 更新最后登录时间
    await db.execute(
      'UPDATE users SET last_login = NOW() WHERE id = ?',
      [user.id]
    )

    // 生成JWT令牌
    const tokens = await issueAuthTokens({ userId: user.id, req, res, expectedPasswordHash: user.password })
    if (!tokens) return res.status(401).json({ success: false, message: '请重新登录' })
    const { accessToken } = tokens

    // 记录登录日志
    await db.execute(
      'INSERT INTO activity_logs (user_id, action, resource_type, description, ip_address, user_agent) VALUES (?, ?, ?, ?, ?, ?)',
      [
        user.id,
        'login',
        'auth',
        `用户 ${user.username} 登录系统`,
        req.ip || req.connection.remoteAddress,
        req.get('User-Agent')
      ]
    )

    res.json({
      success: true,
      message: '登录成功',
      data: {
        token: accessToken,
        user: {
          id: user.id,
          username: user.username,
          email: user.email,
          role: user.role
        }
      }
    })
  } catch (error) {
    console.error('登录失败:', error)
    res.status(500).json({
      success: false,
      message: '登录失败，请稍后重试'
    })
  }
})


// SSO 一次性 code 换取本地会话（由 /admin/sso 中转页调用，与 /login 响应同构）
router.post('/sso-exchange', validateSsoExchange, async (req, res) => {
  try {
    const userId = kc.consumeSsoCode(req.body.code)
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'SSO 凭证无效或已过期，请重新登录'
      })
    }

    const [users] = await db.execute(
      'SELECT id, username, email, role FROM users WHERE id = ?',
      [userId]
    )
    if (users.length === 0) {
      return res.status(401).json({
        success: false,
        message: 'SSO 凭证无效或已过期，请重新登录'
      })
    }

    const user = users[0]
    const { accessToken } = await issueAuthTokens({ userId: user.id, req, res })

    res.json({
      success: true,
      message: '登录成功',
      data: {
        token: accessToken,
        user: {
          id: user.id,
          username: user.username,
          email: user.email,
          role: user.role
        }
      }
    })
  } catch (error) {
    console.error('SSO 凭证交换失败:', error)
    res.status(500).json({
      success: false,
      message: '登录失败，请稍后重试'
    })
  }
})

// 获取当前用户信息
// Refresh access token using HttpOnly refresh cookie (also rotates refresh token)
router.post('/refresh', async (req, res) => {
  try {
    const cookies = parseCookies(req)
    const refreshToken = cookies[REFRESH_COOKIE_NAME]
    if (!refreshToken) {
      return res.status(401).json({ success: false, message: 'Missing refresh token' })
    }

    const tokenHash = sha256Hex(refreshToken)
    const rotated = await withTransaction(async (connection) => {
      const [rows] = await connection.execute(
        `SELECT id, user_id, expires_at, revoked_at FROM refresh_tokens
         WHERE token_hash = ? FOR UPDATE`, [tokenHash]
      )
      const row = rows[0]
      if (!row || row.revoked_at || new Date(row.expires_at).getTime() <= Date.now()) return null

      const refresh = generateRefreshToken()
      const { id } = await saveRefreshToken({ userId: row.user_id, token: refresh, req }, connection)
      await connection.execute(
        'UPDATE refresh_tokens SET revoked_at = NOW(), replaced_by_id = ?, last_used_at = NOW() WHERE id = ?',
        [id, row.id]
      )
      return { refresh, accessToken: generateToken(row.user_id) }
    })
    // A concurrent successful refresh may already have set the new cookie.
    if (!rotated) return res.status(401).json({ success: false, message: 'Invalid or expired refresh token' })
    setRefreshCookie(res, rotated.refresh)
    const accessToken = rotated.accessToken
    res.json({ success: true, data: { token: accessToken } })
  } catch (error) {
    console.error('refresh failed:', error)
    res.status(500).json({ success: false, message: 'Refresh failed' })
  }
})

router.get('/profile', authenticateToken, async (req, res) => {
  try {
    const [users] = await db.execute(
      'SELECT id, username, email, first_name, last_name, language, role, created_at, last_login FROM users WHERE id = ?',
      [req.user.id]
    )

    if (users.length === 0) {
      return res.status(404).json({
        success: false,
        message: '用户不存在'
      })
    }

    res.json({
      success: true,
      data: users[0]
    })
  } catch (error) {
    console.error('获取用户信息失败:', error)
    res.status(500).json({
      success: false,
      message: '获取用户信息失败'
    })
  }
})

// 更新用户信息
router.put('/profile', authenticateToken, validateUpdateProfile, async (req, res) => {
  try {
    const { email, currentPassword, newPassword, firstName, lastName, language } = req.body
    const updates = []
    const values = []

    // Keycloak 用户的账号字段（邮箱/密码）由单点登录系统管理
    if (email || newPassword) {
      const [providers] = await db.execute(
        'SELECT auth_provider FROM users WHERE id = ?',
        [req.user.id]
      )
      if (providers.length > 0 && providers[0].auth_provider === 'keycloak') {
        return res.status(400).json({
          success: false,
          message: '单点登录账号的邮箱与密码请在 Keycloak 系统中修改'
        })
      }
    }

    // 更新邮箱
    if (email) {
      // 检查邮箱是否已被其他用户使用
      const [existingUsers] = await db.execute(
        'SELECT id FROM users WHERE email = ? AND id != ?',
        [email, req.user.id]
      )

      if (existingUsers.length > 0) {
        return res.status(400).json({
          success: false,
          message: '邮箱已被其他用户使用'
        })
      }

      updates.push('email = ?')
      values.push(email)
    }

    // 更新个人资料
    if (firstName !== undefined) {
      updates.push('first_name = ?')
      values.push(firstName || null)
    }

    if (lastName !== undefined) {
      updates.push('last_name = ?')
      values.push(lastName || null)
    }

    if (language !== undefined) {
      updates.push('language = ?')
      values.push(language || 'zh-CN')
    }

    // 更新密码
    let previousPasswordHash
    if (newPassword) {
      if (!currentPassword) {
        return res.status(400).json({
          success: false,
          message: '修改密码需要提供当前密码'
        })
      }

      // 验证当前密码
      const [users] = await db.execute(
        'SELECT password FROM users WHERE id = ?',
        [req.user.id]
      )

      const isValidPassword = await bcrypt.compare(currentPassword, users[0].password)
      if (!isValidPassword) {
        return res.status(400).json({
          success: false,
          message: '当前密码错误'
        })
      }

      previousPasswordHash = users[0].password
      const hashedPassword = await bcrypt.hash(newPassword, 12)
      updates.push('password = ?')
      values.push(hashedPassword)
    }

    if (updates.length === 0) {
      return res.status(400).json({
        success: false,
        message: '没有可更新的字段'
      })
    }

    values.push(req.user.id)
    const sql = `UPDATE users SET ${updates.join(', ')}, updated_at = NOW() WHERE id = ?`
    if (newPassword) {
      const changed = await withTransaction(async (connection) => {
        const [result] = await connection.execute(sql + " AND password = ? AND auth_provider = 'local'", [...values, previousPasswordHash])
        if (!result.affectedRows) return false
        await connection.execute('UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = ? AND revoked_at IS NULL', [req.user.id])
        return true
      })
      if (!changed) return res.status(409).json({ success: false, message: '账号状态已变更，请重新登录。' })
      clearRefreshCookie(res)
    } else {
      await db.execute(sql, values)
    }

    res.json({
      success: true,
      message: '用户信息更新成功'
    })
  } catch (error) {
    console.error('更新用户信息失败:', error)
    res.status(500).json({
      success: false,
      message: '更新用户信息失败'
    })
  }
})

// 用户登出
router.post('/logout', logActivity('logout', 'auth'), async (req, res) => {
  try {
    const authHeader = req.headers['authorization']
    const token = authHeader && authHeader.split(' ')[1]
    const decoded = token ? verifyToken(token) : null
    if (decoded?.userId) {
      const [users] = await db.execute('SELECT id, username, role FROM users WHERE id = ?', [decoded.userId])
      if (users && users[0]) req.user = users[0]
    }

    const cookies = parseCookies(req)
    const refreshToken = cookies[REFRESH_COOKIE_NAME]
    if (refreshToken) {
      const tokenHash = sha256Hex(refreshToken)
      await db
        .execute('UPDATE refresh_tokens SET revoked_at = NOW() WHERE token_hash = ? AND revoked_at IS NULL', [tokenHash])
        .catch(() => {})
    }
  } finally {
    clearRefreshCookie(res)
    res.json({ success: true, message: '登出成功' })
  }
})

// 检查认证状态
router.get('/check', authenticateToken, (req, res) => {
  res.json({
    success: true,
    data: {
      authenticated: true,
      user: req.user
    }
  })
})


module.exports = router
