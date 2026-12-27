const db = require('../config/database')

module.exports = async function withTransaction(work) {
  const connection = await db.getConnection()
  try {
    await connection.beginTransaction()
    try {
      const result = await work(connection)
      await connection.commit()
      return result
    } catch (error) {
      await connection.rollback()
      throw error
    }
  } finally {
    connection.release()
  }
}
