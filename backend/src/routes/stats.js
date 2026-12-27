const express = require('express')
const router = express.Router()
const db = require('../config/database')
const { authenticateToken, requireEditor } = require('../middleware/auth')
const { formatGB, getSystemSample } = require('../utils/systemSample')
const { createVisitMetrics } = require('../utils/visitMetrics')

// 获取仪表盘统计数据
router.get('/dashboard', authenticateToken, requireEditor, async (req, res) => {
  try {
    const [[totals], [visits], [recentActivities], [recentPages], sample] = await Promise.all([
      db.execute(`
        SELECT p.total_pages, p.published_pages, d.total_docs, d.published_docs,
          (SELECT COUNT(*) FROM users) AS total_users
        FROM (SELECT COUNT(*) AS total_pages,
          SUM(CASE WHEN published = true THEN 1 ELSE 0 END) AS published_pages FROM pages) p
        CROSS JOIN (SELECT COUNT(*) AS total_docs,
          SUM(CASE WHEN status = 'published' THEN 1 ELSE 0 END) AS published_docs
          FROM docs WHERE type = 'doc') d
      `),
      db.execute(`
        SELECT CASE WHEN resource_type = 'page' THEN 'page' ELSE 'doc' END AS kind,
          COUNT(*) AS total_visits,
          COUNT(CASE WHEN created_at >= CURDATE() AND created_at < CURDATE() + INTERVAL 1 DAY THEN 1 END) AS today_visits,
          COUNT(CASE WHEN created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY) THEN 1 END) AS week_visits,
          COUNT(CASE WHEN created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY) THEN 1 END) AS month_visits
        FROM activity_logs
        WHERE action = 'view' AND resource_type IN ('page', 'doc')
        GROUP BY kind
      `),
      db.execute(`
        SELECT al.id, al.action, al.resource_type, al.description, al.created_at, u.username
        FROM activity_logs al
        LEFT JOIN users u ON al.user_id = u.id
        ORDER BY al.created_at DESC LIMIT 10
      `),
      db.execute(`
        SELECT p.id, p.title, p.slug, p.published, p.created_at, u.username AS created_by_name
        FROM pages p
        LEFT JOIN users u ON p.created_by = u.id
        ORDER BY p.created_at DESC LIMIT 5
      `),
      getSystemSample()
    ])
    const page = visits.find(row => row.kind === 'page')
    const doc = visits.find(row => row.kind === 'doc')
    const { memory, storage, cpuPercent } = sample
    res.json({
      success: true,
      data: {
        ...totals[0],
        total_visits: page?.total_visits ?? 0,
        today_visits: page?.today_visits ?? 0,
        week_visits: page?.week_visits ?? 0,
        month_visits: page?.month_visits ?? 0,
        total_doc_visits: doc?.total_visits ?? 0,
        today_doc_visits: doc?.today_visits ?? 0,
        week_doc_visits: doc?.week_visits ?? 0,
        month_doc_visits: doc?.month_visits ?? 0,
        // 最近活动和页面
        recent_activities: recentActivities,
        recent_pages: recentPages,

        // 系统状态
        system_status: {
          service: '正常',
          database: '连接正常',
          cpu_percent: cpuPercent,
          memory: {
            total: formatGB(memory.total),
            used: formatGB(memory.used),
            percent: memory.percent
          },
          storage
        }
      }
    })
  } catch (error) {
    console.error('获取仪表盘统计失败:', error)
    res.status(500).json({
      success: false,
      message: '获取统计数据失败'
    })
  }
})

// 获取页面访问统计
router.get('/pages', authenticateToken, requireEditor, async (req, res) => {
  try {
    const [pageStats] = await db.execute(`
      SELECT
        p.id,
        p.title,
        p.slug,
        p.published,
        p.created_at,
        p.updated_at,
        u.username as created_by_name,
        COALESCE(v.view_count, 0) as view_count
      FROM pages p
      LEFT JOIN users u ON p.created_by = u.id
      LEFT JOIN (
        SELECT resource_id, COUNT(*) AS view_count
        FROM activity_logs
        WHERE resource_type = 'page' AND action = 'view'
        GROUP BY resource_id
      ) v ON v.resource_id = p.id
      ORDER BY view_count DESC, p.updated_at DESC
    `)

    res.json({
      success: true,
      data: pageStats
    })
  } catch (error) {
    console.error('获取页面统计失败:', error)
    res.status(500).json({
      success: false,
      message: '获取页面统计失败'
    })
  }
})

// 获取详细分析数据（用于统计分析页面）
router.get('/analytics', authenticateToken, requireEditor, async (req, res) => {
  try {
    const { range = '7days' } = req.query

    // 计算日期范围
    let dateCondition = ''
    switch(range) {
      case '24h':
        dateCondition = 'AND al.created_at >= DATE_SUB(NOW(), INTERVAL 1 DAY)'
        break
      case '7days':
        dateCondition = 'AND al.created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)'
        break
      case '30days':
        dateCondition = 'AND al.created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)'
        break
      case '90days':
        dateCondition = 'AND al.created_at >= DATE_SUB(NOW(), INTERVAL 90 DAY)'
        break
      default:
        dateCondition = 'AND al.created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)'
    }

    // 获取页面浏览趋势数据
    const [pageViewsTrend] = await db.execute(`
      SELECT
        DATE(al.created_at) as date,
        COUNT(*) as views
      FROM activity_logs al
      WHERE al.action = 'view' AND al.resource_type = 'page'
      ${dateCondition}
      GROUP BY DATE(al.created_at)
      ORDER BY date
    `)

    // 获取文档浏览趋势数据
    const [docViewsTrend] = await db.execute(`
      SELECT
        DATE(al.created_at) as date,
        COUNT(*) as views
      FROM activity_logs al
      WHERE al.action = 'view' AND al.resource_type = 'doc'
      ${dateCondition}
      GROUP BY DATE(al.created_at)
      ORDER BY date
    `)

    // 获取热门页面
    const [popularPages] = await db.execute(`
      SELECT
        p.title,
        COUNT(al.id) as view_count
      FROM activity_logs al
      JOIN pages p ON al.resource_id = p.id
      WHERE al.action = 'view' AND al.resource_type = 'page'
      ${dateCondition}
      GROUP BY p.id, p.title
      ORDER BY view_count DESC
      LIMIT 10
    `)

    // 获取热门文档
    const [popularDocs] = await db.execute(`
      SELECT
        d.id,
        d.title,
        d.slug,
        d.parent_id,
        COUNT(al.id) as view_count
      FROM activity_logs al
      JOIN docs d ON al.resource_id = d.id
      WHERE al.action = 'view' AND al.resource_type = 'doc'
      ${dateCondition}
      GROUP BY d.id, d.title, d.slug, d.parent_id
      ORDER BY view_count DESC
      LIMIT 10
    `)

    // 获取用户活动分布
    const [userActivity] = await db.execute(`
      SELECT
        al.action,
        COUNT(*) as count
      FROM activity_logs al
      WHERE al.action IN ('login', 'view', 'create', 'update', 'delete')
      ${dateCondition}
      GROUP BY al.action
    `)

    // 获取设备类型统计（优化的检测算法）
    const [deviceStats] = await db.execute(`
      SELECT
        CASE
          WHEN al.user_agent LIKE '%Mobile%' AND al.user_agent NOT LIKE '%iPad%' THEN '移动端'
          WHEN al.user_agent LIKE '%iPad%' OR (al.user_agent LIKE '%Android%' AND al.user_agent LIKE '%Mobile%' = false) THEN '平板'
          WHEN al.user_agent LIKE '%Tablet%' THEN '平板'
          ELSE '桌面端'
        END as device_type,
        COUNT(*) as count
      FROM activity_logs al
      WHERE al.user_agent IS NOT NULL
      ${dateCondition}
      GROUP BY device_type
    `)

    // 获取浏览器统计
    const [browserStats] = await db.execute(`
      SELECT
        CASE
          WHEN al.user_agent LIKE '%Chrome%' THEN 'Chrome'
          WHEN al.user_agent LIKE '%Firefox%' THEN 'Firefox'
          WHEN al.user_agent LIKE '%Safari%' THEN 'Safari'
          WHEN al.user_agent LIKE '%Edge%' THEN 'Edge'
          ELSE '其他'
        END as browser,
        COUNT(*) as count
      FROM activity_logs al
      WHERE al.user_agent IS NOT NULL
      ${dateCondition}
      GROUP BY browser
    `)

    // 使用驱动的行流，避免在应用进程中缓存整个时间窗口的访问明细。
    const aggregators = { page: createVisitMetrics(), doc: createVisitMetrics() }
    const visits = db.pool.query(`
      SELECT al.resource_type, al.resource_id, al.user_id, al.ip_address, al.user_agent, al.created_at
      FROM activity_logs al
      WHERE al.action = 'view' AND al.resource_type IN ('page', 'doc')
      ${dateCondition}
      ORDER BY al.created_at ASC, al.id ASC
    `).stream()
    for await (const visit of visits) aggregators[visit.resource_type].add(visit)
    const pageMetrics = aggregators.page.finish()
    const docMetrics = aggregators.doc.finish()
    const pageAgg = pageMetrics.resources
    const docAgg = docMetrics.resources

    const [pages] = await db.execute(`
      SELECT id, title, updated_at
      FROM pages
    `)

    const pageDetails = pages
      .map(p => {
        const agg = pageAgg.get(p.id) || {
          views: 0,
          durationSum: 0,
          uniqueVisitors: new Set(),
          bounceHits: 0
        }
        const count = agg.views || 0
        const avgDuration = count > 0 ? agg.durationSum / count : 0
        const bounceRatioPage = count > 0 ? agg.bounceHits / count : 0
        return {
          title: p.title,
          views: count,
          unique_visitors: agg.uniqueVisitors.size,
          avg_time: avgDuration,
          bounce_rate: Math.round(bounceRatioPage * 100),
          updated_at: p.updated_at
        }
      })
      .sort((a, b) => {
        if (b.views !== a.views) return b.views - a.views
        return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
      })
      .slice(0, 20)

    // 取全量文档（含文件夹），用于拼接标题层级；后续指标仅针对 type = 'doc'
    const [allDocs] = await db.execute(`
      SELECT id, title, slug, parent_id, type, updated_at
      FROM docs
    `)

    // 构建文档标题路径（父级到子级）
    const docMap = new Map()
    allDocs.forEach((d) => docMap.set(d.id, d))
    const docPathCache = new Map()
    const buildDocTitlePath = (id) => {
      if (docPathCache.has(id)) return docPathCache.get(id)
      const node = docMap.get(id)
      if (!node) return ''
      const parentPath = node.parent_id ? buildDocTitlePath(node.parent_id) : ''
      const path = parentPath ? `${parentPath} / ${node.title}` : node.title
      docPathCache.set(id, path)
      return path
    }

    const popularDocsWithPath = popularDocs.map((d) => ({
      ...d,
      title_path: buildDocTitlePath(d.id)
    }))

    const docs = allDocs.filter((d) => d.type === 'doc')

    const docDetails = docs
      .map(d => {
        const agg = docAgg.get(d.id) || {
          views: 0,
          durationSum: 0,
          uniqueVisitors: new Set(),
          bounceHits: 0
        }
        const count = agg.views || 0
        const avgDuration = count > 0 ? agg.durationSum / count : 0
        const bounceRatioPage = count > 0 ? agg.bounceHits / count : 0
        return {
          title: d.title,
          slug: d.slug,
          title_path: buildDocTitlePath(d.id),
          views: count,
          unique_visitors: agg.uniqueVisitors.size,
          avg_time: avgDuration,
          bounce_rate: Math.round(bounceRatioPage * 100),
          updated_at: d.updated_at
        }
      })
      .sort((a, b) => {
        if (b.views !== a.views) return b.views - a.views
        return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
      })
      .slice(0, 20)

    // 格式化平均停留时间
    const formatAverageTime = (seconds) => {
      if (!seconds || seconds <= 0) return '0:00';
      const minutes = Math.floor(seconds / 60);
      const remainingSeconds = Math.floor(seconds % 60);
      return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
    };

    res.json({
      success: true,
      data: {
        pageViewsTrend,
        docViewsTrend,
        popularPages,
        popularDocs: popularDocsWithPath,
        userActivity,
        deviceStats,
        browserStats,
        metrics: {
          totalVisits: pageMetrics.sessions,
          uniqueVisitors: pageMetrics.visitors,
          pageViews: pageMetrics.views,
          avgTimeOnPage: formatAverageTime(pageMetrics.avgDuration),
          bounceRate: Math.round(pageMetrics.bounceRatio * 100)
        },
        pageDetails,
        docDetails,
        docMetrics: {
          totalVisits: docMetrics.sessions,
          uniqueVisitors: docMetrics.visitors,
          pageViews: docMetrics.views,
          avgTimeOnPage: formatAverageTime(docMetrics.avgDuration),
          bounceRate: Math.round(docMetrics.bounceRatio * 100)
        }
      }
    })
  } catch (error) {
    console.error('获取分析数据失败:', error)
    res.status(500).json({
      success: false,
      message: '获取分析数据失败'
    })
  }
})

// 获取用户活动统计
router.get('/users', authenticateToken, requireEditor, async (req, res) => {
  try {
    // 获取用户活动统计
    const [userActivity] = await db.execute(`
      SELECT 
        u.id,
        u.username,
        u.email,
        u.role,
        u.created_at,
        u.last_login,
        (SELECT COUNT(*) FROM pages WHERE created_by = u.id) as pages_created,
        (SELECT COUNT(*) FROM activity_logs WHERE user_id = u.id) as total_activities,
        (SELECT COUNT(*) FROM activity_logs WHERE user_id = u.id AND created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)) as recent_activities
      FROM users u
      ORDER BY recent_activities DESC, u.last_login DESC
    `)

    res.json({
      success: true,
      data: userActivity
    })
  } catch (error) {
    console.error('获取用户统计失败:', error)
    res.status(500).json({
      success: false,
      message: '获取用户统计失败'
    })
  }
})

// 获取系统性能统计
router.get('/system', authenticateToken, requireEditor, async (req, res) => {
  try {
    // 获取数据库大小信息
    const [dbSize] = await db.execute(`
      SELECT
        table_name,
        ROUND(((data_length + index_length) / 1024 / 1024), 2) as size_mb
      FROM information_schema.tables
      WHERE table_schema = DATABASE()
      ORDER BY (data_length + index_length) DESC
    `)

    // 获取表行数统计
    const [tableCounts] = await db.execute(`
      SELECT
        table_name,
        table_rows
      FROM information_schema.tables
      WHERE table_schema = DATABASE()
      ORDER BY table_rows DESC
    `)

    // mysql2 returns DECIMAL as text by default. Sum hundredths of a MB
    // while retaining the existing wire type used by each driver setup.
    const hundredths = dbSize.reduce((sum, table) => sum + Math.round(Number(table.size_mb) * 100), 0)
    const totalMB = hundredths / 100
    const totalSize = dbSize.some(table => typeof table.size_mb === 'string') ? totalMB.toFixed(2) : totalMB

    const { cpuPercent, storage, memory } = await getSystemSample()

    res.json({
      success: true,
      data: {
        database: {
          total_size_mb: totalSize,
          tables: dbSize
        },
        table_counts: tableCounts,
        server_info: {
          node_version: process.version,
          uptime: process.uptime(),
          memory_usage: process.memoryUsage(),
          environment: process.env.NODE_ENV || 'development'
        },
        system_status: {
          service: '正常',
          database: '连接正常',
          storage_total: storage.total,
          storage_used: storage.used,
          storage_available: storage.available,
          storage_percent: storage.percent,
          cpu_percent: cpuPercent,
          memory_total: memory.total,
          memory_used: memory.used,
          memory_percent: memory.percent
        }
      }
    })
  } catch (error) {
    console.error('获取系统统计失败:', error)
    res.status(500).json({
      success: false,
      message: '获取系统统计失败'
    })
  }
})

// 获取活动日志
router.get('/logs', authenticateToken, requireEditor, async (req, res) => {
  try {
    const { 
      page = 1, 
      limit = 20, 
      action, 
      resource_type, 
      user_id,
      start_date,
      end_date 
    } = req.query

    const offset = (page - 1) * limit
    let whereClause = 'WHERE 1=1'
    const params = []

    // 筛选条件
    if (action) {
      whereClause += ' AND al.action = ?'
      params.push(action)
    }

    if (resource_type) {
      whereClause += ' AND al.resource_type = ?'
      params.push(resource_type)
    }

    if (user_id) {
      whereClause += ' AND al.user_id = ?'
      params.push(user_id)
    }

    if (start_date) {
      whereClause += ' AND al.created_at >= ?'
      params.push(start_date)
    }

    if (end_date) {
      whereClause += ' AND al.created_at <= ?'
      params.push(end_date)
    }

    // 获取总数
    const [countResult] = await db.execute(`
      SELECT COUNT(*) as total 
      FROM activity_logs al
      ${whereClause}
    `, params)

    // 获取日志列表
    const [logs] = await db.execute(`
      SELECT 
        al.id,
        al.action,
        al.resource_type,
        al.resource_id,
        al.description,
        al.ip_address,
        al.created_at,
        u.username
      FROM activity_logs al
      LEFT JOIN users u ON al.user_id = u.id
      ${whereClause}
      ORDER BY al.created_at DESC
      LIMIT ${parseInt(limit, 10) || 20} OFFSET ${Number(offset) || 0}
    `, params)

    const total = countResult[0].total

    res.json({
      success: true,
      data: logs,
      meta: {
        current_page: parseInt(page),
        per_page: parseInt(limit),
        total,
        total_pages: Math.ceil(total / limit),
        has_next: page < Math.ceil(total / limit),
        has_prev: page > 1
      }
    })
  } catch (error) {
    console.error('获取活动日志失败:', error)
    res.status(500).json({
      success: false,
      message: '获取活动日志失败'
    })
  }
})

module.exports = router
