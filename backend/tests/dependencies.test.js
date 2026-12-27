const assert = require('node:assert/strict')
const { once } = require('node:events')
const net = require('node:net')
const readline = require('node:readline')
const test = require('node:test')
const sharp = require('sharp')
const { decryptSecret, encryptSecret, sendMail } = require('../src/utils/mailService')

test('existing mail settings authenticate and deliver a multipart message through local SMTP', { timeout: 10000 }, async t => {
  const commands = []
  const message = []
  const sockets = new Set()
  const server = net.createServer(socket => {
    sockets.add(socket)
    socket.on('close', () => sockets.delete(socket))
    socket.write('220 local.test SMTP ready\r\n')
    let readingBody = false
    const lines = readline.createInterface({ input: socket, crlfDelay: Infinity })
    lines.on('line', line => {
      if (readingBody) {
        if (line !== '.') { message.push(line); return }
        readingBody = false
        socket.write('250 queued\r\n')
        return
      }
      commands.push(line)
      if (line.startsWith('EHLO ')) socket.write('250-local.test\r\n250 AUTH PLAIN\r\n')
      else if (line.startsWith('AUTH PLAIN ')) socket.write('235 authenticated\r\n')
      else if (line === 'DATA') { readingBody = true; socket.write('354 send message\r\n') }
      else if (line === 'QUIT') socket.end('221 bye\r\n')
      else socket.write('250 OK\r\n')
    })
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    for (const socket of sockets) socket.destroy()
    return new Promise(resolve => server.close(resolve))
  })
  const config = {
    smtp_host: '127.0.0.1', smtp_port: String(server.address().port), secure: 0,
    username: 'fixture-user', password: decryptSecret(encryptSecret('fixture-password')),
    from_name: 'Site admin', from_email: 'web@example.test'
  }
  const delivery = await sendMail(config, {
    to: 'editor@example.test', subject: 'Local notification',
    text: 'Plain notice', html: '<p>HTML notice</p>'
  })
  assert.deepEqual(delivery.accepted, ['editor@example.test'])
  assert.ok(commands.includes('MAIL FROM:<web@example.test>'))
  assert.ok(commands.includes('RCPT TO:<editor@example.test>'))
  const auth = commands.find(line => line.startsWith('AUTH PLAIN '))
  assert.equal(Buffer.from(auth.slice(11), 'base64').toString(), '\0fixture-user\0fixture-password')
  const body = message.join('\n')
  assert.match(body, /Subject: Local notification/)
  assert.match(body, /multipart\/alternative/i)
  assert.match(body, /Plain notice/)
  assert.match(body, /HTML notice/)
})

test('native sharp decodes and re-encodes JPEG and palette PNG using the upload pipeline options', async () => {
  const source = await sharp({ create: { width: 8, height: 5, channels: 3, background: '#22bb66' } }).png().toBuffer()
  const encoded = [
    await sharp(source).rotate().jpeg({ quality: 80, mozjpeg: true, progressive: true }).toBuffer(),
    await sharp(source).rotate().png({ compressionLevel: 9, adaptiveFiltering: true, palette: true, colors: 256, effort: 8 }).toBuffer()
  ]
  const [jpeg, png] = await Promise.all(encoded.map(image => sharp(image).metadata()))
  assert.deepEqual([jpeg.format, jpeg.width, jpeg.height, jpeg.isProgressive], ['jpeg', 8, 5, true])
  assert.deepEqual([png.format, png.width, png.height, png.isPalette], ['png', 8, 5, true])
})
