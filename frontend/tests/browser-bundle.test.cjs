const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { parse } = require('acorn')

// tsconfig 只负责类型检查。直接检查 Next 实际发送给访客的代码，包含第三方依赖。
test('公开页面首屏脚本可用 ES2018 语法解析', () => {
  const build = path.resolve(__dirname, '../.next')
  const manifest = JSON.parse(fs.readFileSync(path.join(build, 'build-manifest.json'), 'utf8'))
  const files = new Set([...manifest.lowPriorityFiles, ...manifest.polyfillFiles, '../public/sw.js'])
  for (const route of ['/_app', '/_error', '/', '/pages/[slug]', '/docs/[[...slug]]']) {
    assert.ok(manifest.pages[route]?.length, route)
    for (const file of manifest.pages[route]) if (file.endsWith('.js')) files.add(file)
  }
  const errors = []
  for (const file of files) {
    const source = fs.readFileSync(path.join(build, file), 'utf8')
    try {
      parse(source, { ecmaVersion: 2018 })
    } catch (error) {
      errors.push(`${file} ${error.message} ${source.slice(error.pos - 20, error.pos + 30)}`)
    }
  }
  assert.deepEqual(errors, [])
})

// 直接调用构建后的服务端入口，测试不访问数据库或公网。
test('文档首屏已转换 Markdown 并过滤不安全内容，旧浏览器无需加载解析器', async t => {
  const { getServerSideProps } = await require('../.next/server/pages/docs/[[...slug]].js')
  const docs = {
    markdown: { content_format: 'markdown', content: '## Guide\n\n**Read**\n\n<script>ignored()</script>' },
    html: { content_format: 'html', content: '<h2 onclick="ignored()">Guide</h2><style>body{display:none}</style>' },
    pdf: { content_format: 'pdf', content: '/uploads/files/manual.pdf' },
    invalid: { content_format: 'pdf', content: 'javascript:ignored()' }
  }
  t.mock.method(globalThis, 'fetch', async url => {
    const name = new URL(url).pathname.split('/').pop()
    return Response.json({ success: true, data: docs[name] || [] })
  })
  const render = async name => {
    const result = await getServerSideProps({ req: { headers: {}, socket: {} }, params: { slug: [name] } })
    return result.props.doc
  }
  const md = await render('markdown')
  assert.equal(md.content_format, 'html')
  assert.match(md.content, /<h2>Guide<\/h2>/)
  assert.match(md.content, /<strong>Read<\/strong>/)
  assert.doesNotMatch(md.content, /script|ignored/)
  assert.equal((await render('html')).content, '<h2>Guide</h2>')
  assert.equal((await render('pdf')).content, docs.pdf.content)
  assert.equal((await render('invalid')).content, '')
})

test('直接访问网页时输出本语言导航和新闻，辅助接口中断不影响正文', async t => {
  const { getServerSideProps } = await require('../.next/server/pages/pages/[slug].js')
  const components = [
    { type: 'news-list', props: { viewMode: 'custom', articles: [{ newsId: 3 }, { newsId: 2 }, { newsId: 1 }] } },
    { type: 'news-index', props: { skipFirst: 1, pageSize: 5 } },
    { type: 'news-list', props: {} },
    { type: 'news-list', props: {} }
  ]
  const requests = []
  t.mock.method(globalThis, 'fetch', async url => {
    const { pathname, searchParams } = new URL(url)
    requests.push(pathname)
    const ok = data => Response.json({ success: true, data })
    if (pathname === '/api/languages') return ok([{ code: 'en', is_enabled: 1 }, { code: 'fr', is_enabled: 0 }])
    if (searchParams.get('lang') !== 'en') throw new Error('unexpected locale')
    if (pathname === '/api/pages/slug/home') return ok({ published: 1, title: 'Home', template_data: { components } })
    if (pathname === '/api/navigation') return ok([{ name: 'Home', url: '/pages/home' }])
    if (pathname === '/api/news/batch') return ok([{ id: 1 }, { id: 3 }])
    if (pathname === '/api/news/latest') return ok([{ id: 3 }])
    if (pathname === '/api/news/index') throw new Error('temporarily offline')
    return ok({})
  })
  const render = headers => getServerSideProps({ req: { headers: { 'x-locale': 'en', ...headers }, socket: {} }, params: { slug: 'home' } })
  const { props } = await render()
  assert.equal(props.initialPage.title, 'Home')
  assert.deepEqual(props.initialLanguages.map(lang => lang.code), ['en'])
  assert.equal(props.initialNavigation[0].name, 'Home')
  assert.deepEqual(props.initialNews[0].map(item => item.id), [3, 1])
  assert.deepEqual(props.initialNews[1], [])
  assert.equal(props.initialNews[2][0].id, 3)
  assert.equal(requests.filter(path => path === '/api/news/latest').length, 1)
  requests.length = 0
  await render({ 'x-nextjs-data': '1' })
  assert.deepEqual(requests.sort(), ['/api/pages/slug/home', '/api/settings'])
})
