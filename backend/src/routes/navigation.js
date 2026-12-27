const express = require('express')
const router = express.Router()
const db = require('../config/database')
const { 
  authenticateToken, 
  requireEditor, 
  logActivity 
} = require('../middleware/auth')
const { resolveLang } = require('../utils/resolveLang')
const withTransaction = require('../utils/withTransaction')
const { computeMissing } = require('../utils/syncStatus')

// 获取所有导航项目（公开接口）
router.get('/', async (req, res) => {
  try {
    const lang = resolveLang(req.query.lang)
    const [navItems] = await db.execute(`
      SELECT
        id, name, url, target, parent_id, sort_order, is_active
      FROM navigation
      WHERE is_active = true AND lang = ?
      ORDER BY sort_order ASC, id ASC
    `, [lang])

    // Rows arrive in display order. Inactive/missing parent branches stay hidden.
    const byId = new Map(navItems.map((item) => [item.id, item]))
    const navigationTree = []
    for (const item of navItems) {
      if (item.parent_id === null) {
        navigationTree.push(item)
      } else {
        const parent = byId.get(item.parent_id)
        if (parent) (parent.children ??= []).push(item)
      }
    }

    res.json({
      success: true,
      data: navigationTree
    })
  } catch (error) {
    console.error('获取导航失败:', error)
    res.status(500).json({
      success: false,
      message: '获取导航失败'
    })
  }
})

// 获取所有导航项目（管理接口）
router.get('/admin', authenticateToken, requireEditor, async (req, res) => {
  try {
    const lang = resolveLang(req.query.lang)
    const [navItems] = await db.execute(`
      SELECT
        id, name, url, target, parent_id, sort_order, is_active, lang, is_synced,
        created_at, updated_at
      FROM navigation
      WHERE lang = ?
      ORDER BY sort_order ASC, id ASC
    `, [lang])

    if (lang === 'zh' && navItems.length) {
      try {
        const missing = await computeMissing({ table: 'navigation', by: 'source', ids: navItems.map((r) => r.id) })
        navItems.forEach((r) => {
          const miss = missing.get(String(r.id)) || []
          r.syncStatus = { missing: miss, synced: miss.length === 0 }
        })
      } catch (e) {
        console.error('计算导航同步状态失败', e)
      }
    }

    res.json({
      success: true,
      data: navItems
    })
  } catch (error) {
    console.error('获取导航列表失败:', error)
    res.status(500).json({
      success: false,
      message: '获取导航列表失败'
    })
  }
})

// 根据ID获取导航项目
router.get('/:id', authenticateToken, requireEditor, async (req, res) => {
  try {
    const { id } = req.params

    const [navItems] = await db.execute(`
      SELECT * FROM navigation WHERE id = ?
    `, [id])

    if (navItems.length === 0) {
      return res.status(404).json({
        success: false,
        message: '导航项目不存在'
      })
    }

    res.json({
      success: true,
      data: navItems[0]
    })
  } catch (error) {
    console.error('获取导航项目失败:', error)
    res.status(500).json({
      success: false,
      message: '获取导航项目失败'
    })
  }
})

// 创建新导航项目
router.post('/', 
  authenticateToken, 
  requireEditor, 
  logActivity('create', 'navigation'),
  async (req, res) => {
    try {
      let { name, url, target, parent_id, sort_order, is_active, lang } = req.body
      const resolvedLang = resolveLang(lang)

      // 验证必填字段
      if (!name || !url) {
        return res.status(400).json({
          success: false,
          message: '导航名称和链接地址不能为空'
        })
      }

      // 特殊处理首页链接
      if (name === '首页' && url === '/') {
        url = '/pages/home';
      }

      // 如果有父级ID，验证父级是否存在
      if (parent_id) {
        const [parentItems] = await db.execute(
          'SELECT id FROM navigation WHERE id = ? AND lang = ?',
          [parent_id, resolvedLang]
        )

        if (parentItems.length === 0) {
          return res.status(400).json({
            success: false,
            message: '父级导航项目不存在'
          })
        }
      }

      // 创建导航项目
      const [result] = await db.execute(`
        INSERT INTO navigation (
          name, url, target, parent_id, sort_order, is_active, lang
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `, [
        name,
        url,
        target || '_self',
        parent_id || null,
        sort_order || 0,
        is_active !== undefined ? is_active : true,
        resolvedLang
      ])

      res.status(201).json({
        success: true,
        message: '导航项目创建成功',
        data: {
          id: result.insertId,
          name,
          url,
          target: target || '_self',
          parent_id: parent_id || null,
          sort_order: sort_order || 0,
          is_active: is_active !== undefined ? is_active : true,
          lang: resolvedLang
        }
      })
    } catch (error) {
      console.error('创建导航项目失败:', error)
      res.status(500).json({
        success: false,
        message: '创建导航项目失败'
      })
    }
  }
)

// 更新导航项目
router.put('/:id', 
  authenticateToken, 
  requireEditor, 
  logActivity('update', 'navigation'),
  async (req, res) => {
    try {
      const { id } = req.params
      const updates = []
      const values = []

      // 检查导航项目是否存在
      const [existingItems] = await db.execute(
        'SELECT id, lang FROM navigation WHERE id = ?',
        [id]
      )

      if (existingItems.length === 0) {
        return res.status(404).json({
          success: false,
          message: '导航项目不存在'
        })
      }

      // 构建更新字段
      const allowedFields = ['name', 'url', 'target', 'parent_id', 'sort_order', 'is_active']
      allowedFields.forEach(field => {
        if (req.body[field] !== undefined) {
          // 特殊处理首页链接
          if (field === 'url' && req.body.name === '首页' && req.body[field] === '/') {
            updates.push(`${field} = ?`)
            values.push('/pages/home')
          } else {
            updates.push(`${field} = ?`)
            values.push(req.body[field])
          }
        }
      })

      if (updates.length === 0) {
        return res.status(400).json({
          success: false,
          message: '没有可更新的字段'
        })
      }

      // 执行更新
      values.push(id)
      const sql = `UPDATE navigation SET ${updates.join(', ')}, is_synced = 0, updated_at = NOW() WHERE id = ?`
      if (req.body.parent_id) {
        const moved = await withTransaction(async (connection) => {
          // Serialize concurrent moves in this language before checking the ancestor chain.
          const [rows] = await connection.execute(
            'SELECT id, parent_id FROM navigation WHERE lang = ? ORDER BY id FOR UPDATE',
            [existingItems[0].lang]
          )
          const parents = new Map(rows.map((row) => [row.id, row.parent_id]))
          const visited = new Set([Number(id)])
          let ancestor = Number(req.body.parent_id)
          if (!parents.has(Number(id)) || !parents.has(ancestor)) return false
          while (ancestor != null) {
            if (visited.has(ancestor)) return false
            visited.add(ancestor)
            ancestor = parents.get(ancestor)
          }
          await connection.execute(sql, values)
          return true
        })
        if (!moved) return res.status(400).json({ success: false, message: '父级导航无效或会形成循环' })
      } else {
        await db.execute(sql, values)
      }

      res.json({
        success: true,
        message: '导航项目更新成功'
      })
    } catch (error) {
      console.error('更新导航项目失败:', error)
      res.status(500).json({
        success: false,
        message: '更新导航项目失败'
      })
    }
  }
)

// 删除导航项目
router.delete('/:id', 
  authenticateToken, 
  requireEditor, 
  logActivity('delete', 'navigation'),
  async (req, res) => {
    try {
      const { id } = req.params

      // 检查导航项目是否存在
      const [existingItems] = await db.execute(
        'SELECT id FROM navigation WHERE id = ?',
        [id]
      )

      if (existingItems.length === 0) {
        return res.status(404).json({
          success: false,
          message: '导航项目不存在'
        })
      }

      // 检查是否有子项目
      const [childItems] = await db.execute(
        'SELECT id FROM navigation WHERE parent_id = ?',
        [id]
      )

      if (childItems.length > 0) {
        return res.status(400).json({
          success: false,
          message: '该导航项目下还有子项目，请先删除子项目'
        })
      }

      // 删除导航项目
      await db.execute('DELETE FROM navigation WHERE id = ?', [id])

      res.json({
        success: true,
        message: '导航项目删除成功'
      })
    } catch (error) {
      console.error('删除导航项目失败:', error)
      res.status(500).json({
        success: false,
        message: '删除导航项目失败'
      })
    }
  }
)

// 批量更新导航排序
router.put('/batch/sort', 
  authenticateToken, 
  requireEditor,
  logActivity('update', 'navigation'),
  async (req, res) => {
    try {
      const { items } = req.body

      if (!Array.isArray(items)) {
        return res.status(400).json({
          success: false,
          message: '请提供有效的导航排序数据'
        })
      }

      // 批量更新排序
      for (const item of items) {
        if (item.id && typeof item.sort_order === 'number') {
          await db.execute(
            'UPDATE navigation SET sort_order = ? WHERE id = ?',
            [item.sort_order, item.id]
          )
        }
      }

      res.json({
        success: true,
        message: '导航排序更新成功'
      })
    } catch (error) {
      console.error('更新导航排序失败:', error)
      res.status(500).json({
        success: false,
        message: '更新导航排序失败'
      })
    }
  }
)

module.exports = router