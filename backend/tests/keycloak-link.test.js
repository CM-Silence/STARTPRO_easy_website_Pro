const { test } = require('node:test')
const assert = require('node:assert/strict')
const { once } = require('node:events')
const express = require('express')
const bcrypt = require('bcryptjs')
const db = require('../src/config/database')
const methods = require('../src/utils/authMethods')
const kc = require('../src/utils/keycloakClient')
const linking = require('../src/utils/keycloakLink')

process.env.JWT_SECRET = 'test-keycloak-local-binding-only'
const method = {
  key: 'test-realm', displayName: 'Test SSO', isEnabled: true, configured: true, autoCreate: false,
  config: { issuer: 'https://id.example/realms/main', clientId: 'website', clientSecret: 'fixture' }
}
const user = {
  id: 12, username: 'admin', role: 'admin', email: 'admin@example.org',
  auth_provider: 'local', keycloak_id: null, password: bcrypt.hashSync('local-password', 4)
}
const claims = { iss: method.config.issuer, sub: 'Subject-A', email: user.email, preferred_username: 'staff' }
const enabledMethod = { method_key: method.key, is_enabled: 1, config: method.config }

function transaction(t, execute) {
  const events = []
  t.mock.method(db, 'getConnection', async () => ({
    execute, beginTransaction: async () => events.push('begin'),
    commit: async () => events.push('commit'), rollback: async () => events.push('rollback'),
    release: () => events.push('release')
  }))
  return events
}

test('ungrouped administrator confirms both accounts once, then signs in by issuer and subject alone', async t => {
  let mapping
  const execute = async (sql, params) => {
    if (sql.includes('FROM oidc_identities i JOIN')) {
      assert.deepEqual(params, [claims.iss, claims.sub])
      return [mapping ? [user] : []]
    }
    if (sql.includes('LEFT JOIN oidc_identities')) return [[user]]
    if (sql.includes('FROM auth_methods')) return [[enabledMethod]]
    if (sql.includes('FROM users WHERE username')) return [[user]]
    if (sql.includes('FROM users WHERE id')) return [[user]]
    if (sql.includes('INSERT INTO oidc_identities')) {
      assert.deepEqual(params, [user.id, claims.iss, claims.sub])
      mapping = params
    } else if (!/UPDATE users SET (auth_provider|last_login)|INSERT INTO (activity_logs|refresh_tokens)/.test(sql)) {
      throw new Error(sql)
    }
    return [{ insertId: 1 }]
  }
  t.mock.method(db, 'execute', execute)
  const events = transaction(t, execute)
  t.mock.method(methods, 'getMethod', async () => method)
  t.mock.method(kc, 'getMethodClient', async () => ({
    callback: async () => ({ claims: () => claims })
  }))
  const app = express()
  app.use(express.json())
  app.use('/api/auth/keycloak', require('../src/routes/keycloak'))
  app.use('/api/auth', require('../src/routes/auth'))
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise(resolve => server.close(resolve)))
  const root = 'http://127.0.0.1:' + server.address().port + '/api/auth'
  const callback = () => {
    const { state } = kc.createOidcState(method.key)
    return fetch(root + '/keycloak/' + method.key + '/callback?state=' + state, {
      headers: { cookie: 'kc_oidc_state=' + state }, redirect: 'manual'
    })
  }
  const response = await callback()
  assert.equal(response.headers.get('location'), '/admin/login?sso=link')
  const header = response.headers.getSetCookie().find(value => value.startsWith('kc_pending_link='))
  assert.match(header, /HttpOnly/)
  assert.match(header, /SameSite=Strict/)
  const cookie = header.split(';')[0]
  const details = async cookie => {
    const result = await fetch(root + '/keycloak/pending-link', { headers: { cookie } })
    assert.equal(result.headers.get('cache-control'), 'no-store')
    return (await result.json()).data
  }
  assert.equal(await details(''), null)
  const info = await details(cookie)
  assert.equal(info.email, user.email)
  assert.equal(info.preferredUsername, claims.preferred_username)
  assert.equal(info.subject, undefined)
  const login = (password, browser = cookie, linkCode = info.code) => fetch(root + '/login', {
    method: 'POST', headers: { 'content-type': 'application/json', cookie: browser },
    body: JSON.stringify({ username: user.username, password, linkCode })
  })
  assert.equal((await login('incorrect')).status, 401)
  assert.equal((await login('local-password', '')).status, 409)
  assert.equal((await login('local-password', cookie, 'x'.repeat(43))).status, 409)
  assert.equal(mapping, undefined)
  assert.deepEqual(events, [])
  const signedIn = await login('local-password')
  assert.equal(signedIn.status, 200)
  assert.equal((await signedIn.json()).data.user.role, 'admin')
  assert.ok(mapping)
  assert.equal(await details(cookie), null)
  assert.equal((await login('local-password')).status, 409)
  const direct = await callback()
  const redirect = new URL(direct.headers.get('location'), root)
  assert.equal(redirect.pathname, '/admin/sso')
  assert.equal(kc.consumeSsoCode(redirect.searchParams.get('code')), user.id)
})

test('same email never overwrites a binding or ambiguous legacy subject, even for verified email', async t => {
  let candidates = []
  t.mock.method(db, 'execute', async sql => [sql.includes('LEFT JOIN') ? candidates : []])
  const resolve = (overrides = {}, autoCreate = true) =>
    kc.resolveSsoUser({ claims: { ...claims, ...overrides }, method: { ...method, autoCreate, autoCreateRole: 'admin' } })
  assert.equal(await resolve({}, false), null)
  assert.equal((await resolve()).error, 'email_unverified')
  for (const rows of [[{ ...user, mapped: 12 }], [{ ...user, keycloak_id: 'old' }], [user, user]]) {
    candidates = rows
    assert.equal((await resolve({ email_verified: true })).error, 'identity_conflict')
  }
  candidates = [user]
  const result = await resolve({ email_verified: 'true' })
  assert.equal(result.user, undefined)
  assert.equal(result.pendingLink.userId, user.id)
})

test('pending link cannot be reused across users, after expiry or after a method or password change', async t => {
  let now = Date.now()
  t.mock.method(Date, 'now', () => now)
  const cookies = {}
  const res = { cookie: (name, value) => { cookies[name] = value }, clearCookie: () => {} }
  function start() {
    linking.start(res, {
      userId: user.id, email: user.email, issuer: claims.iss, subject: claims.sub,
      methodKey: method.key, issuerUrl: method.config.issuer, clientId: method.config.clientId
    })
    return linking.details(cookies).code
  }
  const code = start()
  assert.equal(await linking.confirm(cookies, res, code, { ...user, id: 13 }), false)
  now += 301_000
  assert.equal(linking.details(cookies), null)
  assert.equal(await linking.confirm(cookies, res, code, user), false)
  let enabled = false
  let current = user
  const events = transaction(t, async sql => {
    if (sql.includes('FROM auth_methods')) return [[{ ...enabledMethod, is_enabled: enabled }]]
    if (sql.includes('FROM users')) return [[current]]
    assert.match(sql, /INSERT INTO oidc_identities/)
    throw Object.assign(new Error('concurrent binding'), { code: 'ER_DUP_ENTRY' })
  })
  assert.equal(await linking.confirm(cookies, res, start(), user), false)
  enabled = true
  current = { ...user, password: 'changed' }
  assert.equal(await linking.confirm(cookies, res, start(), user), false)
  current = user
  assert.equal(await linking.confirm(cookies, res, start(), user), false)
  assert.deepEqual(events.slice(-3), ['begin', 'rollback', 'release'])
})

test('verified unique local email or an unambiguous old subject claims the original admin before auto-create', async t => {
  let candidate = user
  let sources = [enabledMethod]
  const inserts = []
  t.mock.method(db, 'execute', async sql => [sql.includes('LEFT JOIN') ? [candidate] : []])
  transaction(t, async (sql, params) => {
    if (sql.includes('FROM auth_methods')) return [sources]
    if (sql.includes('FROM users')) return [[candidate]]
    if (sql.includes('INSERT INTO oidc_identities')) inserts.push(params)
    else assert.match(sql, /UPDATE users SET auth_provider|INSERT INTO activity_logs/)
    return [{}]
  })
  const resolve = overrides => kc.resolveSsoUser({
    method, claims: { ...claims, email_verified: true, ...overrides }
  })
  const verified = await resolve({ email: ' ADMIN@example.org ' })
  assert.deepEqual(verified, {
    claimed: true, created: false,
    user: { id: user.id, username: user.username, email: user.email, role: 'admin' }
  })
  candidate = { ...user, keycloak_id: claims.sub, auth_provider: 'keycloak' }
  assert.equal((await resolve({ email: undefined, email_verified: false })).claimed, true)
  sources = [enabledMethod, { config: { issuer: 'https://other.example' }, is_enabled: 0 }]
  assert.equal((await resolve({})).error, 'identity_conflict')
  candidate = user
  assert.equal((await resolve({})).pendingLink.userId, user.id)
  assert.deepEqual(inserts, Array(2).fill([user.id, claims.iss, claims.sub]))
})

test('a new verified email with a colliding username creates a separate user with the configured role', async t => {
  t.mock.method(db, 'execute', async () => [[]])
  const writes = []
  const events = transaction(t, async (sql, params) => {
    if (sql.includes('WHERE username')) return [params[0] === 'admin' ? [{ id: user.id }] : []]
    if (sql.includes('INSERT INTO users')) {
      writes.push([params[0], params[1], params[3]])
      return [{ insertId: 21 }]
    }
    if (sql.includes('INSERT INTO oidc_identities')) writes.push(params)
    else assert.match(sql, /INSERT INTO activity_logs/)
    return [{}]
  })
  const result = await kc.resolveSsoUser({
    method: { ...method, autoCreate: true, autoCreateRole: 'editor' }, req: { get: () => '' },
    claims: { ...claims, email: 'new@example.org', email_verified: true, preferred_username: 'admin' }
  })
  assert.equal(result.created, true)
  assert.equal(result.claimed, false)
  assert.deepEqual(writes, [['admin2', 'new@example.org', 'editor'], [21, claims.iss, claims.sub]])
  assert.deepEqual(events, ['begin', 'commit', 'release'])
})

test('concurrent claims reuse only an exact identity that has just been linked', async t => {
  let requests = 0
  t.mock.method(db, 'execute', async (sql, params) => {
    if (sql.includes('LEFT JOIN')) return [[{ ...user, mapped: user.id }]]
    assert.deepEqual(params, [claims.iss, claims.sub])
    return [requests++ === 0 ? [] : [user]]
  })
  const second = await kc.resolveSsoUser({ claims, method })
  assert.equal(second.user.id, user.id)
  assert.equal(second.claimed, false)
  assert.equal(second.created, false)
})
