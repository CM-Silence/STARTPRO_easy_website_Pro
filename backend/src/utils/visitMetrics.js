const crypto = require('node:crypto')

// 输入按访问时间排序。每位访客只保留最后一次访问，以便计算上一页的停留时间。
function createVisitMetrics() {
  const visitors = new Map()
  const resources = new Map()
  let views = 0
  let sessions = 0
  let singlePageSessions = 0
  let totalDuration = 0

  function finishVisit(last, duration, endSession) {
    const resource = resources.get(last.resourceId)
    totalDuration += duration
    resource.durationSum += duration
    if (endSession && last.first) {
      resource.bounceHits++
      singlePageSessions++
    }
  }

  function add(row) {
    const visitor = row.user_id ? String(row.user_id) : row.ip_address ||
      (row.user_agent ? 'ua:' + crypto.createHash('md5').update(row.user_agent).digest('hex').slice(0, 12) : 'unknown')
    const time = new Date(row.created_at).getTime()
    const last = visitors.get(visitor)
    const first = !last || time - last.time > 30 * 60 * 1000
    if (first) sessions++
    if (last) finishVisit(last, first ? 30 : Math.max(1, Math.round((time - last.time) / 1000)), first)

    let resource = resources.get(row.resource_id)
    if (!resource) {
      resource = { views: 0, durationSum: 0, uniqueVisitors: new Set(), bounceHits: 0 }
      resources.set(row.resource_id, resource)
    }
    resource.views++
    resource.uniqueVisitors.add(visitor)
    views++
    visitors.set(visitor, { resourceId: row.resource_id, time, first })
  }

  function finish() {
    for (const last of visitors.values()) finishVisit(last, 30, true)
    return { resources, sessions, views, visitors: visitors.size,
      avgDuration: views ? totalDuration / views : 0, bounceRatio: sessions ? singlePageSessions / sessions : 0 }
  }
  return { add, finish }
}

module.exports = { createVisitMetrics }
