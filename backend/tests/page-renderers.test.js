const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')
const { generateHtmlFromComponents } = require('../src/utils/pageContent')
const { renderComponents } = require('../src/utils/sharedPageRenderers')

test('component percentages are centered, bounded and compatible with legacy widths', () => {
  const render = props => generateHtmlFromComponents([{ type: 'text-block', props }])
  for (const [value, expected] of [[undefined, 90], [30, 30], [67, 67], [100, 100], [10, 30], [150, 100], ['invalid', 90]]) {
    const html = render({ widthOption: 'full', componentWidthPercent: value })
    assert.ok(html.startsWith(`<div style="width:${expected}%;margin-inline:auto">`))
  }
  assert.equal(render({}), render({ widthOption: 'full' }))
  assert.equal(render({ widthOption: 'standard', componentWidthPercent: 30 }), render({ widthOption: 'standard' }))
  assert.doesNotMatch(render({ widthOption: 'standard' }), /margin-inline:auto/)
})

test('every registered public preview has server-side fallback markup', () => {
  const previews = fs.readFileSync(path.resolve(__dirname, '../../frontend/src/components/PageBuilder/previews/index.ts'), 'utf8')
  const registry = previews.split('export const componentPreviews = {')[1].split('}')[0]
  const types = Array.from(registry.matchAll(/'([^']+)':/g), match => match[1])
  assert.ok(types.includes('accordion'))
  for (const type of types) {
    const html = generateHtmlFromComponents([{ type, props: {} }])
    assert.match(html, /<section\b/, type)
    assert.doesNotMatch(html, /Unknown component|Render error/, type)
  }
})

test('shared renderers retain legacy content and output meaningful static markup', () => {
  const fixtures = [
    ['accordion', { items: [{ title: '技术 & 服务', content: '<p>岗位详情</p>' }] }, '技术 &amp; 服务'],
    ['image-text-horizontal', { description: '图文说明' }, '图文说明'],
    ['table', { rows: [{ 规格: '10 A' }] }, '10 A'],
    ['feature-grid-multi', { features: [{ items: [{ text: '扩展功能' }] }] }, '扩展功能'],
    ['product-showcase-card', { cards: [{ title: '产品', primaryButtonText: '详情', primaryButtonLink: '/pages/product' }] }, '/pages/product'],
    ['news-index', { title: '动态' }, '动态'],
    ['service-grid', { services: [{ title: '服务' }] }, '服务']
  ]
  for (const [type, props, needle] of fixtures) {
    const components = [{ type, props }]
    const html = generateHtmlFromComponents(components)
    assert.equal(html, renderComponents(components, {}))
    assert.ok(html.includes(needle), type)
  }
  assert.match(generateHtmlFromComponents([{ type: 'premium-hero', props: { title: '旧版标题' } }]), /旧版标题/)
  assert.match(generateHtmlFromComponents([{ type: 'banner-carousel', props: {
    slides: [{ image: '/uploads/旧轮播.jpg' }], imageHeightMode: 'custom', bannerHeight: 520
  } }]), /height:520px/)
})
