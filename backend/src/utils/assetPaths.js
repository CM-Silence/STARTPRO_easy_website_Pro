const fs = require('node:fs')
const path = require('node:path')
const { mime } = require('express').static

const documentPolicy = "sandbox; default-src 'none'; script-src 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; media-src 'self'; form-action 'none'; base-uri 'none'"

class InvalidAssetPath extends Error {
  constructor() {
    super('无效的素材路径')
    this.status = 400
  }
}

function validateName(name) {
  if (typeof name !== 'string' || !name || name === '.' || name === '..' ||
      /[/\\:\x00-\x1f]/.test(name) || name.startsWith('.pailink-upload-') ||
      (process.platform === 'win32' && (/[. ]$/.test(name) ||
        /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)))) {
    throw new InvalidAssetPath()
  }
  return name
}

function pathSegments(relative) {
  if (relative === '') return []
  if (typeof relative !== 'string') throw new InvalidAssetPath()
  return relative.split('/').map(validateName)
}

// Directory mutations use a synchronous check immediately before the filesystem
// call. Even dangling links must be rejected, so use lstat rather than exists.
function resolveAssetPath(root, relative) {
  let current = root
  for (const segment of pathSegments(relative)) {
    current = path.join(current, segment)
    const stat = fs.lstatSync(current, { throwIfNoEntry: false })
    if (stat?.isSymbolicLink()) throw new InvalidAssetPath()
  }
  return current
}

function assetChild(root, directory, name) {
  const relative = path.relative(root, directory).split(path.sep).join('/')
  return resolveAssetPath(root, [relative, validateName(name)].filter(Boolean).join('/'))
}

function guardAssetRead(root) {
  return async (req, res, next) => {
    try {
      const relative = decodeURIComponent(req.path.slice(1)).replace(/\/$/, '')
      let current = root
      let stat
      for (const segment of pathSegments(relative)) {
        current = path.join(current, segment)
        stat = await fs.promises.lstat(current)
        if (stat.isSymbolicLink()) return res.sendStatus(404)
      }
      // serve-static implicitly serves index.html for a directory URL.
      if (!stat || stat.isDirectory()) {
        current = path.join(current, 'index.html')
        stat = await fs.promises.lstat(current)
        if (stat.isSymbolicLink()) return res.sendStatus(404)
      }
      res.setHeader('X-Content-Type-Options', 'nosniff')
      const type = mime.lookup(current)
      const passive = /^(?:audio|video)\//.test(type) || type === 'application/pdf' ||
        (type.startsWith('image/') && type !== 'image/svg+xml')
      if (!passive) res.append('Content-Security-Policy', documentPolicy)
      return next()
    } catch (error) {
      if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return next()
      if (error instanceof InvalidAssetPath || error instanceof URIError) return res.sendStatus(404)
      return next(error)
    }
  }
}

module.exports = { InvalidAssetPath, validateName, resolveAssetPath, assetChild, guardAssetRead }
