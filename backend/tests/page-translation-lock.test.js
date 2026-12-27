const assert = require('node:assert/strict')
const test = require('node:test')
const ai = require('../src/utils/aiTranslate')

test('page translation skips locked blocks, preserves their order and resumes after unlock', async t => {
  const requests = []
  t.mock.method(ai, 'translatePageContent', async payload => {
    requests.push(payload)
    return { components: payload.components.map(c => ({ ...c, props: { title: 'translated ' + c.id } })) }
  })
  const { buildPageTranslation } = require('../src/utils/pageTranslation')
  const block = (id, title, locked = false) => ({ id, type: 'text-block', props: { title }, locked })
  const source = { id: 1, template_data: { components: [
    block('first', '新组件', true), block('changed', '原文有改动'), block('open', '可翻译'),
    block('existing', '原文', true)
  ] } }
  const target = { template_data: { components: [
    block('existing', 'prior translation'), block('local', 'local only', true),
    block('changed', 'manual translation', true)
  ] } }
  const sync = async () => {
    const result = await buildPageTranslation(source, target, 'en')
    Object.assign(target, result, { source_snapshot: result.snapshot })
    return result.template_data.components
  }

  const first = await sync()
  assert.deepEqual(requests[0].components.map(c => c.id), ['open'])
  assert.deepEqual(first.map(c => c.id), ['first', 'local', 'changed', 'open', 'existing'])
  assert.deepEqual(first.map(c => c.props.title), ['新组件', 'local only', 'manual translation', 'translated open', 'prior translation'])
  await sync()
  assert.equal(requests.length, 1)

  source.template_data.components[0].locked = false
  target.template_data.components.find(c => c.id === 'changed').locked = false
  await sync()
  assert.deepEqual(requests[1].components.map(c => c.id), ['first', 'changed'])
})
