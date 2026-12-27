const assert = require('node:assert/strict')
const test = require('node:test')
const db = require('../src/config/database')
const { getSystemSample, formatGB } = require('../src/utils/systemSample')
const stats = require('../src/routes/stats')

async function readStats(path, query = {}) {
  const route = stats.stack.find(layer => layer.route?.path === path).route
  let response
  await route.stack.at(-1).handle({ query }, {
    json(value) { response = value },
    status(code) { throw new Error('HTTP ' + code) }
  })
  return response.data
}

test('system and dashboard requests share a non-blocking process sample', async () => {
  const pending = getSystemSample()
  assert.equal(getSystemSample(), pending)
  let timerRan = false
  const timer = setTimeout(() => { timerRan = true }, 0)
  const first = await pending
  clearTimeout(timer)
  assert.equal(timerRan, true)
  assert.equal(await getSystemSample(), first)
  assert.ok(first.cpuPercent >= 0 && first.cpuPercent <= 100)
  assert.ok(first.memory.total > 0)
})

test('dashboard keeps typed totals and zero visit counts for missing resource groups', async t => {
  const counts = { total_pages: 3, published_pages: '2', total_docs: 0, published_docs: null, total_users: 2 }
  const activities = [{ id: 3, action: 'view' }]
  const recentPages = [{ id: 7, title: '示例' }]
  let visits = []
  let queryCount = 0
  t.mock.method(db, 'execute', async sql => {
    queryCount++
    if (sql.includes('GROUP BY kind')) {
      assert.match(sql, /created_at >= CURDATE\(\) AND created_at < CURDATE\(\) \+ INTERVAL 1 DAY/)
      assert.match(sql, /DATE_SUB\(NOW\(\), INTERVAL 7 DAY\)/)
      assert.match(sql, /DATE_SUB\(NOW\(\), INTERVAL 30 DAY\)/)
      return [visits]
    }
    if (sql.includes('CROSS JOIN')) return [[counts]]
    if (sql.includes('LIMIT 10')) return [activities]
    if (sql.includes('LIMIT 5')) return [recentPages]
    assert.fail('unexpected query: ' + sql)
  })
  const empty = await readStats('/dashboard')
  assert.equal(queryCount, 4)
  assert.deepEqual(empty.recent_activities, activities)
  assert.deepEqual(empty.recent_pages, recentPages)
  assert.equal(empty.published_pages, '2')
  assert.equal(empty.published_docs, null)
  for (const period of ['total', 'today', 'week', 'month']) {
    assert.equal(empty[period + '_visits'], 0)
    assert.equal(empty[period + '_doc_visits'], 0)
  }
  visits = [{ kind: 'doc', total_visits: 5, today_visits: 1, week_visits: 3, month_visits: 4 }]
  const partial = await readStats('/dashboard')
  assert.deepEqual([partial.total_doc_visits, partial.today_doc_visits, partial.week_doc_visits, partial.month_doc_visits],
    [5, 1, 3, 4])
  assert.equal(partial.total_visits, 0)
  assert.match(partial.system_status.memory.total, /^\d+\.\d{2} GB$/)
})

test('system reports raw memory bytes and preserves the storage string fields', async t => {
  t.mock.method(db, 'execute', async () => [[]])
  const sample = await getSystemSample()
  const data = await readStats('/system')
  assert.deepEqual(data.database, { total_size_mb: 0, tables: [] })
  assert.deepEqual(data.table_counts, [])
  assert.equal(data.system_status.memory_total, sample.memory.total)
  assert.equal(data.system_status.storage_total, sample.storage.total)
  assert.equal(data.system_status.cpu_percent, sample.cpuPercent)
  assert.equal(formatGB(1024 ** 3), '1.00 GB')
  assert.equal(typeof data.server_info.memory_usage.rss, 'number')
})

test('page statistics include unvisited pages and retain the legacy all-time period', async t => {
  const rows = [{ id: 1, view_count: 3 }, { id: 4, view_count: 0 }]
  t.mock.method(db, 'execute', async sql => {
    assert.match(sql, /LEFT JOIN \(\s*SELECT resource_id, COUNT\(\*\) AS view_count/)
    assert.match(sql, /GROUP BY resource_id/)
    assert.match(sql, /COALESCE\(v\.view_count, 0\)/)
    assert.match(sql, /ORDER BY view_count DESC, p\.updated_at DESC/)
    assert.doesNotMatch(sql, /DATE_SUB/)
    return [rows]
  })
  assert.deepEqual(await readStats('/pages', { period: '7' }), rows)
})

test('system totals add decimal table sizes and retain their wire type', async t => {
  const sizes = [{ table_name: 'pages', size_mb: '1.02' }, { table_name: 'docs', size_mb: '0.09' }]
  t.mock.method(db, 'execute', async sql => sql.includes('size_mb') ? [sizes] : [[]])
  const decimal = await readStats('/system')
  assert.deepEqual(decimal.database.tables, sizes)
  assert.equal(decimal.database.total_size_mb, '1.11')
  for (const row of sizes) row.size_mb = Number(row.size_mb)
  const numeric = await readStats('/system')
  assert.equal(numeric.database.total_size_mb, 1.11)
})
