const express = require('express')
const { assetChild, resolveAssetPath, InvalidAssetPath } = require('../utils/assetPaths')
const { createAssetIndex } = require('../utils/assetIndex')
const { createAssetUploader } = require('../utils/assetUpload')
const path = require('path')
const fs = require('fs')
const crypto = require('crypto')
const router = express.Router()
const { authenticateToken, requireEditor } = require('../middleware/auth')
const db = require('../config/database')

let sharp = null
try {
  sharp = require('sharp')
} catch (e) {
  sharp = null
}

const DEFAULT_UPLOAD_PREFERENCES = {
  image_compress_enabled: 0,
  image_compress_level: 'medium'
}

const MAX_COMPRESS_MEGAPIXELS = 40
const MAX_COMPRESS_CONCURRENCY = Math.max(1, parseInt(process.env.IMAGE_COMPRESS_CONCURRENCY, 10) || 2)
let compressActive = 0
const compressQueue = []

const runWithCompressLimit = (fn) =>
  new Promise((resolve, reject) => {
    const run = async () => {
      compressActive += 1
      try {
        resolve(await fn())
      } catch (err) {
        reject(err)
      } finally {
        compressActive -= 1
        const next = compressQueue.shift()
        if (next) next()
      }
    }

    if (compressActive < MAX_COMPRESS_CONCURRENCY) run()
    else compressQueue.push(run)
  })

let uploadPreferencesCache = { value: null, expiresAt: 0 }
const loadUploadPreferences = async () => {
  const now = Date.now()
  if (uploadPreferencesCache.value && uploadPreferencesCache.expiresAt > now) {
    return uploadPreferencesCache.value
  }

  try {
    const [rows] = await db.execute(
      `SELECT image_compress_enabled, image_compress_level
       FROM upload_preferences
       WHERE id = 1
       LIMIT 1`
    )
    const value = rows && rows[0] ? rows[0] : DEFAULT_UPLOAD_PREFERENCES
    uploadPreferencesCache = { value, expiresAt: now + 10_000 }
    return value
  } catch (e) {
    return DEFAULT_UPLOAD_PREFERENCES
  }
}

const saveUploadPreferences = async ({ image_compress_enabled, image_compress_level }, userId) => {
  const enabledVal = image_compress_enabled ? 1 : 0
  const allowedLevels = new Set(['light', 'medium', 'heavy'])
  const levelVal = allowedLevels.has(image_compress_level) ? image_compress_level : 'medium'

  await db.execute(
    `INSERT INTO upload_preferences (id, image_compress_enabled, image_compress_level, updated_by)
     VALUES (1, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       image_compress_enabled = VALUES(image_compress_enabled),
       image_compress_level = VALUES(image_compress_level),
       updated_by = VALUES(updated_by)`,
    [enabledVal, levelVal, userId || null]
  )

  uploadPreferencesCache = { value: null, expiresAt: 0 }
  return { image_compress_enabled: enabledVal, image_compress_level: levelVal }
}

const isCompressibleRasterImage = (mimetype, filename = '') => {
  const ext = path.extname(filename).toLowerCase()
  if (mimetype === 'image/jpeg' || mimetype === 'image/jpg') return true
  if (mimetype === 'image/png') return true
  if (!mimetype || mimetype === 'application/octet-stream') {
    return ext === '.jpg' || ext === '.jpeg' || ext === '.png'
  }
  return false
}

const maybeCompressUploadedImage = async ({ filePath, mimetype, filename, level }) => {
  if (!sharp) return { applied: false, reason: 'sharp_not_available' }
  if (!filePath) return { applied: false, reason: 'missing_path' }
  if (!isCompressibleRasterImage(mimetype, filename)) return { applied: false, reason: 'not_supported' }

  const originalStat = await fs.promises.stat(filePath).catch(() => null)
  if (!originalStat) return { applied: false, reason: 'missing_file' }

  const meta = await sharp(filePath).metadata().catch(() => null)
  if (meta?.width && meta?.height) {
    const mp = (meta.width * meta.height) / 1_000_000
    if (mp > MAX_COMPRESS_MEGAPIXELS) {
      return { applied: false, reason: 'too_large', megapixels: mp, originalSize: originalStat.size }
    }
  }

  const tmpPath = `${filePath}.tmp`
  const normalizedLevel = ['light', 'medium', 'heavy'].includes(level) ? level : 'medium'
  const jpegQuality = normalizedLevel === 'light' ? 88 : normalizedLevel === 'heavy' ? 65 : 80
  const pngCompressionLevel = normalizedLevel === 'light' ? 6 : 9
  const pngPalette = normalizedLevel !== 'light'
  const pngEffort = normalizedLevel === 'light' ? 5 : normalizedLevel === 'heavy' ? 10 : 8
  const pngColors = normalizedLevel === 'heavy' ? 128 : 256

  const ext = path.extname(filename || filePath).toLowerCase()
  if (mimetype === 'image/png' || ext === '.png') {
    await sharp(filePath)
      .rotate()
      .png({
        compressionLevel: pngCompressionLevel,
        adaptiveFiltering: true,
        palette: pngPalette,
        colors: pngPalette ? pngColors : undefined,
        effort: pngEffort
      })
      .toFile(tmpPath)
  } else {
    await sharp(filePath)
      .rotate()
      .jpeg({ quality: jpegQuality, mozjpeg: true, progressive: true })
      .toFile(tmpPath)
  }

  const tmpStat = await fs.promises.stat(tmpPath).catch(() => null)
  if (!tmpStat) {
    await fs.promises.unlink(tmpPath).catch(() => {})
    return { applied: false, reason: 'compress_failed' }
  }

  if (tmpStat.size >= originalStat.size) {
    await fs.promises.unlink(tmpPath).catch(() => {})
    return { applied: false, reason: 'larger_after_compress', originalSize: originalStat.size, finalSize: originalStat.size }
  }

  await fs.promises.rename(tmpPath, filePath)

  return { applied: true, originalSize: originalStat.size, finalSize: tmpStat.size, level: normalizedLevel }
}


// 确保上传目录存在
const uploadsDir = path.join(__dirname, '../../uploads')
const publicDir = path.join(__dirname, '../../public')

if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true })
}

if (!fs.existsSync(publicDir)) {
  fs.mkdirSync(publicDir, { recursive: true })
}
const imagesDir = path.join(uploadsDir, 'images')
const filesDir = path.join(uploadsDir, 'files')

for (const dir of [imagesDir, filesDir]) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true })
  }
}

// 尝试将以 latin1 编码的文件名解码为 UTF-8，避免中文等字符出现乱码
const decodeOriginalName = (name = '') => {
  try {
    // 将 latin1 字符串转回 Buffer 再按 UTF-8 解码
    if (/[^\u0000-\u00ff]/.test(name)) return name
    const decoded = Buffer.from(name, 'latin1').toString('utf8')
    return decoded.includes('\uFFFD') ? name : decoded
  } catch (error) {
    console.warn('Failed to decode original filename, fallback to raw value:', name, error)
    return name
  }
}

// 生成文件名 - 尽量保留原始文件名
const generateFileName = (originalName = '', folderPath, targetDir) => {
  const decodedName = decodeOriginalName(originalName)
  const cleaned = decodedName.replace(/[/\\]/g, '_')
  // 简单清理文件名，移除路径遍历字符，但保留原始名称
  if (folderPath !== 'docsPhoto') {
    return cleaned
  }

  const ext = path.extname(cleaned)
  const base = cleaned.slice(0, cleaned.length - ext.length).replace(/[^\w.-]+/g, '_') || 'upload'
  const baseDir = targetDir || uploadsDir

  let filename = ''
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const suffix = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`
    filename = `${base}-${suffix}${ext}`
    if (!fs.existsSync(path.join(baseDir, filename))) {
      return filename
    }
  }

  return filename || `${base}-${Date.now()}${ext}`
}

// 生成文件URL
const getFileUrl = (filename, folder) =>
  folder && folder !== 'root' ? `/uploads/${folder}/${filename}` : `/uploads/${filename}`

// 生成完整URL（动态使用主机名，避免硬编码）
const getFullUrl = (req, fileUrl) => {
  const baseUrl = process.env.API_BASE_URL || `${req.protocol}://${req.get('host')}`
  return `${baseUrl}${fileUrl}`
}

const uploadsIndex = createAssetIndex(uploadsDir, { ttlMs: 5000, siblingsFirst: true })

function resolveExistingFolderPath(folder) {
  const dir = resolveAssetPath(uploadsDir, !folder || folder === 'root' ? '' : folder)
  return fs.lstatSync(dir, { throwIfNoEntry: false })?.isDirectory() ? dir : null
}

router.use((req, res, next) => {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    res.once('finish', () => {
      if (res.statusCode < 300) uploadsIndex.invalidate()
    })
  }
  next()
})

// 图片文件过滤器
const imageFilter = (req, file, cb) => {
  const allowedTypes = [
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/gif',
    'image/webp',
    'image/svg+xml',    // SVG文件支持
    'image/x-icon',     // ICO文件支持
    'image/vnd.microsoft.icon',  // ICO文件支持
    'image/icon',       // ICO文件支持
    'image/bmp',        // BMP文件支持
    'image/tiff',       // TIFF文件支持
    'image/heic',       // HEIC文件支持
    'image/heif'        // HEIF文件支持
  ]
  
  // 检查文件扩展名
  const fileExt = path.extname(file.originalname).toLowerCase()
  const allowedExtensions = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.ico', '.svg', '.bmp', '.tiff', '.tif', '.heic', '.heif']
  
  if (allowedTypes.includes(file.mimetype) || allowedExtensions.includes(fileExt)) {
    cb(null, true)
  } else {
    cb(new Error(`只允许上传图片文件 (JPEG, JPG, PNG, GIF, WebP, ICO, SVG)，当前文件类型: ${file.mimetype}, 扩展名: ${fileExt}`), false)
  }
}

// 通用文件过滤器
const fileFilter = (req, file, cb) => {
  // 禁止的文件类型
  const forbiddenTypes = [
    'application/x-executable',
    'application/x-msdownload',
    'application/x-msdos-program'
  ]
  
  const forbiddenExtensions = ['.exe', '.bat', '.cmd', '.com', '.scr', '.vbs', '.js', '.jar']
  const fileExt = path.extname(file.originalname).toLowerCase()
  
  if (forbiddenTypes.includes(file.mimetype) || forbiddenExtensions.includes(fileExt)) {
    cb(new Error('不允许上传此类型的文件'), false)
  } else {
    cb(null, true)
  }
}

const uploader = createAssetUploader(uploadsDir, {
  imageMb: process.env.UPLOAD_IMAGE_MAX_MB,
  fileMb: process.env.UPLOAD_FILE_MAX_MB,
  maxActive: process.env.UPLOAD_MAX_CONCURRENT
})
const singleFile = uploader({ fileFilter, nameFor: generateFileName })
const multipleImages = uploader({ image: true, multiple: true, fileFilter: imageFilter, nameFor: generateFileName })
const singleImage = uploader({
  image: true, fileFilter: imageFilter, nameFor: generateFileName,
  async prepare(file, filename) {
    const prefs = await loadUploadPreferences()
    file.compression = { applied: false, reason: 'disabled' }
    if (Number(prefs.image_compress_enabled) !== 1) return
    try {
      file.compression = await runWithCompressLimit(() => maybeCompressUploadedImage({
        filePath: file.path, filename, mimetype: file.mimetype, level: prefs.image_compress_level
      }))
      file.size = (await fs.promises.stat(file.path)).size
    } catch (error) {
      file.compression = { applied: false, reason: 'compress_error' }
    } finally {
      await fs.promises.unlink(file.path + '.tmp').catch(() => {})
    }
  }
})

function describeUpload(req, file) {
  const url = getFileUrl(file.filename, req.body.folder)
  return {
    filename: file.filename, originalName: file.originalname, size: file.size,
    url, fullUrl: getFullUrl(req, url)
  }
}

router.post('/image', authenticateToken, requireEditor, singleImage, (req, res) => {
  res.json({
    success: true,
    message: req.file.compression.reason === 'too_large' ? '图片上传成功（图片过大，已跳过压缩）' : '图片上传成功',
    data: { ...describeUpload(req, req.file), compression: req.file.compression }
  })
})

// 上传偏好（素材管理配置）
router.get('/preferences', authenticateToken, requireEditor, async (req, res) => {
  try {
    const prefs = await loadUploadPreferences()
    res.json({ success: true, data: prefs })
  } catch (error) {
    console.error('get upload preferences failed:', error)
    res.status(500).json({ success: false, message: '获取上传配置失败' })
  }
})

router.put('/preferences', authenticateToken, requireEditor, async (req, res) => {
  try {
    const { image_compress_enabled, image_compress_level } = req.body || {}
    const saved = await saveUploadPreferences(
      { image_compress_enabled: Boolean(image_compress_enabled), image_compress_level },
      req.user?.id
    )
    res.json({ success: true, message: '保存成功', data: saved })
  } catch (error) {
    console.error('save upload preferences failed:', error)
    res.status(500).json({ success: false, message: '保存上传配置失败' })
  }
})

router.post('/file', authenticateToken, requireEditor, singleFile, (req, res) => {
  res.json({ success: true, message: '文件上传成功', data: { ...describeUpload(req, req.file), mimetype: req.file.mimetype } })
})

router.post('/images', authenticateToken, requireEditor, multipleImages, (req, res) => {
  res.json({
    success: true, message: '成功上传' + req.files.length + '个图片文件',
    data: req.files.map(file => describeUpload(req, file))
  })
})

router.get('/files', authenticateToken, requireEditor, async (req, res, next) => {
  try {
    const { folder = 'root', search = '' } = req.query
    const relative = folder === 'root' ? '' : folder
    resolveAssetPath(uploadsDir, relative)
    const page = Math.max(1, parseInt(req.query.page, 10) || 1)
    const limit = folder === 'svg' ? 50 : Math.max(1, parseInt(req.query.limit, 10) || 20)
    const term = typeof search === 'string' ? search.trim().toLowerCase() : ''
    const { rows, total } = await uploadsIndex.page(relative, term, page, limit)
    const totalPages = Math.ceil(total / limit)
    res.json({ success: true, data: rows.map(file => ({
      ...file, path: term ? file.path : path.normalize(file.path),
      url: '/uploads/' + file.path, type: path.extname(file.name).substring(1) || 'unknown'
    })), meta: {
      current_page: page, per_page: limit, total, total_pages: totalPages,
      has_next: page < totalPages, has_prev: page > 1, current_folder: folder
    } })
  } catch (error) { next(error) }
})

// 删除文件
router.delete('/file/:filename', authenticateToken, requireEditor, async (req, res) => {
  try {
    const { filename } = req.params
    const { folder } = req.query

    if (!filename) {
      return res.status(400).json({
        success: false,
        message: '缺少必要的文件名参数'
      })
    }

    let targetDir = uploadsDir
    if (folder && folder !== 'root') {
      const resolvedTargetDir = resolveExistingFolderPath(folder)
      if (!resolvedTargetDir) {
        return res.status(400).json({
          success: false,
          message: '无效的文件夹路径'
        })
      }
      targetDir = resolvedTargetDir
    }

    const filePath = assetChild(uploadsDir, targetDir, filename)

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({
        success: false,
        message: '文件不存在'
      })
    }

    fs.unlinkSync(filePath)

    res.json({
      success: true,
      message: '文件删除成功'
    })
  } catch (error) {
    if (error instanceof InvalidAssetPath) return res.status(400).json({ success: false, message: error.message })
    console.error('删除文件失败:', error)
    res.status(500).json({
      success: false,
      message: '删除文件失败'
    })
  }
})

router.get('/storage', authenticateToken, requireEditor, async (req, res) => {
  try {
    const { files } = await uploadsIndex.snapshot()
    const imagesInfo = { size: 0, count: 0 }
    const filesInfo = { size: 0, count: 0 }
    for (const file of files) {
      const group = file.path.startsWith('images/') ? imagesInfo : file.path.startsWith('files/') ? filesInfo : null
      if (group) {
        group.count++
        group.size += file.size
      }
    }
    const totalSize = imagesInfo.size + filesInfo.size
    const totalCount = imagesInfo.count + filesInfo.count

    res.json({
      success: true,
      data: {
        total: {
          size: totalSize,
          count: totalCount,
          size_mb: Math.round(totalSize / 1024 / 1024 * 100) / 100
        },
        images: {
          size: imagesInfo.size,
          count: imagesInfo.count,
          size_mb: Math.round(imagesInfo.size / 1024 / 1024 * 100) / 100
        },
        files: {
          size: filesInfo.size,
          count: filesInfo.count,
          size_mb: Math.round(filesInfo.size / 1024 / 1024 * 100) / 100
        }
      }
    })
  } catch (error) {
    console.error('获取存储信息失败:', error)
    res.status(500).json({
      success: false,
      message: '获取存储信息失败'
    })
  }
})

// 重命名文件
router.put('/file/rename', authenticateToken, requireEditor, async (req, res) => {
  try {
    const { filename, newFilename, folder } = req.body

    if (!filename || !newFilename) {
      return res.status(400).json({
        success: false,
        message: '缺少必要的参数：filename 和 newFilename'
      })
    }

    const invalidChars = /[<>:"/\|?*]/g
    if (invalidChars.test(newFilename)) {
      return res.status(400).json({
        success: false,
        message: '文件名包含非法字符'
      })
    }

    let targetDir = uploadsDir
    if (folder && folder !== 'root') {
      const resolvedTargetDir = resolveExistingFolderPath(folder)
      if (!resolvedTargetDir) {
        return res.status(400).json({
          success: false,
          message: '无效的文件夹路径'
        })
      }
      targetDir = resolvedTargetDir
    }

    const sourcePath = assetChild(uploadsDir, targetDir, filename)
    const targetPath = assetChild(uploadsDir, targetDir, newFilename)

    if (!fs.existsSync(sourcePath)) {
      return res.status(404).json({
        success: false,
        message: '源文件不存在'
      })
    }

    if (fs.existsSync(targetPath)) {
      return res.status(400).json({
        success: false,
        message: '目标文件已存在'
      })
    }

    fs.renameSync(sourcePath, targetPath)

    const url = folder && folder !== 'root'
      ? `/uploads/${folder}/${newFilename}`
      : `/uploads/${newFilename}`

    res.json({
      success: true,
      message: '文件重命名成功',
      data: {
        oldFilename: filename,
        newFilename: newFilename,
        url
      }
    })
  } catch (error) {
    if (error instanceof InvalidAssetPath) return res.status(400).json({ success: false, message: error.message })
    console.error('重命名文件失败:', error)
    res.status(500).json({
      success: false,
      message: '重命名文件失败'
    })
  }
})

router.delete('/files/batch', authenticateToken, requireEditor, async (req, res) => {
  try {
    const { filenames, folder, type } = req.body

    if (!Array.isArray(filenames) || filenames.length === 0) {
      return res.status(400).json({
        success: false,
        message: '缺少必要的参数：filenames 数组'
      })
    }

    let targetDir = uploadsDir
    if (folder && folder !== 'root') {
      const resolvedTargetDir = resolveExistingFolderPath(folder)
      if (!resolvedTargetDir) {
        return res.status(400).json({
          success: false,
          message: '无效的文件夹路径'
        })
      }
      targetDir = resolvedTargetDir
    } else if (folder === 'root') {
      targetDir = uploadsDir
    } else if (type === 'images') {
      targetDir = imagesDir
    } else if (type === 'files') {
      targetDir = filesDir
    }

    const deletedFiles = []
    const errors = []

    const paths = filenames.map(filename => assetChild(uploadsDir, targetDir, filename))
    for (const [index, filename] of filenames.entries()) {
      const filePath = paths[index]

      if (!fs.existsSync(filePath)) {
        errors.push({ filename, reason: '文件不存在' })
        continue
      }

      try {
        fs.unlinkSync(filePath)
        deletedFiles.push(filename)
      } catch (err) {
        errors.push({ filename, reason: err.message })
      }
    }

    res.json({
      success: true,
      message: '批量删除操作完成',
      data: {
        deleted: deletedFiles,
        errors
      }
    })
  } catch (error) {
    if (error instanceof InvalidAssetPath) return res.status(400).json({ success: false, message: error.message })
    console.error('批量删除文件失败:', error)
    res.status(500).json({
      success: false,
      message: '批量删除文件失败'
    })
  }
})

router.get('/folders', authenticateToken, requireEditor, async (req, res) => {
  try {
    const index = await uploadsIndex.snapshot()
    const folders = [{ id: 'root', name: 'root', path: 'root', type: 'root' }]
    for (const folder of index.folders) {
      folders.push({ ...folder, id: 'uploads_' + folder.path.replace(/\//g, '_'), type: 'folder' })
    }

    res.json({
      success: true,
      data: folders
    })
  } catch (error) {
    console.error('获取文件夹列表失败:', error)
    res.status(500).json({
      success: false,
      message: '获取文件夹列表失败'
    })
  }
})

// 创建文件夹
router.post('/folder', authenticateToken, requireEditor, async (req, res) => {
  try {
    const { name, parentPath } = req.body

    if (!name) {
      return res.status(400).json({
        success: false,
        message: '文件夹名称不能为空'
      })
    }

    const invalidChars = /[<>:"/\|?*]/g
    if (invalidChars.test(name)) {
      return res.status(400).json({
        success: false,
        message: '文件夹名称包含无效字符'
      })
    }

    let parentDir = uploadsDir
    if (parentPath && parentPath !== 'root') {
      const resolvedParent = resolveExistingFolderPath(parentPath)
      if (!resolvedParent) {
        return res.status(400).json({
          success: false,
          message: '无效的父级路径'
        })
      }
      parentDir = resolvedParent
    }

    const targetDir = assetChild(uploadsDir, parentDir, name)

    if (fs.existsSync(targetDir)) {
      return res.status(400).json({
        success: false,
        message: '文件夹已存在'
      })
    }

    fs.mkdirSync(targetDir, { recursive: true })

    const folderPath = parentPath && parentPath !== 'root'
      ? `${parentPath}/${name}`
      : name

    res.json({
      success: true,
      message: '文件夹创建成功',
      data: {
        name,
        path: folderPath
      }
    })
  } catch (error) {
    if (error instanceof InvalidAssetPath) return res.status(400).json({ success: false, message: error.message })
    console.error('创建文件夹失败:', error)
    res.status(500).json({
      success: false,
      message: '创建文件夹失败'
    })
  }
})

// 重命名文件夹
router.put('/folder/rename', authenticateToken, requireEditor, async (req, res) => {
  try {
    const { folderPath, newFolderName } = req.body

    if (!folderPath || !newFolderName) {
      return res.status(400).json({
        success: false,
        message: '缺少必要的参数：folderPath 和 newFolderName'
      })
    }

    const invalidChars = /[<>:"/\|?*]/g
    if (invalidChars.test(newFolderName)) {
      return res.status(400).json({
        success: false,
        message: '文件夹名称包含无效字符'
      })
    }

    const sourcePath = resolveExistingFolderPath(folderPath)
    if (!sourcePath || sourcePath === uploadsDir) {
      return res.status(404).json({
        success: false,
        message: '源文件夹不存在'
      })
    }

    const parentDir = path.dirname(sourcePath)
    const targetPath = assetChild(uploadsDir, parentDir, newFolderName)

    if (fs.existsSync(targetPath)) {
      return res.status(400).json({
        success: false,
        message: '目标文件夹名已存在'
      })
    }

    fs.renameSync(sourcePath, targetPath)

    const lastSlash = folderPath.lastIndexOf('/')
    const newFolderPath = lastSlash === -1
      ? newFolderName
      : `${folderPath.substring(0, lastSlash)}/${newFolderName}`

    res.json({
      success: true,
      message: '文件夹重命名成功',
      data: {
        oldFolderPath: folderPath,
        newFolderPath
      }
    })
  } catch (error) {
    if (error instanceof InvalidAssetPath) return res.status(400).json({ success: false, message: error.message })
    console.error('重命名文件夹失败:', error)
    res.status(500).json({
      success: false,
      message: '重命名文件夹失败'
    })
  }
})

// 复制文件
router.post('/file/copy', authenticateToken, requireEditor, async (req, res) => {
  try {
    const { sourceFilename, targetFilename, sourceFolder, targetFolder } = req.body

    if (!sourceFilename || !targetFilename) {
      return res.status(400).json({
        success: false,
        message: '缺少必要的参数：sourceFilename 和 targetFilename'
      })
    }

    const invalidChars = /[<>:"/\|?*]/g
    if (invalidChars.test(targetFilename)) {
      return res.status(400).json({
        success: false,
        message: '目标文件名包含非法字符'
      })
    }

    let sourceDir = uploadsDir
    if (sourceFolder && sourceFolder !== 'root') {
      const resolvedSourceDir = resolveExistingFolderPath(sourceFolder)
      if (!resolvedSourceDir) {
        return res.status(400).json({
          success: false,
          message: '无效的源文件夹路径'
        })
      }
      sourceDir = resolvedSourceDir
    }

    const sourcePath = assetChild(uploadsDir, sourceDir, sourceFilename)

    if (!fs.existsSync(sourcePath)) {
      return res.status(404).json({
        success: false,
        message: '源文件不存在'
      })
    }

    let targetDir = uploadsDir
    if (targetFolder && targetFolder !== 'root') {
      const resolvedTargetDir = resolveExistingFolderPath(targetFolder)
      if (!resolvedTargetDir) {
        return res.status(400).json({
          success: false,
          message: '无效的目标文件夹路径'
        })
      }
      targetDir = resolvedTargetDir
    }

    const targetPath = assetChild(uploadsDir, targetDir, targetFilename)

    if (fs.existsSync(targetPath)) {
      return res.status(400).json({
        success: false,
        message: '目标文件已存在'
      })
    }

    await fs.promises.copyFile(sourcePath, targetPath, fs.constants.COPYFILE_EXCL)

    const url = targetFolder && targetFolder !== 'root'
      ? `/uploads/${targetFolder}/${targetFilename}`
      : `/uploads/${targetFilename}`

    res.json({
      success: true,
      message: '文件复制成功',
      data: {
        sourceFilename,
        targetFilename,
        url
      }
    })
  } catch (error) {
    if (error instanceof InvalidAssetPath) return res.status(400).json({ success: false, message: error.message })
    console.error('复制文件失败:', error)
    res.status(500).json({
      success: false,
      message: '复制文件失败'
    })
  }
})

router.post('/folder/copy', authenticateToken, requireEditor, async (req, res) => {
  try {
    const { sourceFolderPath, targetFolderName, targetParentPath } = req.body

    if (!sourceFolderPath || !targetFolderName) {
      return res.status(400).json({
        success: false,
        message: '缺少必要的参数：sourceFolderPath 和 targetFolderName'
      })
    }

    // 验证目标文件夹名称的安全性
    const invalidChars = /[<>:"/\\|?*]/g
    if (invalidChars.test(targetFolderName)) {
      return res.status(400).json({
        success: false,
        message: '目标文件夹名称包含无效字符'
      })
    }

    if (sourceFolderPath === 'root') {
      return res.status(400).json({
        success: false,
        message: '不支持复制根目录'
      })
    }

    const sourceDir = resolveExistingFolderPath(sourceFolderPath)

    // 检查源文件夹是否存在
    if (!sourceDir || !fs.existsSync(sourceDir)) {
      return res.status(404).json({
        success: false,
        message: '源文件夹不存在'
      })
    }

    // 确定目标父目录路径
    let targetParentDir
    if (targetParentPath && targetParentPath !== 'root') {
      const resolvedParent = resolveExistingFolderPath(targetParentPath)
      if (!resolvedParent) {
        return res.status(400).json({
          success: false,
          message: '无效的目标父级路径'
        })
      }
      targetParentDir = resolvedParent
    } else {
      targetParentDir = uploadsDir
    }

    // 确保目标父目录存在
    if (!fs.existsSync(targetParentDir)) {
      fs.mkdirSync(targetParentDir, { recursive: true })
    }

    const targetPath = assetChild(uploadsDir, targetParentDir, targetFolderName)

    // 检查目标文件夹是否已存在
    if (fs.existsSync(targetPath)) {
      return res.status(400).json({
        success: false,
        message: '目标文件夹名已存在'
      })
    }

    const subpath = path.relative(sourceDir, targetPath)
    if (!subpath || (subpath !== '..' && !subpath.startsWith('..' + path.sep) && !path.isAbsolute(subpath))) {
      return res.status(400).json({ success: false, message: '文件夹不能复制到自身目录内' })
    }
    // Copy only regular files and directories. A deployed symlink must never
    // pull another filesystem tree into the public uploads directory.
    await fs.promises.cp(sourceDir, targetPath, {
      recursive: true, force: false, errorOnExist: true,
      filter: async src => {
        const entry = await fs.promises.lstat(src)
        return !path.basename(src).startsWith('.pailink-upload-') && (entry.isFile() || entry.isDirectory())
      }
    })

    // 构建新的路径
    let newFolderPath
    if (targetParentPath && targetParentPath !== 'root') {
      newFolderPath = `${targetParentPath}/${targetFolderName}`
    } else {
      newFolderPath = targetFolderName
    }

    res.json({
      success: true,
      message: '文件夹复制成功',
      data: {
        sourceFolderPath: sourceFolderPath,
        targetFolderPath: newFolderPath
      }
    })
  } catch (error) {
    if (error instanceof InvalidAssetPath) return res.status(400).json({ success: false, message: error.message })
    console.error('复制文件夹失败:', error)
    res.status(500).json({
      success: false,
      message: '复制文件夹失败'
    })
  }
})

// 移动文件
router.post('/file/move', authenticateToken, requireEditor, async (req, res) => {
  try {
    const { sourceFilename, targetFilename, sourceFolder, targetFolder } = req.body

    if (!sourceFilename || !targetFilename) {
      return res.status(400).json({
        success: false,
        message: '缺少必要的参数：sourceFilename 和 targetFilename'
      })
    }

    const invalidChars = /[<>:"/\|?*]/g
    if (invalidChars.test(targetFilename)) {
      return res.status(400).json({
        success: false,
        message: '目标文件名包含无效字符'
      })
    }

    let sourceDir = uploadsDir
    if (sourceFolder && sourceFolder !== 'root') {
      const resolvedSourceDir = resolveExistingFolderPath(sourceFolder)
      if (!resolvedSourceDir) {
        return res.status(400).json({
          success: false,
          message: '无效的源文件夹路径'
        })
      }
      sourceDir = resolvedSourceDir
    }

    const sourcePath = assetChild(uploadsDir, sourceDir, sourceFilename)

    if (!fs.existsSync(sourcePath)) {
      return res.status(404).json({
        success: false,
        message: '源文件不存在'
      })
    }

    let targetDir = uploadsDir
    if (targetFolder && targetFolder !== 'root') {
      const resolvedTargetDir = resolveExistingFolderPath(targetFolder)
      if (!resolvedTargetDir) {
        return res.status(400).json({
          success: false,
          message: '无效的目标文件夹路径'
        })
      }
      targetDir = resolvedTargetDir
    }

    const targetPath = assetChild(uploadsDir, targetDir, targetFilename)

    if (fs.existsSync(targetPath)) {
      return res.status(400).json({
        success: false,
        message: '目标文件已存在'
      })
    }

    fs.renameSync(sourcePath, targetPath)

    const url = targetFolder && targetFolder !== 'root'
      ? `/uploads/${targetFolder}/${targetFilename}`
      : `/uploads/${targetFilename}`

    res.json({
      success: true,
      message: '文件移动成功',
      data: {
        sourceFilename,
        targetFilename,
        url
      }
    })
  } catch (error) {
    if (error instanceof InvalidAssetPath) return res.status(400).json({ success: false, message: error.message })
    console.error('移动文件失败:', error)
    res.status(500).json({
      success: false,
      message: '移动文件失败'
    })
  }
})

// 移动文件夹
router.post('/folder/move', authenticateToken, requireEditor, async (req, res) => {
  try {
    const { sourceFolderPath, targetFolderName, targetParentPath } = req.body

    if (!sourceFolderPath || !targetFolderName) {
      return res.status(400).json({
        success: false,
        message: '缺少必要的参数：sourceFolderPath 和 targetFolderName'
      })
    }

    if (sourceFolderPath === 'root') {
      return res.status(400).json({
        success: false,
        message: '不支持移动根目录'
      })
    }

    const invalidChars = /[<>:"/\|?*]/g
    if (invalidChars.test(targetFolderName)) {
      return res.status(400).json({
        success: false,
        message: '目标文件夹名称包含无效字符'
      })
    }

    const sourceDir = resolveExistingFolderPath(sourceFolderPath)
    if (!sourceDir || !fs.existsSync(sourceDir)) {
      return res.status(404).json({
        success: false,
        message: '源文件夹不存在'
      })
    }

    let targetParentDir = uploadsDir
    if (targetParentPath && targetParentPath !== 'root') {
      const resolvedParent = resolveExistingFolderPath(targetParentPath)
      if (!resolvedParent) {
        return res.status(400).json({
          success: false,
          message: '无效的目标父级路径'
        })
      }
      targetParentDir = resolvedParent
    }

    const targetPath = assetChild(uploadsDir, targetParentDir, targetFolderName)

    if (fs.existsSync(targetPath)) {
      return res.status(400).json({
        success: false,
        message: '目标文件夹名已存在'
      })
    }

    fs.renameSync(sourceDir, targetPath)

    const newFolderPath = targetParentPath && targetParentPath !== 'root'
      ? `${targetParentPath}/${targetFolderName}`
      : targetFolderName

    res.json({
      success: true,
      message: '文件夹移动成功',
      data: {
        sourceFolderPath,
        targetFolderPath: newFolderPath
      }
    })
  } catch (error) {
    if (error instanceof InvalidAssetPath) return res.status(400).json({ success: false, message: error.message })
    console.error('移动文件夹失败:', error)
    res.status(500).json({
      success: false,
      message: '移动文件夹失败'
    })
  }
})

// 删除文件夹
router.delete('/folder', authenticateToken, requireEditor, async (req, res) => {
  try {
    const { folderPath } = req.query

    if (!folderPath || folderPath === 'root') {
      return res.status(400).json({
        success: false,
        message: '无效的文件夹路径'
      })
    }

    const targetPath = resolveExistingFolderPath(folderPath)

    if (!targetPath || !fs.existsSync(targetPath)) {
      return res.status(404).json({
        success: false,
        message: '文件夹不存在'
      })
    }

    const items = fs.readdirSync(targetPath)
    if (items.length > 0) {
      return res.status(400).json({
        success: false,
        message: '文件夹不为空，无法删除'
      })
    }

    fs.rmdirSync(targetPath)

    res.json({
      success: true,
      message: '文件夹删除成功'
    })
  } catch (error) {
    if (error instanceof InvalidAssetPath) return res.status(400).json({ success: false, message: error.message })
    console.error('删除文件夹失败:', error)
    res.status(500).json({
      success: false,
      message: '删除文件夹失败'
    })
  }
})

module.exports = router
