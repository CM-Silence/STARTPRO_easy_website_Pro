const db = require('../config/database')

async function loadPageTags(pageIds) {
  const tagsByPage = new Map()
  if (!pageIds.length) return tagsByPage
  const placeholders = pageIds.map(() => '?').join(',')
  const [rows] = await db.execute(
    `SELECT pt.page_id, t.id, t.name FROM page_tags pt
     JOIN tags t ON t.id = pt.tag_id WHERE pt.page_id IN (${placeholders}) ORDER BY t.name, t.id`,
    pageIds
  )
  for (const row of rows) {
    if (!tagsByPage.has(row.page_id)) tagsByPage.set(row.page_id, [])
    tagsByPage.get(row.page_id).push({ id: `tag_${row.id}`, name: row.name })
  }
  return tagsByPage
}

// Accept the prefixed IDs from the original editor as well as numeric API IDs.
function normalizeTagIds(raw) {
  const ids = new Set()
  for (const item of Array.isArray(raw) ? raw : [raw]) {
    const value = typeof item === 'string' ? item.replace(/^tag_/, '') : item
    if ((typeof value !== 'number' && typeof value !== 'string') || !/^\d+$/.test(String(value))) return null
    const id = Number(value)
    if (!Number.isSafeInteger(id) || id <= 0) return null
    ids.add(id)
  }
  return [...ids]
}

// Caller owns the transaction and the parent row lock.
async function replacePageTags(connection, pageId, ids) {
  await connection.execute('DELETE FROM page_tags WHERE page_id = ?', [pageId])
  if (ids.length) {
    const placeholders = ids.map(() => '(?, ?)').join(',')
    await connection.execute(
      `INSERT INTO page_tags (page_id, tag_id) VALUES ${placeholders}`,
      ids.flatMap((id) => [pageId, id])
    )
  }
}

module.exports = { loadPageTags, normalizeTagIds, replacePageTags }
