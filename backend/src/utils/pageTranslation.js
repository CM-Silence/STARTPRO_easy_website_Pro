const { createHash } = require('node:crypto')
const { isDeepStrictEqual } = require('node:util')
const db = require('../config/database')
const { translatePageContent } = require('./aiTranslate')
const { parseTemplateData } = require('./pageContent')
const { getTargetLangs, isFresh } = require('./syncStatus')

const TEXT_FIELDS = ['title', 'excerpt', 'meta_title', 'meta_description']

function fingerprint(value) {
  // MySQL JSON and the editor can return the same props with different key orders.
  const json = JSON.stringify(value, (_, item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return item
    return Object.fromEntries(Object.keys(item).sort().map((key) => [key, item[key]]))
  })
  return createHash('sha256').update(json).digest('hex')
}

function pageSourceHash(page, template) {
  return fingerprint([page.id, ...TEXT_FIELDS.map((field) => page[field] || ''), template])
}

function indexComponents(template) {
  const components = Array.isArray(template?.components) ? template.components : []
  const occurrences = new Map()
  return new Map(components.map((component) => {
    const identity = JSON.stringify([component.id, component.type])
    const occurrence = occurrences.get(identity) || 0
    occurrences.set(identity, occurrence + 1)
    return [`${identity}:${occurrence}`, component]
  }))
}

async function buildPageTranslation(source, target, lang) {
  const template = parseTemplateData(source.template_data)
  const sourceComponents = indexComponents(template)
  const targetComponents = indexComponents(parseTemplateData(target?.template_data))
  const orderedTargets = Array.from(targetComponents.entries())
  const previous = parseTemplateData(target?.source_snapshot)
  const baseline = previous?.sourceId === source.id ? previous : null
  const snapshot = { sourceId: source.id, sourceHash: pageSourceHash(source, template), fields: {}, components: {} }
  const payload = {}
  const text = {}
  const needsTranslation = []

  for (const field of TEXT_FIELDS) {
    const value = source[field] || ''
    const hash = fingerprint(value)
    snapshot.fields[field] = hash
    if (baseline?.fields?.[field] === hash) {
      text[field] = target[field]
    } else if (value.trim()) {
      payload[field] = value
    } else {
      text[field] = field === 'title' ? value : null
    }
  }

  for (const [key, component] of sourceComponents) {
    const existing = targetComponents.get(key)
    if (component.locked || existing?.locked) {
      // Locks belong to the language being edited. Seed a missing translation with the original text.
      if (!existing) targetComponents.set(key, { ...component, locked: false })
      // Keep the last translated fingerprint so skipped source edits are picked up after unlocking.
      if (baseline?.components?.[key]) snapshot.components[key] = baseline.components[key]
      continue
    }
    const hash = fingerprint(component)
    snapshot.components[key] = hash
    if (!targetComponents.has(key) || baseline?.components?.[key] !== hash) {
      needsTranslation.push(key)
    }
  }
  if (needsTranslation.length) {
    payload.components = needsTranslation.map((key) => {
      const { id, type, props } = sourceComponents.get(key)
      return { id, type, props: props || {} }
    })
  }

  if (Object.keys(payload).length) {
    const { components, ...translatedText } = await translatePageContent(payload, lang)
    Object.assign(text, translatedText)
    needsTranslation.forEach((key, index) => {
      targetComponents.set(key, { ...sourceComponents.get(key), props: components[index].props })
    })
  }

  // The source controls structure and order. Existing translations follow their component IDs.
  const components = Array.from(sourceComponents.keys(), (key) => targetComponents.get(key))
  // A translation may contain a locally locked block that no longer exists on the source page.
  orderedTargets.forEach(([key, component], index) => {
    if (component.locked && !sourceComponents.has(key)) components.splice(index, 0, component)
  })
  return { ...text, template_data: { ...template, components }, snapshot }
}

async function computeMissingPageTranslations(pages) {
  const langs = await getTargetLangs()
  if (!langs.length) return new Map(pages.map(({ id }) => [id, []]))

  const slugs = pages.map(({ slug }) => slug)
  const [targets] = await db.execute(
    `SELECT p.lang, p.slug, p.updated_at,
            JSON_UNQUOTE(JSON_EXTRACT(s.source_snapshot, '$.sourceHash')) AS source_hash
     FROM pages p LEFT JOIN page_translation_snapshots s ON s.page_id = p.id
     WHERE p.lang IN (${langs.map(() => '?').join(',')}) AND p.slug IN (${slugs.map(() => '?').join(',')})`,
    [...langs, ...slugs]
  )
  const byPageAndLang = new Map(targets.map((target) => [JSON.stringify([target.slug, target.lang]), target]))
  return new Map(pages.map((page) => {
    const sourceHash = pageSourceHash(page, page.template_data)
    const missing = langs.filter((lang) => {
      const target = byPageAndLang.get(JSON.stringify([page.slug, lang]))
      if (!target) return true
      return target.source_hash ? target.source_hash !== sourceHash : !isFresh(target.updated_at, page.updated_at)
    })
    return [page.id, missing]
  }))
}

async function readSource(connection, id, lock = false) {
  const [rows] = await connection.execute(
    `SELECT id, slug, title, excerpt, meta_title, meta_description, template_data, updated_at,
            featured_image, published, sort_order
     FROM pages WHERE id = ? AND lang = 'zh'${lock ? ' FOR UPDATE' : ''}`,
    [id]
  )
  return rows[0]
}

async function readTarget(connection, slug, lang, lock = false) {
  const [rows] = await connection.execute(
    `SELECT p.id, p.title, p.excerpt, p.meta_title, p.meta_description, p.template_data, p.updated_at, s.source_snapshot
     FROM pages p LEFT JOIN page_translation_snapshots s ON s.page_id = p.id
     WHERE p.lang = ? AND p.slug = ?${lock ? ' FOR UPDATE' : ''}`,
    [lang, slug]
  )
  return rows[0]
}

async function syncPage({ srcId, lang, userId }) {
  const source = await readSource(db, srcId)
  if (!source) throw new Error(`未找到 lang=zh 的页面 id=${srcId}`)
  const target = await readTarget(db, source.slug, lang)
  if (target?.id === source.id) throw new Error('目标语言不能为中文')
  const translated = await buildPageTranslation(source, target, lang)
  const fields = [translated.title, translated.excerpt, translated.meta_title, translated.meta_description,
    JSON.stringify(translated.template_data)]

  const connection = await db.getConnection()
  try {
    await connection.beginTransaction()
    // Recheck under locks before writing. AI requests run outside the transaction.
    const currentSource = await readSource(connection, srcId, true)
    const currentTarget = await readTarget(connection, source.slug, lang, true)
    if (!isDeepStrictEqual(currentSource, source) || !isDeepStrictEqual(currentTarget, target)) {
      throw new Error('同步期间页面已更新，请重试')
    }

    let targetId = target?.id
    if (target) {
      await connection.execute(
        `UPDATE pages SET title=?, excerpt=?, meta_title=?, meta_description=?, template_data=?, updated_at=NOW() WHERE id=?`,
        [...fields, targetId]
      )
    } else {
      const [result] = await connection.execute(
        `INSERT INTO pages (title, excerpt, meta_title, meta_description, template_data, slug, lang, content,
                            featured_image, published, sort_order, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?, ?)`,
        [...fields, source.slug, lang, source.featured_image || null, source.published, source.sort_order || 0, userId]
      )
      targetId = result.insertId
    }

    const snapshot = JSON.stringify(translated.snapshot)
    await connection.execute(
      `INSERT INTO page_translation_snapshots (page_id, source_snapshot) VALUES (?, ?)
       ON DUPLICATE KEY UPDATE source_snapshot = ?`,
      [targetId, snapshot, snapshot]
    )
    await connection.commit()
    return { type: 'page', srcId, lang, targetId }
  } catch (error) {
    await connection.rollback()
    throw error
  } finally {
    connection.release()
  }
}

module.exports = { syncPage, computeMissingPageTranslations, buildPageTranslation }
