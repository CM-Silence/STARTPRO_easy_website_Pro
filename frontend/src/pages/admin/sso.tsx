import React, { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/router'
import Head from 'next/head'
import { motion } from 'framer-motion'
import AdminBackground from '@/components/admin/AdminBackground'

// Keycloak SSO 中转页：用一次性 code 换取本地会话后跳转后台
// 错误码 → 用户提示文案
const SSO_ERROR_MESSAGES: Record<string, string> = {
  access_denied: '单点登录被取消或拒绝',
  state_mismatch: '登录状态校验失败，请重新发起登录',
  token_exchange_failed: '单点登录凭证交换失败，请稍后重试',
  method_disabled: '该登录方式已被停用，请使用其他方式登录',
  identity_conflict: '账号已有其他身份绑定或旧身份尚未完成迁移，请联系管理员核对登录方式和身份映射。',
  email_unverified: '首次创建账号需要已验证的邮箱，请在 Keycloak 中完成邮箱验证后重试。',
  not_registered: '该账号尚未登记，请联系管理员开通'
}

export default function AdminSsoCallback() {
  const router = useRouter()
  const [message, setMessage] = useState('')
  const exchangedRef = useRef(false) // 防止 React StrictMode 下 effect 双执行重复消费一次性 code

  useEffect(() => {
    if (!router.isReady) return

    const error = router.query.error as string | undefined
    const code = router.query.code as string | undefined

    if (error) {
      setMessage(SSO_ERROR_MESSAGES[error] || '单点登录失败，请重试')
      return
    }

    if (code && !exchangedRef.current) {
      exchangedRef.current = true

      const exchange = async () => {
        try {
          const { authApi, setAccessToken } = await import('@/utils/api')
          const res = await authApi.ssoExchange(code)
          const token = (res as any)?.data?.token
          if (!res.success || !token) {
            throw new Error(res.message || '登录失败')
          }
          setAccessToken(token)
          router.replace('/admin/dashboard')
        } catch {
          setMessage('登录会话已失效，请重新发起登录')
        }
      }

      exchange()
    } else if (!code && !error) {
      router.replace('/admin/login')
    }
  }, [router.isReady, router.query.code, router.query.error, router])

  return (
    <>
      <Head>
        <title>单点登录中 - 后台管理系统</title>
        <meta name="robots" content="noindex,nofollow" />
      </Head>

      <div className="relative isolate min-h-screen bg-theme-background text-theme-text flex items-center justify-center py-12 px-4">
        <AdminBackground />

        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="relative z-10 bg-semantic-panel rounded-2xl border border-semantic-panelBorder shadow-xl p-10 max-w-md w-full text-center"
        >
          {message ? (
            <>
              <p role="alert" className="text-theme-text font-medium">{message}</p>
              <a className="btn-primary mt-6 inline-flex px-5 py-2 rounded-lg" href="/admin/login">返回登录</a>
            </>
          ) : (
            <>
              <div className="mx-auto mb-6 h-12 w-12 rounded-full border-4 border-theme-divider border-t-theme-accent animate-spin" />
              <p className="text-theme-text font-medium">正在完成登录…</p>
            </>
          )}
        </motion.div>
      </div>
    </>
  )
}
