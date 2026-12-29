import React, { useState, useEffect } from 'react'
import { useRouter } from 'next/router'
import Head from 'next/head'
import { Eye, EyeOff, Lock, User, LogIn, KeyRound, ChevronLeft } from 'lucide-react'
import { motion } from 'framer-motion'
import AdminBackground from '@/components/admin/AdminBackground'
import { useForm } from 'react-hook-form'
import toast from 'react-hot-toast'
import { authApi, setAccessToken, clearAccessToken, type PendingSsoLink } from '@/utils/api'
import { useSettings } from '@/contexts/SettingsContext'
import type { LoginForm } from '@/types'

interface LoginMethod {
  key: string
  type: 'local' | 'keycloak'
  displayName: string
}

export default function AdminLogin() {
  const [showPassword, setShowPassword] = useState(false)
  const [showLocalForm, setShowLocalForm] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [methods, setMethods] = useState<LoginMethod[]>([])
  const { settings } = useSettings()
  const router = useRouter()
  const linking = router.query.sso === 'link'
  const [pending, setPending] = useState<PendingSsoLink | null>()

  const {
    register,
    handleSubmit,
    formState: { errors }
  } = useForm<LoginForm>()

  // 登录方式展示规则
  const isOnlyLocal = methods.length === 1 && methods[0].type === 'local' // 仅本地：直接显示表单
  const showMethodPicker = !linking && methods.length > 1 // 多种方式：先显示各登录方式按钮
  // 多种方式：点击本地后才显示表单
  const showLocalFormArea = linking ? !!pending : isOnlyLocal || (showMethodPicker && showLocalForm)

  // 检查是否已登录
  useEffect(() => {
    if (!router.isReady) return
    if (linking) {
      let active = true
      setPending(undefined)
      authApi.pendingLink()
        .then(res => { if (active) setPending(res.data ?? null) })
        .catch(() => { if (active) setPending(null) })
      return () => { active = false }
    }
    const checkExistingAuth = async () => {
      try {
        const refreshed = await authApi.refresh()
        const token = (refreshed as any)?.data?.token
        if (!token) return
        setAccessToken(token)
        const profile = await authApi.getProfile()
        if (profile.success) {
          router.push('/admin/dashboard')
        }
      } catch {
        clearAccessToken()
      }
    }

    checkExistingAuth()
  }, [router, router.isReady, linking])

  // 已启用的登录方法（登录管理页控制）
  useEffect(() => {
    authApi
      .getMethods()
      .then((res: any) => setMethods(Array.isArray(res?.data) ? res.data : []))
      .catch(() => setMethods([]))
  }, [])

  // SSO 降级提示（由后端重定向带回）
  useEffect(() => {
    if (!router.isReady) return
    const sso = router.query.sso as string | undefined
    if (sso === 'disabled') {
      toast.error('该登录方式未启用，请使用其他方式登录')
    } else if (sso === 'unavailable') {
      toast.error('单点登录暂不可用，请使用其他方式登录')
    }
  }, [router.isReady, router.query.sso])

  const onSubmit = async (data: LoginForm) => {
    if (linking && !pending) return
    setIsLoading(true)

    try {
      const response = await authApi.login(linking && pending ? { ...data, linkCode: pending.code } : data)

      if (response.success) {
        setAccessToken(response.data.token)

        toast.success(linking ? '已绑定单点登录' : '登录成功！')

        // 添加小延迟确保状态更新
        setTimeout(() => {
          router.replace('/admin/dashboard')
        }, 100)
      } else {
        toast.error(response.message || '登录失败')
      }
    } catch (error: any) {
      if (linking && error.response?.status === 409) {
        setPending(null)
        return
      }
      // 更详细的错误信息
      const errorMessage = error.response?.data?.message || error.message || '登录失败，请稍后重试'
      toast.error(errorMessage)
    } finally {
      setIsLoading(false)
    }
  }

  const startSsoLogin = (methodKey: string) => {
    // 整页跳转发起 OIDC 授权码流程
    window.location.href = `/api/auth/keycloak/start/${methodKey}`
  }

  return (
    <>
      <Head>
        <title>管理员登录 - 后台管理系统</title>
        <meta name="description" content="后台管理系统登录页面" />
        <meta name="robots" content="noindex,nofollow" />
      </Head>

      <div className="relative isolate min-h-screen bg-theme-background text-theme-text flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
        <AdminBackground />

        <div className="relative z-10 max-w-md w-full space-y-8">
          <motion.div
            initial={{ opacity: 0, y: 50 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="bg-semantic-panel rounded-2xl border border-semantic-panelBorder shadow-xl p-6 sm:p-8"
          >
            {/* 顶部：企业 Logo（圆角容器）+ 公司名称 */}
            <div className="text-center mb-8">
              {settings?.site_logo ? (
                <div className="mx-auto w-16 h-16 rounded-xl border border-theme-divider bg-[var(--color-logo-surface)] shadow-sm flex items-center justify-center p-2 mb-4">
                  <img
                    src={settings.site_logo}
                    alt={settings.site_name || '公司 Logo'}
                    className="w-full h-full object-contain"
                  />
                </div>
              ) : (
                <div className="mx-auto h-16 w-16 bg-theme-accent rounded-xl flex items-center justify-center mb-4">
                  <Lock className="h-8 w-8 text-theme-accentContrast" />
                </div>
              )}

              <h2 className="text-3xl font-bold text-theme-text">
                {settings?.site_name || '后台管理系统'}
              </h2>
            </div>

            {linking && (
              <div className="mb-6 space-y-2 text-sm text-theme-textSecondary break-words" role="status">
                {pending ? (
                  <>
                    <h3 className="text-lg font-semibold text-theme-text">绑定已有后台账号</h3>
                    <p>已通过 {pending.methodName} 验证，请确认这是你的 Keycloak 账号。</p>
                    <div className="rounded-lg bg-theme-surfaceAlt p-3 text-theme-text">
                      <bdi className="block font-medium">{pending.preferredUsername}</bdi>
                      <bdi>{pending.email}</bdi>
                    </div>
                    <p>请输入同邮箱的官网后台用户名和本地密码。绑定后保留原有权限，下次可直接单点登录。</p>
                  </>
                ) : pending === null ? '绑定已过期或账号不匹配，请返回并重新发起单点登录。' : '正在核对单点登录信息…'}
              </div>
            )}

            {/* 账号密码表单（仅本地登录时直接显示；多种方式时点击本地按钮后显示） */}
            {showLocalFormArea && (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
              {/* 用户名输入 */}
              <div>
                <label htmlFor="username" className="block text-sm font-medium text-theme-text mb-2">
                  {linking ? '本地用户名' : '用户名'}
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <User className="h-5 w-5 text-theme-textMuted" />
                  </div>
                  <input
                    {...register('username', { 
                      required: '请输入用户名',
                      minLength: { value: 3, message: '用户名至少3个字符' }
                    })}
                    id="username"
                    type="text"
                    className="w-full pl-10 pr-3 py-2 rounded-lg border border-theme-border bg-theme-surface text-theme-text focus:outline-none focus:ring-2 focus:ring-theme-accent focus:border-transparent"
                    placeholder="请输入用户名"
                    autoComplete="username"
                  />
                </div>
                {errors.username && (
                  <p className="mt-1 text-sm text-theme-error">
                    {errors.username.message}
                  </p>
                )}
              </div>

              {/* 密码输入 */}
              <div>
                <label htmlFor="password" className="block text-sm font-medium text-theme-text mb-2">
                  {linking ? '本地密码' : '密码'}
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <Lock className="h-5 w-5 text-theme-textMuted" />
                  </div>
                  <input
                    {...register('password', { 
                      required: '请输入密码',
                      minLength: { value: 6, message: '密码至少6个字符' }
                    })}
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    className="w-full pl-10 pr-10 py-2 rounded-lg border border-theme-border bg-theme-surface text-theme-text focus:outline-none focus:ring-2 focus:ring-theme-accent focus:border-transparent"
                    placeholder="请输入密码"
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    className="absolute inset-y-0 right-0 pr-3 flex items-center"
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {showPassword ? (
                      <EyeOff className="h-5 w-5 text-theme-textMuted hover:text-theme-text transition-colors" />
                    ) : (
                      <Eye className="h-5 w-5 text-theme-textMuted hover:text-theme-text transition-colors" />
                    )}
                  </button>
                </div>
                {errors.password && (
                  <p className="mt-1 text-sm text-theme-error">
                    {errors.password.message}
                  </p>
                )}
              </div>

              {/* 登录按钮 */}
              <motion.button
                type="submit"
                disabled={isLoading}
                className="w-full btn-primary flex items-center justify-center space-x-2 py-3"
                whileHover={{ scale: isLoading ? 1 : 1.02 }}
                whileTap={{ scale: isLoading ? 1 : 0.98 }}
              >
                {isLoading ? (
                  <>
                    <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-current"></div>
                    <span>登录中...</span>
                  </>
                ) : (
                  <>
                    <LogIn className="h-5 w-5" />
                    <span>{linking ? '确认绑定并登录' : '登录'}</span>
                  </>
                )}
              </motion.button>
            </form>
            )}

            {linking && (
              <a href="/admin/login" className="block mt-5 text-center text-sm text-theme-textSecondary hover:text-theme-text">
                返回选择登录方式
              </a>
            )}

            {/* 多种登录方式时：从本地表单返回方式选择 */}
            {showMethodPicker && showLocalForm && (
              <button
                type="button"
                onClick={() => setShowLocalForm(false)}
                className="w-full mt-8 inline-flex items-center justify-center gap-1 text-sm text-theme-textSecondary hover:text-theme-text transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />返回选择登录方式
              </button>
            )}

            {/* 多种登录方式时：登录方式按钮列表（初始显示；点本地后隐藏） */}
            {showMethodPicker && !showLocalForm && (
              <div className="space-y-3">
                {methods.map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => (m.type === 'local' ? setShowLocalForm(true) : startSsoLogin(m.key))}
                    className="w-full flex items-center justify-center space-x-2 py-3 rounded-lg border border-theme-border bg-theme-surface text-theme-text hover:bg-theme-surfaceAlt hover:border-theme-accent transition-colors focus:outline-none focus:ring-2 focus:ring-theme-accent focus:border-transparent"
                  >
                    {m.type === 'local' ? (
                      <Lock className="h-5 w-5" />
                    ) : (
                      <KeyRound className="h-5 w-5" />
                    )}
                    <span>{m.displayName}</span>
                  </button>
                ))}
              </div>
            )}
          </motion.div>

          {/* 版权信息 */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.8, duration: 0.5 }}
            className="text-center text-sm text-theme-textSecondary px-4"
          >
            <p>
              {settings?.site_statement ? settings.site_statement : `© ${settings?.site_name || ''}`}
              {settings?.icp_number ? (
                <>
                  {"  |  "}
                  {settings?.icp_link ? (
                    <a
                      href={settings.icp_link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-theme-text transition-colors"
                    >
                      {settings.icp_number}
                    </a>
                  ) : (
                    settings.icp_number
                  )}
                </>
              ) : null}
            </p>
          </motion.div>
        </div>
      </div>
    </>
  )
}
