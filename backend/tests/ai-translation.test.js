const test = require('node:test')
const assert = require('node:assert/strict')
const provider = require('../src/utils/aiProvider')
const db = require('../src/config/database')

function mockTranslation(t, respond, maxTokens = 4096) {
  t.mock.method(provider, 'getReadyProfile', async () => ({ max_tokens: maxTokens }))
  t.mock.method(db, 'execute', async sql => [sql.includes('ai_glossary')
    ? [{ from_term: '产品', to_term: 'Product' }]
    : [{ prompt_template: '{{data}}' }]])
  t.mock.method(provider, 'callChatCompletion', async (_, prompt) => {
    const data = JSON.parse(prompt)
    return { choices: [respond(data)] }
  })
  delete require.cache[require.resolve('../src/utils/aiTranslate')]
  return require('../src/utils/aiTranslate')
}

function translateStrings(data, fn) {
  const result = Object.fromEntries(Object.entries(data).map(([key, value]) => [key, fn(value)]))
  return { message: { content: JSON.stringify(result) } }
}

test('missing and empty document translations reject the entire result', async t => {
  for (const content of ['{}', '{"t0_title":"Guide","t1_content":""}']) {
    const { translateItem } = mockTranslation(t, () => ({ message: { content } }))
    await assert.rejects(translateItem({ type: 'doc', source: { title: '指南', content: '正文' }, targetLang: 'en' }), /缺少字段/)
    t.mock.restoreAll()
  }
})

test('terms only affect visible prose, including markdown documents beginning with a heading', async t => {
  const { translateItem } = mockTranslation(t, data => translateStrings(data, value => value))
  const source = { title: '产品', content: '# 产品\n[产品](/产品) \x60产品\x60\n~~~js\n产品\n~~~\n<p data-x="产品">产品</p>' }
  const doc = await translateItem({ source, type: 'doc', targetLang: 'en' })
  assert.equal(doc.content, '# Product\n[Product](/产品) \x60产品\x60\n~~~js\n产品\n~~~\n<p data-x="产品">Product</p>')
  const settings = await translateItem({ source: { quick_links: [{ url: '/产品', label: '产品' }] }, type: 'settings', targetLang: 'en' })
  assert.deepEqual(settings.data.quick_links, [{ url: '/产品', label: 'Product' }])
})

test('large nested components split across calls and retain non-text properties', async t => {
  let requests = 0
  const { translatePageContent } = mockTranslation(t, data => {
    requests++
    return translateStrings(data, value => value.replaceAll('标题', 'Title'))
  }, 128)
  const cards = Array.from({ length: 24 }, (_, i) => ({ title: '标题 ' + i, image: '/产品/' + i, sort_order: i }))
  const page = { components: [{ id: 'card-list', type: 'cards', props: { cards } }] }
  const translated = await translatePageContent(page, 'en')
  assert.ok(requests > 1)
  assert.deepEqual(translated.components[0], { ...page.components[0], props: { cards: cards.map((card, i) => ({ ...card, title: 'Title ' + i })) } })
})

test('PDF paths and source slugs stay literal', async t => {
  const { translateItem } = mockTranslation(t, data => {
    assert.deepEqual(Object.values(data), ['指南'])
    return translateStrings(data, () => 'Guide')
  })
  const doc = await translateItem({ type: 'doc', targetLang: 'en', source: { title: '指南', slug: '产品', content: '/产品.pdf', content_format: 'pdf' } })
  assert.equal(doc.slug, '产品')
  assert.equal(doc.content, '/产品.pdf')
})

