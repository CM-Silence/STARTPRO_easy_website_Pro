const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const multer = require('multer')
const { assetChild, resolveAssetPath } = require('./assetPaths')

function positiveInteger(value, fallback) {
  const n = Number(value)
  return Number.isSafeInteger(n) && n > 0 ? n : fallback
}

async function stageInDestination(file, directory) {
  if (file.destination === directory) return
  const local = path.join(directory, '.pailink-upload-' + crypto.randomUUID())
  try {
    await fs.promises.rename(file.path, local)
  } catch (error) {
    if (error.code !== 'EXDEV') throw error
    // Older multipart clients may send the folder after the file. The final
    // folder may be on a separate mount from the initial staging location.
    try {
      await fs.promises.copyFile(file.path, local, fs.constants.COPYFILE_EXCL)
      await fs.promises.unlink(file.path)
    } catch (copyError) {
      await fs.promises.unlink(local).catch(() => {})
      throw copyError
    }
  }
  file.path = local
  file.destination = directory
}

// At most ten files per batch. Do not yield between a rename and its rollback
// record. A failed replacement must not discard an older published file.
function publishBatch(root, directory, targets) {
  const completed = []
  try {
    for (const { file, name } of targets) {
      const dest = assetChild(root, directory, name)
      const existing = fs.lstatSync(dest, { throwIfNoEntry: false })
      if (existing && !existing.isFile()) throw new Error('同名目标不是普通文件')
      const entry = { dest, backup: null, published: false }
      completed.push(entry)
      if (targets.length > 1 && existing) {
        const backup = path.join(directory, '.pailink-upload-' + crypto.randomUUID())
        fs.renameSync(dest, backup)
        entry.backup = backup
      }
      fs.renameSync(file.path, dest)
      entry.published = true
    }
  } catch (error) {
    for (const entry of completed.reverse()) {
      try {
        if (entry.backup) fs.renameSync(entry.backup, entry.dest)
        else if (entry.published) fs.unlinkSync(entry.dest)
      } catch (restoreError) {
        console.error('无法回滚素材文件', entry.dest, restoreError.code)
      }
    }
    throw error
  }
  for (const entry of completed) {
    if (entry.backup) {
      try { fs.unlinkSync(entry.backup) } catch (error) {
        console.error('无法清理素材备份', entry.backup, error.code)
      }
    }
  }
  for (const { file, name } of targets) {
    file.path = path.join(directory, name)
    file.filename = name
    file.destination = directory
  }
}

function createAssetUploader(root, options = {}) {
  const imageMb = positiveInteger(options.imageMb, 32)
  const fileMb = positiveInteger(options.fileMb, 256)
  const maxActive = positiveInteger(options.maxActive, 8)
  let active = 0

  function directoryFor(folder) {
    const target = resolveAssetPath(root, folder === undefined || folder === 'root' ? '' : folder)
    fs.mkdirSync(target, { recursive: true })
    return target
  }

  const storage = multer.diskStorage({
    destination(req, file, done) {
      try { done(null, directoryFor(req.body.folder)) } catch (error) { done(error) }
    },
    // Multer truncates and may remove its destination on failure. Write to a
    // private temporary name so a rejected replacement preserves the old URL.
    filename(req, file, done) { done(null, '.pailink-upload-' + crypto.randomUUID()) }
  })

  return function uploader({ image = false, multiple = false, fileFilter, nameFor, prepare }) {
    const files = multiple ? 10 : 1
    const limitMb = image ? imageMb : fileMb
    const parser = multer({
      storage, fileFilter,
      limits: { fileSize: limitMb * 1024 * 1024, files, fields: 16, parts: files + 17, fieldSize: 16384 }
    })
    const parse = multiple ? parser.array('files', files) : parser.single('file')

    return (req, res, next) => {
      if (active >= maxActive) return res.status(429).json({ success: false, message: '上传繁忙，请稍后重试' })
      active++
      let released = false
      const release = () => {
        if (!released) active--
        released = true
      }
      res.once('close', release)
      parse(req, res, async error => {
        const uploads = multiple ? req.files || [] : req.file ? [req.file] : []
        try {
          if (error) throw error
          if (!uploads.length) throw new Error('请选择要上传的文件')
          const folder = req.body.folder || 'root'
          const directory = directoryFor(folder)
          const targets = uploads.map(file => {
            const name = nameFor(file.originalname, folder, directory)
            assetChild(root, directory, name)
            return { file, name }
          })
          for (const { file, name } of targets) {
            if (prepare) await prepare(file, name)
            await stageInDestination(file, directory)
          }
          publishBatch(root, directory, targets)
          next()
        } catch (err) {
          await Promise.all(uploads.filter(file => file?.path && path.basename(file.path).startsWith('.pailink-upload-'))
            .map(file => fs.promises.unlink(file.path).catch(() => {})))
          const isLarge = err.code === 'LIMIT_FILE_SIZE'
          res.status(isLarge ? 413 : 400).json({
            success: false,
            message: isLarge ? '单个文件不能超过 ' + limitMb + ' MB' : err.syscall ? '上传失败' : err.message || '上传失败'
          })
        } finally {
          release()
          res.off('close', release)
        }
      })
    }
  }
}

module.exports = { createAssetUploader }
