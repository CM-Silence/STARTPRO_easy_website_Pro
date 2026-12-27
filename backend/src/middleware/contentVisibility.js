const { authenticateToken } = require('./auth')

// These URLs are shared by existing editors and public clients. Keep their
// authenticated variants out of shared caches, including empty/error responses.
const authenticateContentRead = (req, res, next) => {
  res.vary('Authorization')
  if (!req.headers.authorization) return next()
  res.set('Cache-Control', 'private, no-store')
  return authenticateToken(req, res, next)
}

const canReadDrafts = (req) => req.user?.role === 'admin' || req.user?.role === 'editor'

module.exports = { authenticateContentRead, canReadDrafts }
