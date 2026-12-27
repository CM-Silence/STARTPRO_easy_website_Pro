// Keep the exact configured bytes: existing HS256 access tokens remain valid.
const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET
  if (!secret?.trim() || ['your-secret-key', 'your_jwt_secret_key_here'].includes(secret.trim())) {
    throw new Error('JWT_SECRET 缺失或仍为示例值，请在启动前设置独立的随机密钥。')
  }
  return secret
}

module.exports = { getJwtSecret }
