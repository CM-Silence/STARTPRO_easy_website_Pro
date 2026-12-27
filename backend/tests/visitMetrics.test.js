const { test } = require('node:test')
const assert = require('node:assert/strict')
const { createVisitMetrics } = require('../src/utils/visitMetrics')

test('visits keep the original 30 minute boundary, bounce and last-page duration', () => {
  const metrics = createVisitMetrics()
  for (const [seconds, id, visitor] of [[0, 1, 'a'], [10, 2, 'b'], [1800, 2, 'a'], [3601, 1, 'a']]) {
    metrics.add({ created_at: new Date(seconds * 1000), ip_address: visitor, resource_id: id })
  }
  const result = metrics.finish()
  assert.equal(result.views, 4)
  assert.equal(result.sessions, 3)
  assert.equal(result.visitors, 2)
  assert.equal(result.bounceRatio, 2 / 3)
  assert.equal(result.avgDuration, (1800 + 90) / 4)
  assert.deepEqual(result.resources.get(1), { views: 2, durationSum: 1830, uniqueVisitors: new Set(['a']), bounceHits: 1 })
  assert.deepEqual(result.resources.get(2), { views: 2, durationSum: 60, uniqueVisitors: new Set(['a', 'b']), bounceHits: 1 })
})
