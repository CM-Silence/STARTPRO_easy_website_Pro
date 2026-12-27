const assert = require('node:assert/strict')
const { EventEmitter } = require('node:events')
const nativeFs = require('node:fs')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { PassThrough } = require('node:stream')
const test = require('node:test')
const express = require('express')
const { assetChild, guardAssetRead, resolveAssetPath, validateName } = require('../src/utils/assetPaths')
const { createAssetIndex } = require('../src/utils/assetIndex')
const { createAssetUploader } = require('../src/utils/assetUpload')

async function fixture(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'pailink-assets-'))
  t.after(() => fs.rm(root, { recursive: true, force: true }))
  return root
}

test('keeps legacy nested paths and validates individual filesystem entries', async t => {
  const root = await fixture(t)
  const folder = resolveAssetPath(root, 'images/2025 春季')
  assert.equal(assetChild(root, folder, '接口示例 (1).png'), path.join(folder, '接口示例 (1).png'))
  for (const invalid of ['', '.', '..', 'double/name', 'double\\name']) {
    assert.throws(() => validateName(invalid), { message: '无效的素材路径' })
  }
  await fs.mkdir(path.join(root, 'real'))
  await fs.symlink(path.join(root, 'real'), path.join(root, 'alias'), 'junction')
  assert.throws(() => resolveAssetPath(root, 'alias/picture.png'), { message: '无效的素材路径' })
})

test('indexes per-folder pages and recursive searches in legacy modification order', async t => {
  const root = await fixture(t)
  await fs.mkdir(path.join(root, 'gallery'))
  await fs.mkdir(path.join(root, 'gallery', 'nested'))
  await fs.mkdir(path.join(root, 'other'))
  await fs.writeFile(path.join(root, 'icon-a.svg'), 'a')
  await fs.writeFile(path.join(root, 'gallery', 'icon-b.svg'), 'bb')
  await fs.utimes(path.join(root, 'icon-a.svg'), new Date(0), new Date(0))
  const index = createAssetIndex(root)
  const first = index.snapshot()
  assert.equal(first, index.snapshot())
  assert.deepEqual((await first).folders.map(folder => folder.path), ['gallery', 'gallery/nested', 'other'])
  const uploads = createAssetIndex(root, { siblingsFirst: true })
  assert.deepEqual((await uploads.snapshot()).folders.map(folder => folder.path), ['gallery', 'other', 'gallery/nested'])
  assert.equal((await index.page('', '', 1, 20)).total, 1)
  assert.deepEqual((await index.page('', 'icon', 1, 1)).rows.map(f => f.path), ['gallery/icon-b.svg'])
  assert.deepEqual((await index.page('', 'icon', 2, 1)).rows.map(f => f.path), ['icon-a.svg'])
  assert.equal((await index.page('gallery', 'icon', 1, 20)).total, 1)
  await fs.writeFile(path.join(root, 'new.txt'), 'new')
  index.invalidate()
  assert.equal((await index.page('', '', 1, 20)).total, 2)
})

async function upload(uploader, fields) {
  const form = new FormData()
  for (const [key, value, filename] of fields) {
    if (filename) form.append(key, value, filename)
    else form.append(key, value)
  }
  const body = new Response(form)
  const bytes = Buffer.from(await body.arrayBuffer())
  const req = new PassThrough()
  req.headers = { 'content-type': body.headers.get('content-type'), 'content-length': bytes.length }
  const result = new Promise(resolve => {
    const res = new EventEmitter()
    res.status = code => { res.statusCode = code; return res }
    res.json = value => resolve({ status: res.statusCode, value })
    uploader(req, res, () => resolve({ status: 200, req }))
  })
  req.end(bytes)
  return result
}

test('publishes single and grouped multipart uploads and preserves an old file if its replacement is too large', async t => {
  const root = await fixture(t)
  const uploader = createAssetUploader(root, { fileMb: 1 })
  const nameFor = original => Buffer.from(original, 'latin1').toString('utf8')
  const single = uploader({ nameFor })
  const filename = '资料 (1).txt'
  const placed = await upload(single, [['file', new Blob(['first']), filename], ['folder', '历史/素材']])
  assert.equal(placed.status, 200, placed.value?.message)
  assert.equal(placed.req.file.filename, filename)
  const destination = path.join(root, '历史', '素材', filename)
  assert.equal(await fs.readFile(destination, 'utf8'), 'first')
  const oversized = new Blob([Buffer.alloc(1024 * 1024 + 1)])
  const rejected = await upload(single, [['folder', '历史/素材'], ['file', oversized, filename]])
  assert.equal(rejected.status, 413)
  assert.equal(await fs.readFile(destination, 'utf8'), 'first')
  assert.deepEqual(await fs.readdir(path.dirname(destination)), [filename])
  const replaced = await upload(single, [['folder', '历史/素材'], ['file', new Blob(['second']), filename]])
  assert.equal(replaced.status, 200)
  assert.equal(await fs.readFile(destination, 'utf8'), 'second')
  const batch = await upload(uploader({ multiple: true, nameFor }), [
    ['files', new Blob(['a']), 'one.png'], ['files', new Blob(['b']), 'two.png']
  ])
  assert.equal(batch.status, 200)
  assert.deepEqual(batch.req.files.map(f => f.filename), ['one.png', 'two.png'])
})

test('rolls back replacements and new files after a late batch publication failure', async t => {
  const root = await fixture(t)
  await fs.writeFile(path.join(root, 'first.png'), 'old-first')
  const last = path.join(root, 'last.png')
  await fs.writeFile(last, 'old-last')
  const rename = nativeFs.renameSync
  let interrupted = false
  t.mock.method(nativeFs, 'renameSync', (source, target) => {
    if (target === last && !interrupted && path.basename(source).startsWith('.pailink-upload-')) {
      interrupted = true
      throw new Error('模拟写入中断')
    }
    return rename(source, target)
  })
  const uploader = createAssetUploader(root)({ multiple: true, nameFor: name => name })
  const result = await upload(uploader, ['first.png', 'middle.png', 'last.png'].map(name =>
    ['files', new Blob(['replacement']), name]))
  assert.equal(interrupted, true)
  assert.equal(result.status, 400)
  assert.equal(await fs.readFile(path.join(root, 'first.png'), 'utf8'), 'old-first')
  assert.equal(await fs.readFile(last, 'utf8'), 'old-last')
  assert.deepEqual((await fs.readdir(root)).sort(), ['first.png', 'last.png'])
})

test('serves existing SVGs and directory documents with sandbox headers and preserves binary byte ranges', async t => {
  const root = await fixture(t)
  const svg = '<svg xmlns="http://www.w3.org/2000/svg"><circle r="2"/></svg>'
  await fs.writeFile(path.join(root, '旧图标.svg'), svg)
  await fs.mkdir(path.join(root, 'docs'))
  await fs.writeFile(path.join(root, 'docs', 'index.html'), '<p>说明</p>')
  await fs.writeFile(path.join(root, 'manual.pdf'), '%PDF-1.5')
  await fs.writeFile(path.join(root, 'movie.mp4'), '01234567')
  await fs.symlink(path.join(root, 'docs'), path.join(root, 'alias'), 'junction')
  const app = express()
  app.use('/uploads', guardAssetRead(root), express.static(root))
  const server = await new Promise((resolve, reject) => {
    const handle = app.listen(0, '127.0.0.1', () => resolve(handle))
    handle.once('error', reject)
  })
  t.after(() => new Promise(resolve => server.close(resolve)))
  const base = 'http://127.0.0.1:' + server.address().port + '/uploads/'
  for (const [url, content, type] of [['旧图标.svg', svg, 'image/svg+xml'], ['docs/', '<p>说明</p>', 'text/html']]) {
    const result = await fetch(base + url)
    assert.equal(result.status, 200)
    assert.ok(result.headers.get('content-type').startsWith(type))
    assert.match(result.headers.get('content-security-policy'), /(?:^|; )sandbox;/)
    assert.equal(result.headers.get('x-content-type-options'), 'nosniff')
    assert.equal(await result.text(), content)
  }
  for (const [url, prefix] of [['manual.pdf', '%PD'], ['movie.mp4', '012']]) {
    const result = await fetch(base + url, { headers: { range: 'bytes=0-2' } })
    assert.equal(result.status, 206)
    assert.equal(result.headers.get('content-range'), 'bytes 0-2/8')
    assert.doesNotMatch(result.headers.get('content-security-policy') || '', /sandbox/)
    assert.equal(await result.text(), prefix)
  }
  assert.equal((await fetch(base + 'alias/')).status, 404)
})
