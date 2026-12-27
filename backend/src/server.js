const express = require('express')
const cors = require('cors')
const helmet = require('helmet')
const morgan = require('morgan')
const compression = require('compression')
const rateLimit = require('express-rate-limit')
const fs = require('node:fs')
const path = require('path')
require('dotenv').config({ path: path.join(__dirname, '../../.env') })

const app = express()
// Behind one reverse proxy; use numeric setting to keep rate-limit safe checks happy
app.set('trust proxy', 1)
const PORT = process.env.BACKEND_PORT || 3003

// 安全中间件
app.use(helmet({
  crossOriginEmbedderPolicy: false,
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "https:"],
    },
  },
}))

// Keep public API consumers on wildcard CORS. Only explicitly configured web
// origins get credentialed cross-origin responses (same-origin needs no CORS).
const credentialOrigins = new Set((process.env.CORS_ORIGIN || '').split(',')
  .map(origin => origin.trim()).filter(origin => /^https?:\/\/[^/?#\s]+$/i.test(origin)))
if (credentialOrigins.size) app.use((req, res, next) => { res.vary('Origin'); next() })
app.use(cors((req, callback) => {
  const origin = req.get('Origin')
  const trusted = credentialOrigins.has(origin)
  callback(null, {
    origin: trusted ? origin : '*',
    credentials: trusted,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept'],
    exposedHeaders: ['Content-Type', 'Authorization'],
    optionsSuccessStatus: 200
  })
}))

// 压缩响应
app.use(compression())

// 日志记录
app.use(morgan('combined'))

const { getJwtSecret } = require('./config/jwt')
const { optionalAuthenticateToken } = require('./middleware/auth')
getJwtSecret()

const limiter = (max, skip) => rateLimit({
  windowMs: 60_000,
  max,
  skip,
  message: { success: false, message: '请求过于频繁，请稍后再试' }
})

// Bound database-backed identity lookups before resolving the role.
app.use('/api', limiter(10_000, () => false), optionalAuthenticateToken,
  limiter(1_000, (req) => req.user?.role === 'admin'))

const publicLimit = process.env.API_BODY_LIMIT || '1mb'
const editorLimit = process.env.EDITOR_BODY_LIMIT || '32mb'
const bodyParsers = (limit) => [express.json({ limit }), express.urlencoded({ extended: true, limit })]
const editorParsers = bodyParsers(editorLimit)
app.use(['/api/pages', '/api/docs', '/api/settings', '/api/news', '/api/navigation', '/api/ai'], (req, res, next) => {
  if (!['admin', 'editor'].includes(req.user?.role)) return next()
  editorParsers[0](req, res, (err) => err ? next(err) : editorParsers[1](req, res, next))
})
app.use('/api', ...bodyParsers(publicLimit))

// 静态文件服务
const uploadsDir = path.join(__dirname, '../uploads')
const systemDefaultDir = path.join(__dirname, '../system-default')
const { guardAssetRead } = require('./utils/assetPaths')
app.use('/uploads', guardAssetRead(uploadsDir), express.static(uploadsDir))
// 为系统默认素材提供一个经过 /uploads 前缀的访问路径，兼容前端现有代理规则
app.use('/uploads/system-default', guardAssetRead(systemDefaultDir), express.static(systemDefaultDir))
app.use('/system-default', guardAssetRead(systemDefaultDir), express.static(systemDefaultDir))

// 数据库连接
const db = require('./config/database')

// 路由
const authRoutes = require('./routes/auth')
const pagesRoutes = require('./routes/pages')
const navigationRoutes = require('./routes/navigation')
const settingsRoutes = require('./routes/settings')
const statsRoutes = require('./routes/stats')
const uploadRoutes = require('./routes/upload')
const systemDefaultRoutes = require('./routes/system-default')
const tagsRoutes = require('./routes/tags')
const notificationRoutes = require('./routes/notifications')
const contactRoutes = require('./routes/contact')
const docsRoutes = require('./routes/docs')
const aiRoutes = require('./routes/ai')
const newsRoutes = require('./routes/news')
const languagesRoutes = require('./routes/languages')
const contentStatusRoutes = require('./routes/content-status')
const keycloakRoutes = require('./routes/keycloak')
const usersRoutes = require('./routes/users')
const authMethodsRoutes = require('./routes/auth-methods')

if (process.env.NORMALIZE_SYSTEM_SVGS === 'true') {
  require('./utils/svgNormalizer').normalizeSystemDefaultSvgs()
    .then(summary => console.log(`[SVG] Normalized ${summary.modified}/${summary.scanned} system-default SVG assets`))
    .catch(error => console.warn('[SVG] Failed to normalize system-default SVGs:', error.message))
}

// Keycloak SSO 路由需先于 /api/auth 挂载（路径前缀更具体）
app.use('/api/auth/keycloak', keycloakRoutes)
app.use('/api/auth', authRoutes)
app.use('/api/pages', pagesRoutes)
app.use('/api/navigation', navigationRoutes)
app.use('/api/settings', settingsRoutes)
app.use('/api/stats', statsRoutes)
app.use('/api/upload', uploadRoutes)
app.use('/api/system-default', systemDefaultRoutes)
app.use('/api/tags', tagsRoutes)
app.use('/api/notifications', notificationRoutes)
app.use('/api/contact', contactRoutes)
app.use('/api/docs', docsRoutes)
app.use('/api/ai', aiRoutes)
app.use('/api/news', newsRoutes)
app.use('/api/languages', languagesRoutes)
app.use('/api/content', contentStatusRoutes)
app.use('/api/users', usersRoutes)
app.use('/api/auth-methods', authMethodsRoutes)

// 健康检查端点
// Keep the value loaded by this process even while a newer release is staged.
let releaseId
try {
  releaseId = fs.readFileSync(path.join(__dirname, '.pailink-release'), 'utf8').trim()
} catch (error) {
  if (error.code !== 'ENOENT') throw error
}
app.get('/api/health', (req, res) => {
  if (releaseId) res.set('X-Pailink-Release', releaseId)
  res.json({
    success: true,
    message: 'API服务运行正常',
    timestamp: new Date().toISOString(),
    version: '1.0.0'
  })
})

// 404处理
app.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    message: '接口不存在'
  })
})

// 全局错误处理
app.use((err, req, res, next) => {
  console.error('Error:', err)
  
  // 数据库错误
  if (err.code === 'ER_DUP_ENTRY') {
    return res.status(400).json({
      success: false,
      message: '数据已存在'
    })
  }
  
  // 验证错误
  if (err.name === 'ValidationError') {
    return res.status(400).json({
      success: false,
      message: '数据验证失败',
      errors: err.details
    })
  }
  
  // JWT错误
  if (err.name === 'JsonWebTokenError') {
    return res.status(401).json({
      success: false,
      message: '令牌无效'
    })
  }
  
  if (err.name === 'TokenExpiredError') {
    return res.status(401).json({
      success: false,
      message: '令牌已过期'
    })
  }
  
  // 默认错误
  res.status(err.status || 500).json({
    success: false,
    message: err.status && err.status < 500 ? err.message : '服务器内部错误'
  })
})

// 启动服务器：先执行数据库迁移，成功后再监听，避免带半更新 schema 对外服务
const runMigrations = require('./migrations/runner')

runMigrations(db)
  .then(() => {
    app.listen(PORT, () => {
      console.log(`🚀 服务器启动成功！`)
      console.log(`📱 API地址: http://localhost:${PORT}/api`)
      console.log(`🔍 健康检查: http://localhost:${PORT}/api/health`)
      console.log(`📋 环境: ${process.env.NODE_ENV || 'development'}`)
    })
  })
  .catch((error) => {
    console.error('[MIGRATE] 数据库迁移失败，服务未启动:', error)
    process.exit(1)
  })

module.exports = app
