// Read only the selected PM2 environments. They can contain credentials.
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const [live, incoming] = process.argv.slice(2)
const processes = JSON.parse(fs.readFileSync(0, 'utf8'))
for (const app of ['backend', 'frontend']) {
  const instances = processes.filter((p) => p.name === 'pailink-' + app)
  if (!instances.length) throw new Error('Missing PM2 application: ' + app)
  for (const p of instances) {
    if (!p.pid || p.pm2_env.status !== 'online') throw new Error('PM2 application offline: ' + app)
    const executable = fs.realpathSync('/proc/' + p.pid + '/exe')
    const node = /^node(js)?$/.test(path.basename(executable)) ? executable : 'node'
    const cwd = path.join(incoming, app)
    const code = app === 'backend'
      ? "require('dotenv').config({path:process.argv[1]}); require('./src/config/jwt').getJwtSecret(); require('sharp'); require('multer')"
      : "require('next'); require('isomorphic-dompurify').sanitize('<p>ok</p>'); require('./.next/server/pages/_app.js')"
    execFileSync(node, ['-e', code, path.join(live, '.env')], {
      cwd, env: { ...process.env, ...p.pm2_env.env, ...Object.fromEntries(Object.entries(p.pm2_env).filter(([, v]) => typeof v === 'string')), NODE_ENV: 'production' },
      stdio: 'inherit'
    })
  }
}
