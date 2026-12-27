const path = require('node:path')
const bcrypt = require('bcryptjs')
const Joi = require('joi')
require('dotenv').config({ path: path.join(__dirname, '../../.env') })
const db = require('../src/config/database')

async function main() {
  const [username, email] = process.argv.slice(2)
  const password = process.env.PAILINK_BOOTSTRAP_PASSWORD
  const { error } = Joi.object({
    username: Joi.string().pattern(/^[a-zA-Z0-9_@.-]+$/).min(3).max(50).required(),
    email: Joi.string().email().max(100).required(),
    password: Joi.string().min(12).max(72).required()
  }).validate({ username, email, password })
  if (error || Buffer.byteLength(password) > 72) {
    throw new Error('请提供有效的用户名、邮箱和 PAILINK_BOOTSTRAP_PASSWORD（至少 12 个字符，最多 72 字节）。')
  }
  const hash = await bcrypt.hash(password, 12)
  const connection = await db.getConnection()
  try {
    await connection.query('LOCK TABLES users WRITE')
    const [users] = await connection.query('SELECT id FROM users LIMIT 1')
    if (users.length) throw new Error('已有用户，首次管理员初始化已跳过。')
    await connection.execute("INSERT INTO users (username, email, password, role) VALUES (?, ?, ?, 'admin')", [username, email, hash])
    console.log('首个管理员已创建。')
  } finally {
    try { await connection.query('UNLOCK TABLES') } finally { connection.release() }
  }
}

main().catch((error) => { console.error(error.message); process.exitCode = 1 }).finally(() => db.end())
