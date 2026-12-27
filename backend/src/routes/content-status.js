const express = require('express')

const router = express.Router()

const db = require('../config/database')
const { resolveLang } = require('../utils/resolveLang')

// 版本是供客户端比较的不透明字符串。按可见行计算，兼容旧数据库精确到秒的时间戳。
// 在同一语言的并发访问间共享结果；限制缓存大小，避免任意 lang 参数无限占用内存。
const versions = new Map()
function getVersions(lang) {
  const cached = versions.get(lang)
  if (cached && cached.expires > Date.now()) return cached.promise
  if (versions.size >= 64) versions.delete(versions.keys().next().value)
  const promise = db.execute(
    `SELECT
      (SELECT CAST(CONCAT(COUNT(*), '-', BIT_XOR(CRC32(JSON_ARRAY(id, name, url, target, parent_id, sort_order)))) AS CHAR CHARACTER SET utf8mb4)
         FROM navigation WHERE is_active = 1 AND lang = ?) AS navigation,
      (SELECT CAST(CONCAT(COUNT(*), '-', BIT_XOR(CRC32(JSON_ARRAY(id, lang, setting_key, setting_type, setting_value)))) AS CHAR CHARACTER SET utf8mb4)
         FROM settings WHERE lang IN ('zh', ?)) AS settings,
      (SELECT CAST(CONCAT(COUNT(*), '-', BIT_XOR(CRC32(JSON_ARRAY(id, title, date, summary, link, image, pinned, created_at, updated_at)))) AS CHAR CHARACTER SET utf8mb4)
         FROM news WHERE published = 1 AND lang = ?) AS news,
      (SELECT CAST(CONCAT(COUNT(*), '-', BIT_XOR(CRC32(JSON_ARRAY(id, suffix, display_name, is_enabled, is_system)))) AS CHAR CHARACTER SET utf8mb4)
         FROM languages) AS languages`, [lang, lang, lang]
  ).then(([[row]]) => row).catch((error) => {
    if (versions.get(lang)?.promise === promise) versions.delete(lang)
    throw error
  })
  versions.set(lang, { promise, expires: Date.now() + 2000 })
  return promise
}

router.get('/status', async (req, res) => {
  try {
    const row = await getVersions(resolveLang(req.query.lang))

    res.json({
      success: true,
      data: row
    })
  } catch (error) {
    console.error('获取内容状态失败:', error)
    res.status(500).json({
      success: false,
      message: '获取内容状态失败'
    })
  }
})

module.exports = router
