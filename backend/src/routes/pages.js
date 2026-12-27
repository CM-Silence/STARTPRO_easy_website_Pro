const express = require('express')
const router = express.Router()
const db = require('../config/database')
const { authenticateToken, requireEditor, logActivity } = require('../middleware/auth')
const {
  validateCreatePage,
  validatePagination,
  validateId,
  validateSlug
} = require('../middleware/validation')
const { parseTemplateData, generateHtmlFromComponents } = require('../utils/pageContent')
const { resolveLang } = require('../utils/resolveLang')
const { computeMissingPageTranslations } = require('../utils/pageTranslation')

const { authenticateContentRead, canReadDrafts } = require('../middleware/contentVisibility')
const { loadPageTags, normalizeTagIds, replacePageTags } = require('../utils/pageTags')
const withTransaction = require('../utils/withTransaction')

const legacyTagFormFields = [
  'tags', 'title', 'slug', 'content', 'excerpt', 'featured_image', 'meta_title',
  'meta_description', 'published', 'sort_order', 'show_updated_date'
]

// Helpers
const normalizeSlug = (title, slug) => {
  let pageSlug = slug
  if (title && title.includes('首页') && pageSlug === '/') {
    pageSlug = 'home'
  }
  if (pageSlug && typeof pageSlug === 'string') {
    pageSlug = pageSlug.trim()
    if (pageSlug === '' || pageSlug === '/') {
      pageSlug = 'home'
    }
  } else {
    pageSlug = 'page-' + Date.now()
  }
  return pageSlug
}

// 获取所有页面（支持分页和搜索）
router.get('/', authenticateContentRead, validatePagination, async (req, res) => {
  try {
    const { page = 1, limit = 10, search } = req.query
    const pageNum = parseInt(page)
    const limitNum = parseInt(limit)
    const offset = (pageNum - 1) * limitNum
    const lang = resolveLang(req.query.lang)

    let whereClause = 'WHERE pages.lang = ?'
    if (!canReadDrafts(req)) whereClause += ' AND pages.published = 1'
    const searchParams = [lang]

    if (search) {
      whereClause += ' AND (title LIKE ? OR content LIKE ?)'
      searchParams.push(`%${search}%`, `%${search}%`)
    }

    let tagFilterSql = ''
    let tagFilterParams = []
    const tagIds = req.query.tagIds
    const includeNoTags = req.query.includeNoTags === 'true'

    let cleanedTagIds = []
    if (tagIds) {
      const tagIdArray = Array.isArray(tagIds) ? tagIds : [tagIds]
      cleanedTagIds = tagIdArray
        .map((id) => {
          const cleanId = String(id).replace(/^tag_/, '')
          const numId = Number(cleanId)
          return isNaN(numId) ? null : numId
        })
        .filter((id) => id !== null && id > 0)
    }

    if (cleanedTagIds.length > 0 || includeNoTags) {
      const conditions = []
      if (cleanedTagIds.length > 0) {
        const placeholders = cleanedTagIds.map(() => '?').join(',')
        conditions.push(`pages.id IN (SELECT DISTINCT page_id FROM page_tags WHERE tag_id IN (${placeholders}))`)
        tagFilterParams = [...cleanedTagIds]
      }
      if (includeNoTags) {
        conditions.push(`pages.id NOT IN (SELECT DISTINCT page_id FROM page_tags WHERE page_id IS NOT NULL)`)
      }
      if (conditions.length > 0) {
        tagFilterSql = `AND (${conditions.join(' OR ')})`
      }
    }

    const countSql = `SELECT COUNT(*) as total FROM pages ${whereClause} ${tagFilterSql}`
    const [countResult] = await db.execute(countSql, [...searchParams, ...tagFilterParams])
    const total = countResult[0].total

    const [pages] = await db.execute(
      `
      SELECT
        pages.id, pages.title, pages.slug, pages.excerpt, pages.featured_image,
        pages.meta_title, pages.meta_description, pages.published, pages.sort_order, pages.template_data,
        pages.is_synced,
        pages.created_at, pages.updated_at,
        u.username as created_by_name
      FROM pages
      LEFT JOIN users u ON pages.created_by = u.id
      ${whereClause} ${tagFilterSql}
      ORDER BY pages.sort_order ASC, pages.created_at DESC
      LIMIT ${limitNum} OFFSET ${offset}
    `,
      [...searchParams, ...tagFilterParams]
    )

    const tagsByPage = await loadPageTags(pages.map((page) => page.id))
    const processedPages = pages.map((page) => ({
      ...page,
      template_data: parseTemplateData(page.template_data),
      tags: tagsByPage.get(page.id) || []
    }))

    // 中文列表：附带 AI 同步状态（是否已同步到所有语言、缺失哪些语言）
    if (lang === 'zh' && processedPages.length) {
      try {
        const missing = await computeMissingPageTranslations(processedPages)
        processedPages.forEach((p) => {
          const miss = missing.get(p.id) || []
          p.syncStatus = { missing: miss, synced: miss.length === 0 }
        })
      } catch (e) {
        console.error('计算页面同步状态失败', e)
      }
    }

    res.json({
      success: true,
      data: processedPages,
      meta: {
        current_page: pageNum,
        per_page: limitNum,
        total,
        total_pages: Math.ceil(total / limitNum),
        has_next: pageNum < Math.ceil(total / limitNum),
        has_prev: pageNum > 1
      }
    })
  } catch (error) {
    console.error('获取页面列表失败:', error)
    res.status(500).json({
      success: false,
      message: '获取页面列表失败'
    })
  }
})

// 获取页面组件数据
router.get('/:id/components', authenticateContentRead, validateId, async (req, res) => {
  try {
    const { id } = req.params
    const draftAccess = canReadDrafts(req)
    const [pages] = await db.execute(
      `SELECT template_data FROM pages WHERE id = ?${draftAccess ? '' : ' AND published = 1'}`, [id]
    )
    if (pages.length === 0) {
      return res.status(404).json({ success: false, message: '页面不存在' })
    }

    const templateData = parseTemplateData(pages[0].template_data)
    // AI 同步与页面渲染均使用 template_data，旧组件区块只用于没有模板组件的数据。
    if (Array.isArray(templateData?.components)) {
      return res.json({ success: true, data: templateData.components })
    }

    const [components] = await db.execute(
      `
      SELECT component_id as id, component_type as type, component_props as props
      FROM component_blocks b
      JOIN pages p ON p.id = b.page_id
      WHERE b.page_id = ?${draftAccess ? '' : ' AND p.published = 1 AND b.is_published = 1'}
      ORDER BY b.sort_order ASC
    `,
      [id]
    )

    res.json({
      success: true,
      data: components
    })
  } catch (error) {
    console.error('获取页面组件失败:', error)
    res.status(500).json({
      success: false,
      message: '获取页面组件失败'
    })
  }
})

// Only editors can use the legacy detail URLs to preview unpublished pages.
const readPage = async (req, res) => {
  try {
    const bySlug = req.params.slug !== undefined
    const condition = bySlug ? 'p.slug = ? AND p.lang = ?' : 'p.id = ?'
    const params = bySlug ? [req.params.slug, resolveLang(req.query.lang)] : [req.params.id]
    const [pages] = await db.execute(
      `SELECT p.*, u.username AS created_by_name FROM pages p
       LEFT JOIN users u ON p.created_by = u.id
       WHERE ${condition}${canReadDrafts(req) ? '' : ' AND p.published = 1'}`,
      params
    )
    const page = pages[0]
    if (!page) return res.status(404).json({ success: false, message: '页面不存在' })

    const tags = await loadPageTags([page.id])
    if (page.published) {
      db.execute(
        'INSERT INTO activity_logs (user_id, action, resource_type, resource_id, description, ip_address, user_agent) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [req.user?.id || null, 'view', 'page', page.id, `访问页面: ${page.title}`,
          req.ip || req.connection.remoteAddress || null, req.get('User-Agent') || null]
      ).catch((err) => console.error('记录页面访问日志失败:', err))
    }

    res.json({
      success: true,
      data: { ...page, template_data: parseTemplateData(page.template_data), tags: tags.get(page.id) || [] }
    })
  } catch (error) {
    console.error('获取页面失败:', error)
    res.status(500).json({ success: false, message: '获取页面失败' })
  }
}

router.get('/:id', authenticateContentRead, validateId, readPage)

// The home redirect only needs publication status. Do not count this as a view.
router.head('/slug/:slug', validateSlug, async (req, res) => {
  try {
    const [rows] = await db.execute(
      'SELECT 1 FROM pages WHERE slug = ? AND lang = ? AND published = 1 LIMIT 1',
      [req.params.slug, resolveLang(req.query.lang)]
    )
    if (!rows.length) return res.status(404).end()
    res.set('X-Page-Published', '1').status(200).end()
  } catch (error) {
    console.error('检查页面状态失败:', error)
    res.status(500).end()
  }
})
router.get('/slug/:slug', authenticateContentRead, validateSlug, readPage)

// 创建新页面
router.post('/',
  authenticateToken,
  requireEditor,
  validateCreatePage,
  logActivity('create', 'page'),
  async (req, res) => {
    try {
      const pageData = { ...req.body, created_by: req.user.id }
      pageData.lang = resolveLang(pageData.lang)
      const parsedTemplateData = parseTemplateData(pageData.template_data)
      const contentFromTemplate = (!pageData.content || pageData.content.trim() === '') && parsedTemplateData?.components
        ? generateHtmlFromComponents(parsedTemplateData.components)
        : pageData.content
      const templateDataToStore = parsedTemplateData ? JSON.stringify(parsedTemplateData) : null

      const pageSlug = normalizeSlug(pageData.title, pageData.slug)

      const [existingPages] = await db.execute('SELECT id FROM pages WHERE slug = ? AND lang = ?', [pageSlug, pageData.lang])
      if (existingPages.length > 0) {
        return res.status(400).json({
          success: false,
          message: 'URL别名已存在'
        })
      }

      const tagIds = normalizeTagIds(pageData.tags ?? [])
      if (!tagIds) return res.status(400).json({ success: false, message: '标签无效' })
      const result = await withTransaction(async (connection) => {
        const [result] = await connection.execute(
          `
          INSERT INTO pages (
            title, slug, lang, content, excerpt, featured_image,
            meta_title, meta_description, published, sort_order, template_data, created_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
          [
            pageData.title,
            pageSlug,
            pageData.lang,
            contentFromTemplate,
            pageData.excerpt || null,
            pageData.featured_image || null,
            pageData.meta_title || null,
            pageData.meta_description || null,
            pageData.published,
            pageData.sort_order || 0,
            templateDataToStore,
            pageData.created_by
          ]
        )
        if (tagIds.length) await replacePageTags(connection, result.insertId, tagIds)
        return result
      })

      res.status(201).json({
        success: true,
        message: '页面创建成功',
        data: {
          id: result.insertId,
          ...pageData,
          content: contentFromTemplate,
          template_data: parsedTemplateData
        }
      })

      if (parsedTemplateData && parsedTemplateData.components && Array.isArray(parsedTemplateData.components)) {
        try {
          for (let i = 0; i < parsedTemplateData.components.length; i++) {
            const component = parsedTemplateData.components[i]
            await db.execute(
              `INSERT INTO component_blocks (page_id, component_id, component_type, component_props, sort_order) VALUES (?, ?, ?, ?, ?)`,
              [
                result.insertId,
                component.id,
                component.type,
                JSON.stringify(component.props),
                i
              ]
            )
          }
        } catch (componentError) {
          console.error('创建组件区块数据失败:', componentError)
        }
      }
    } catch (error) {
      console.error('创建页面失败:', error)
      res.status(500).json({
        success: false,
        message: '创建页面失败'
      })
    }
  }
)

// 更新页面
router.put('/:id',
  authenticateToken,
  requireEditor,
  validateId,
  logActivity('update', 'page'),
  async (req, res) => {
    try {
      const { id } = req.params
      // The deployed page-list editor posts a list snapshot with an empty
      // content placeholder when changing tags. Never write that snapshot back.
      const legacyTagForm = Array.isArray(req.body.tags) && req.body.content === '' &&
        Object.keys(req.body).length === legacyTagFormFields.length &&
        legacyTagFormFields.every((key) => Object.hasOwn(req.body, key))
      const payload = legacyTagForm ? { tags: req.body.tags } : { ...req.body }
      const tagIds = payload.tags === undefined ? undefined : normalizeTagIds(payload.tags)
      if (tagIds === null) return res.status(400).json({ success: false, message: '标签无效' })
      const updates = []
      const values = []

      const [existingPages] = await db.execute('SELECT id, lang FROM pages WHERE id = ?', [id])
      if (existingPages.length === 0) {
        return res.status(404).json({
          success: false,
          message: '页面不存在'
        })
      }
      const existingLang = existingPages[0].lang || 'zh'

      const parsedTemplateData = parseTemplateData(payload.template_data)
      if (parsedTemplateData && (!payload.content || payload.content.trim() === '')) {
        payload.content = generateHtmlFromComponents(parsedTemplateData.components || [])
      }
      if (parsedTemplateData) {
        payload.template_data = JSON.stringify(parsedTemplateData)
      }

      const allowedFields = ['title', 'slug', 'content', 'excerpt', 'featured_image', 'meta_title', 'meta_description', 'published', 'sort_order', 'template_data']

      allowedFields.forEach((field) => {
        if (payload[field] !== undefined) {
          if (field === 'slug') {
            let slugValue = payload[field]
            if (payload.title && payload.title.includes('首页') && slugValue === '/') {
              slugValue = 'home'
            }
            if (slugValue && typeof slugValue === 'string') {
              slugValue = slugValue.trim()
              if (slugValue === '' || slugValue === '/') {
                slugValue = 'home'
              }
            } else {
              slugValue = 'page-' + Date.now()
            }
            updates.push(`${field} = ?`)
            values.push(slugValue)
          } else {
            updates.push(`${field} = ?`)
            values.push(payload[field])
          }
        }
      })

      if (updates.length === 0 && tagIds === undefined) {
        return res.status(400).json({
          success: false,
          message: '没有可更新的字段'
        })
      }

      if (payload.slug) {
        let slugToCheck = payload.slug
        if (payload.title === '首页' && slugToCheck === '/') {
          slugToCheck = 'home'
        }
        const [conflictPages] = await db.execute('SELECT id FROM pages WHERE slug = ? AND lang = ? AND id != ?', [slugToCheck, existingLang, id])
        if (conflictPages.length > 0) {
          return res.status(400).json({
            success: false,
            message: 'URL别名已存在'
          })
        }
      }

      await withTransaction(async (connection) => {
        if (updates.length > 0) {
          values.push(id)
          await connection.execute(`UPDATE pages SET ${updates.join(', ')}, is_synced = 0, updated_at = NOW() WHERE id = ?`, values)
        } else {
          await connection.execute('UPDATE pages SET updated_at = NOW() WHERE id = ?', [id])
        }

        if (tagIds !== undefined) await replacePageTags(connection, id, tagIds)
      })

      if (parsedTemplateData) {
        try {
          await db.execute('DELETE FROM component_blocks WHERE page_id = ?', [id])
          if (parsedTemplateData.components && Array.isArray(parsedTemplateData.components)) {
            for (let i = 0; i < parsedTemplateData.components.length; i++) {
              const component = parsedTemplateData.components[i]
              await db.execute(
                `INSERT INTO component_blocks (page_id, component_id, component_type, component_props, sort_order) VALUES (?, ?, ?, ?, ?)`,
                [
                  id,
                  component.id,
                  component.type,
                  JSON.stringify(component.props),
                  i
                ]
              )
            }
          }
        } catch (componentError) {
          console.error('更新组件区块数据失败:', componentError)
        }
      }

      res.json({
        success: true,
        message: '页面更新成功'
      })
    } catch (error) {
      console.error('更新页面失败:', error)
      res.status(500).json({
        success: false,
        message: '更新页面失败'
      })
    }
  }
)

// 删除页面
router.delete('/:id',
  authenticateToken,
  requireEditor,
  validateId,
  logActivity('delete', 'page'),
  async (req, res) => {
    try {
      const { id } = req.params

      const [existingPages] = await db.execute('SELECT id FROM pages WHERE id = ?', [id])
      if (existingPages.length === 0) {
        return res.status(404).json({
          success: false,
          message: '页面不存在'
        })
      }

      await db.execute('DELETE FROM pages WHERE id = ?', [id])

      res.json({
        success: true,
        message: '页面删除成功'
      })
    } catch (error) {
      console.error('删除页面失败:', error)
      res.status(500).json({
        success: false,
        message: '删除页面失败'
      })
    }
  }
)

// 批量更新页面排序
router.put('/batch/sort',
  authenticateToken,
  requireEditor,
  async (req, res) => {
    try {
      const { pages } = req.body

      if (!Array.isArray(pages)) {
        return res.status(400).json({
          success: false,
          message: '请提供有效的页面排序数据'
        })
      }

      for (const page of pages) {
        if (page.id && typeof page.sort_order === 'number') {
          await db.execute('UPDATE pages SET sort_order = ? WHERE id = ?', [page.sort_order, page.id])
        }
      }

      res.json({
        success: true,
        message: '页面排序更新成功'
      })
    } catch (error) {
      console.error('更新页面排序失败:', error)
      res.status(500).json({
        success: false,
        message: '更新页面排序失败'
      })
    }
  }
)

module.exports = router
