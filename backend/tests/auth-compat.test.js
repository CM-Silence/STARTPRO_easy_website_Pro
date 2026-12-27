const test = require('node:test')
const assert = require('node:assert/strict')
const jwt = require('jsonwebtoken')
const db = require('../src/config/database')
const { getJwtSecret } = require('../src/config/jwt')
const { optionalAuthenticateToken, authenticateToken } = require('../src/middleware/auth')

test('accepts pre-upgrade HS256 tokens and shares the verified role within a request', async (t) => {
  const previous = process.env.JWT_SECRET
  process.env.JWT_SECRET = 'test-only-existing-config'
  t.after(() => {
    if (previous === undefined) delete process.env.JWT_SECRET
    else process.env.JWT_SECRET = previous
  })
  const lookup = t.mock.method(db, 'execute', async () => [[{ id: 42, role: 'editor' }]])
  const token = jwt.sign({ userId: 42 }, process.env.JWT_SECRET, { expiresIn: '15m' })
  const req = { headers: { authorization: 'Bearer ' + token } }
  let calls = 0
  await optionalAuthenticateToken(req, {}, () => calls++)
  await authenticateToken(req, {}, () => calls++)
  assert.equal(calls, 2)
  assert.equal(lookup.mock.callCount(), 1)
  assert.equal(req.user.role, 'editor')
})

test('rejects both historical example keys and missing secrets', (t) => {
  const original = process.env.JWT_SECRET
  t.after(() => {
    if (original === undefined) delete process.env.JWT_SECRET
    else process.env.JWT_SECRET = original
  })
  for (const value of ['', 'your-secret-key', 'your_jwt_secret_key_here']) {
    process.env.JWT_SECRET = value
    assert.throws(getJwtSecret, /JWT_SECRET/)
  }
})
