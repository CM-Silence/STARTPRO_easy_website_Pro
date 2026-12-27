const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { performance } = require('node:perf_hooks')
const { setTimeout: delay } = require('node:timers/promises')

const formatGB = bytes => (bytes / 1024 ** 3).toFixed(2) + ' GB'

async function readDisk() {
  try {
    const { blocks, bsize, bavail } = await fs.statfs(path.join(__dirname, '../..'))
    const total = blocks * bsize
    const available = bavail * bsize
    return { total: formatGB(total), used: formatGB(total - available), available: formatGB(available),
      percent: Math.round((total - available) / total * 100) + '%' }
  } catch (error) {
    console.error('获取磁盘使用情况失败:', error.message)
    return { total: 'N/A', used: 'N/A', available: 'N/A', percent: 'N/A' }
  }
}

async function sample() {
  const cores = Math.max(1, os.cpus().length)
  const start = performance.now()
  const cpu = process.cpuUsage()
  const [storage] = await Promise.all([readDisk(), delay(100)])
  const elapsedMicros = (performance.now() - start) * 1000
  const { user, system } = process.cpuUsage(cpu)
  const cpuPercent = Math.min(100, Math.round((user + system) / elapsedMicros / cores * 100))
  const total = os.totalmem()
  const used = total - os.freemem()
  return { cpuPercent, storage, memory: { total, used, percent: Math.round(used / total * 100) } }
}

let pending
let cached
let expiresAt = 0

function getSystemSample() {
  if (cached && performance.now() < expiresAt) return Promise.resolve(cached)
  if (!pending) {
    pending = sample().then(result => {
      cached = result
      expiresAt = performance.now() + 1000
      return result
    }).finally(() => { pending = null })
  }
  return pending
}

module.exports = { formatGB, getSystemSample }
