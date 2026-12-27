const express = require('express')
const path = require('path')
const fs = require('fs')
const { resolveAssetPath } = require('../utils/assetPaths')
const { createAssetIndex } = require('../utils/assetIndex')
const router = express.Router()

// 系统默认素材目录路径
const systemDefaultDir = path.join(__dirname, '../../system-default')

// 确保 system-default 目录存在
if (!fs.existsSync(systemDefaultDir)) {
  fs.mkdirSync(systemDefaultDir, { recursive: true })
}

const assets = createAssetIndex(systemDefaultDir)

router.get('/folders', async (req, res, next) => {
  try {
    const { folders } = await assets.snapshot()
    res.json({ success: true, data: [
      { id: 'root', name: '系统默认素材', path: 'root', type: 'root' },
      ...folders.map(folder => ({ ...folder, id: folder.path, type: 'folder' }))
    ] })
  } catch (error) { next(error) }
})

// 获取系统默认素材文件列表
const ALLOWED_LIMITS = [40, 80, 160]
const NORMAL_IMAGE_EXT = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'avif', 'heic']

const normalizeLimit = (value) => {
  const parsed = parseInt(value, 10)
  if (ALLOWED_LIMITS.includes(parsed)) return parsed
  return ALLOWED_LIMITS[0]
}

const normalizePage = (value) => {
  const parsed = parseInt(value, 10)
  return Number.isNaN(parsed) || parsed < 1 ? 1 : parsed
}

const detectFileType = (ext = '') => {
  const lower = ext.toLowerCase()
  if (lower === 'svg') return 'icon'
  if (NORMAL_IMAGE_EXT.includes(lower)) return 'image'
  return 'file'
}

router.get('/files', async (req, res, next) => {
  try {
    const { folder = 'root', search = '' } = req.query
    const relative = folder === 'root' ? '' : folder
    resolveAssetPath(systemDefaultDir, relative)
    const limit = normalizeLimit(req.query.limit)
    const page = normalizePage(req.query.page)
    const term = typeof search === 'string' ? search.trim().toLowerCase() : ''
    const { rows, total } = await assets.page(relative, term, page, limit)
    const totalPages = Math.max(1, Math.ceil(total / limit))
    res.json({
      success: true,
      data: rows.map(file => {
        const extension = path.extname(file.name).substring(1).toLowerCase() || 'unknown'
        return { ...file, path: term ? file.path : path.normalize(file.path),
          url: '/uploads/system-default/' + file.path, extension, type: detectFileType(extension) }
      }),
      meta: {
        current_page: page, per_page: limit, total, total_pages: totalPages,
        has_next: page < totalPages, has_prev: page > 1, current_folder: folder
      }
    })
  } catch (error) { next(error) }
})

// 所有写操作都返回403错误（只读）
const readOnlyHandler = (req, res) => {
  res.status(403).json({
    success: false,
    message: '系统默认素材为只读，不允许修改'
  })
}

// 禁止所有写操作
router.post('*', readOnlyHandler)
router.put('*', readOnlyHandler)
router.delete('*', readOnlyHandler)
router.patch('*', readOnlyHandler)

module.exports = router
