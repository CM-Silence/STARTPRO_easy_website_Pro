const { before, after, test } = require('node:test')
const assert = require('node:assert/strict')
const express = require('express')
const { once } = require('node:events')

process.env.JWT_SECRET = 'content-route-tests-only-using-an-isolated-key'
const db = require('../src/config/database')
const { generateToken } = require('../src/middleware/auth')
const app = express()
app.use(express.json())
for (const route of ['pages', 'tags', 'news', 'docs', 'navigation', 'settings', 'ai']) {
  app.use('/' + route, require('../src/routes/' + route))
}

let server
let origin
before(async () => {
  server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  origin = 'http://127.0.0.1:' + server.address().port
})
after(() => new Promise((resolve) => server.close(resolve)))

function editorRequest(method, body) {
  return {
    method,
    headers: { Authorization: 'Bearer ' + generateToken(17), 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body)
  }
}

function mockQueries(t, query, role = 'editor') {
  t.mock.method(db, 'execute', async (sql, params) => {
    if (/FROM users WHERE id/i.test(sql)) return [[{ id: 17, username: 'tester', role }]]
    if (/INSERT INTO activity_logs/.test(sql)) return [{}]
    return query(sql, params)
  })
}

function mockTransaction(t, query) {
  const events = []
  t.mock.method(db, 'getConnection', async () => ({
    beginTransaction: async () => { events.push('begin') },
    commit: async () => { events.push('commit') },
    rollback: async () => { events.push('rollback') },
    release: () => { events.push('release') },
    execute: query
  }))
  return events
}

test('settings counts all translations in one query and preserves target language order', async (t) => {
  let targets = ['fr', 'en', 'de']
  let countQueries = 0
  mockQueries(t, (sql, params) => {
    if (sql.includes('FROM settings WHERE lang IN')) {
      return [[{ setting_key: 'site_name', setting_value: 'Title', setting_type: 'text', lang: 'zh' }]]
    }
    if (sql.includes('SELECT suffix AS code')) return [targets.map(code => ({ code }))]
    assert.match(sql, /COUNT\(DISTINCT setting_key\)/)
    assert.match(sql, /GROUP BY lang/)
    assert.deepEqual(params.slice(0, targets.length), targets)
    countQueries++
    return [[{ lang: 'de', translated: 1 }, { lang: 'EN', translated: String(params.length - targets.length) }]]
  })
  async function getSettings(path) {
    const response = await fetch(origin + '/settings' + path)
    assert.equal(response.status, 200)
    return response.json()
  }
  const settings = await getSettings('')
  assert.equal(settings.data.site_name, 'Title')
  assert.equal(settings.syncStatus, undefined)
  assert.equal(countQueries, 0)
  const result = await getSettings('?withSync=1')
  assert.deepEqual(result.data, settings.data)
  assert.deepEqual(result.syncStatus, { missing: ['fr', 'de'], synced: false })
  assert.equal(countQueries, 1)
  targets = []
  assert.deepEqual((await getSettings('?withSync=1')).syncStatus, { missing: [], synced: true })
  assert.equal(countQueries, 1)
})

test('public list batches tags once, preserving template and prefixed tag fields', async (t) => {
  let queryCount = 0
  mockQueries(t, (sql, params) => {
    queryCount++
    if (sql.includes('COUNT(*)')) {
      assert.match(sql, /pages\.published = 1/)
      return [[{ total: 100 }]]
    }
    if (sql.includes('LEFT JOIN users')) {
      assert.match(sql, /pages\.published = 1/)
      return [Array.from({ length: 100 }, (_, i) => ({ id: i + 1, template_data: '{"components":[]}' }))]
    }
    assert.match(sql, /pt\.page_id IN/)
    assert.equal(params.length, 100)
    return [[{ page_id: 5, id: 9, name: 'Tag' }]]
  })
  const response = await fetch(origin + '/pages?lang=en&limit=100')
  const result = await response.json()
  assert.equal(response.status, 200)
  assert.equal(result.meta.total, 100)
  assert.deepEqual(result.data[0].tags, [])
  assert.deepEqual(result.data[4].tags, [{ id: 'tag_9', name: 'Tag' }])
  assert.deepEqual(result.data[4].template_data, { components: [] })
  assert.equal(queryCount, 3)
})

test('HEAD on a home slug only checks published existence', async (t) => {
  const calls = []
  mockQueries(t, (sql, params) => {
    calls.push(sql)
    assert.match(sql, /SELECT 1 FROM pages.*published = 1/)
    return [params[1] === 'en' ? [{}] : []]
  })
  for (const [lang, status] of [['en', 200], ['zh', 404]]) {
    const res = await fetch(origin + '/pages/slug/home?lang=' + lang, { method: 'HEAD' })
    assert.equal(res.status, status)
    assert.equal(res.headers.get('x-page-published'), status === 200 ? '1' : null)
    assert.equal(await res.text(), '')
  }
  assert.equal(calls.length, 2)
})

for (const role of ['anonymous', 'viewer', 'editor', 'admin']) {
  test('legacy content read routes apply the SQL visibility filter for ' + role, async (t) => {
    const canPreview = role === 'editor' || role === 'admin'
    mockQueries(t, (sql) => {
      if (!canPreview) assert.match(sql, /(?:published = 1|status = 'published')/)
      else assert.doesNotMatch(sql, /(?:published = 1|status = 'published')/)
      if (sql.includes('COUNT(*)')) return [[{ total: 0 }]]
      return [[]]
    }, role)
    const options = role === 'anonymous' ? {} : editorRequest('GET')
    for (const [path, status] of [
      ['/pages?lang=en', 200], ['/pages/27', 404], ['/pages/slug/example', 404],
      ['/pages/27/components', 404], ['/news/id/27', 404], ['/docs/tree?lang=en', 200],
      ['/tags/page/27', 200]
    ]) {
      const response = await fetch(origin + path, options)
      assert.equal(response.status, status, path)
      assert.match(response.headers.get('vary'), /Authorization/i)
      if (role !== 'anonymous') assert.match(response.headers.get('cache-control'), /no-store/)
      await response.text()
    }
  })
}

test('deployed tag editor changes only tags even when its list snapshot is stale', async (t) => {
  mockQueries(t, () => [[{ id: 29, lang: 'en' }]])
  const writes = []
  const events = mockTransaction(t, async (sql, params) => {
    writes.push([sql, params])
    return [{}]
  })
  const res = await fetch(origin + '/pages/29', editorRequest('PUT', {
    title: 'Older title', slug: 'old-slug', content: '', excerpt: '', featured_image: '',
    meta_title: '', meta_description: '', published: 0,
    show_updated_date: false, sort_order: 0, tags: ['tag_9', '9', 11]
  }))
  assert.equal(res.status, 200)
  assert.match(writes[0][0], /^UPDATE pages SET updated_at = NOW\(\) WHERE id = \?$/)
  assert.deepEqual(writes[1][1], [29])
  assert.deepEqual(writes[2][1], [29, 9, 29, 11])
  assert.deepEqual(events, ['begin', 'commit', 'release'])
})

test('ordinary page updates can clear content and change tags together', async (t) => {
  mockQueries(t, () => [[{ id: 29, lang: 'en' }]])
  const writes = []
  mockTransaction(t, async (sql, values) => { writes.push([sql, values]); return [{}] })
  const res = await fetch(origin + '/pages/29', editorRequest('PUT', {
    title: 'New title', content: '', show_updated_date: false, tags: []
  }))
  assert.equal(res.status, 200)
  assert.match(writes[0][0], /title = \?, content = \?/)
  assert.deepEqual(writes[0][1], ['New title', '', 29])
})

test('tag replacement rolls back when a new association cannot be inserted', async (t) => {
  mockQueries(t, (sql) => assert.fail(sql))
  t.mock.method(console, 'error', () => {})
  const events = mockTransaction(t, async (sql) => {
    if (sql.startsWith('SELECT')) {
      assert.match(sql, /FOR UPDATE/)
      return [[{ id: 29 }]]
    }
    if (sql.startsWith('DELETE')) return [{}]
    assert.match(sql, /INSERT INTO page_tags .*VALUES \(\?, \?\)/)
    throw new Error('fixture: missing tag')
  })
  const res = await fetch(origin + '/tags/page/29', editorRequest('POST', { tagIds: ['tag_8'] }))
  assert.equal(res.status, 500)
  assert.deepEqual(events, ['begin', 'rollback', 'release'])
})

test('empty tags are a valid complete replacement', async (t) => {
  mockQueries(t, () => [[{ id: 29, lang: 'en' }]])
  const writes = []
  const events = mockTransaction(t, async (sql) => { writes.push(sql); return [{}] })
  const res = await fetch(origin + '/pages/29', editorRequest('PUT', { tags: [] }))
  assert.equal(res.status, 200)
  assert.equal(writes.length, 2)
  assert.match(writes[1], /DELETE FROM page_tags/)
  assert.deepEqual(events, ['begin', 'commit', 'release'])
})

test('navigation preserves SQL order and hides branches without an active parent', async (t) => {
  mockQueries(t, () => [[
    { id: 3, parent_id: 2 }, { id: 9, parent_id: 4 }, { id: 1, parent_id: null },
    { id: 2, parent_id: 1 }, { id: 7, parent_id: 1 }
  ]])
  const res = await fetch(origin + '/navigation')
  assert.deepEqual((await res.json()).data, [{
    id: 1, parent_id: null, children: [
      { id: 2, parent_id: 1, children: [{ id: 3, parent_id: 2 }] }, { id: 7, parent_id: 1 }
    ]
  }])
})

test('news pagination counts visible rows after skipping and searches all rows', async (t) => {
  mockQueries(t, (sql) => sql.includes('COUNT(*)') ? [[{ total: 13 }]] : [[]])
  for (const [query, total, pages] of [['skip=4', 9, 1], ['skip=99', 0, 1], ['skip=4&search=item', 13, 2]]) {
    const response = await fetch(origin + '/news/index?limit=10&' + query)
    const { meta } = await response.json()
    assert.equal(meta.total, total)
    assert.equal(meta.total_pages, pages)
    assert.equal(meta.has_next, pages > 1)
  }
})

test('translation routes reject source and inactive languages before reading content', async t => {
  mockQueries(t, sql => {
    assert.match(sql, /SELECT suffix AS code FROM languages/)
    return [[{ code: 'en' }]]
  })
  for (const path of ['/ai/sync', '/ai/sync-settings']) {
    for (const lang of ['zh', 'de']) {
      const response = await fetch(origin + path, editorRequest('POST', { type: 'doc', ids: [1], targetLangs: ['en', lang] }))
      assert.equal(response.status, 400)
    }
  }
})
