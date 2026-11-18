import React, { useState, useEffect, useMemo } from 'react'
import type { ReactNode } from 'react'
import Head from 'next/head'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { motion, AnimatePresence } from 'framer-motion'
import toast from 'react-hot-toast'
import {
  LayoutDashboard,
  ClipboardList,
  FileText,
  Settings,
  Sparkles,
  BarChart3,
  Upload,
  Menu,
  X,
  LogOut,
  User,
  ChevronDown,
  Bell,
  Inbox,
  Key,
  Newspaper,
  Languages,
  Users
} from 'lucide-react'
import { authApi, clearAccessToken, getAccessToken, setAccessToken } from '@/utils/api'
import { getThemeById, defaultTheme, resolveBackgroundEffect, type ThemeBackgroundChoice } from '@/styles/themes'
import BackgroundRenderer from '@/components/theme-backgrounds/BackgroundRenderer'
import { useSettings } from '@/contexts/SettingsContext'
import type { User as UserType } from '@/types'
import UserProfileModal from '@/components/UserProfileModal'
import ChangePasswordModal from '@/components/ChangePasswordModal'
import styles from './AdminLayout.module.css'

interface AdminLayoutProps {
  children: ReactNode
  title?: string
  description?: string
}

interface MenuItem {
  label: string
  href: string
  icon: ReactNode
  children?: MenuItem[]
  adminOnly?: boolean
}

const menuItems: MenuItem[] = [
  {
    label: '仪表面板',
    href: '/admin/dashboard',
    icon: <LayoutDashboard className="w-5 h-5" />
  },
  {
    label: '页面管理',
    href: '/admin/pages',
    icon: <ClipboardList className="w-5 h-5" />
  },
  {
    label: '文档中心',
    href: '/admin/docs',
    icon: <FileText className="w-5 h-5" />
  },
  {
    label: '新闻中心',
    href: '/admin/news',
    icon: <Newspaper className="w-5 h-5" />
  },
  {
    label: '导航管理',
    href: '/admin/navigation',
    icon: <Menu className="w-5 h-5" />
  },
  {
    label: '素材管理',
    href: '/admin/files',
    icon: <Upload className="w-5 h-5" />
  },
  {
    label: '数据分析',
    href: '/admin/analytics',
    icon: <BarChart3 className="w-5 h-5" />
  },
  {
    label: '通知设置',
    href: '/admin/notifications',
    icon: <Bell className="w-5 h-5" />,
    adminOnly: true
  },
  {
    label: '通知记录',
    href: '/admin/notifications/messages',
    icon: <Inbox className="w-5 h-5" />,
    adminOnly: true
  },
  {
    label: 'AI 接入',
    href: '/admin/ai-settings',
    icon: <Sparkles className="w-5 h-5" />,
    adminOnly: true
  },
  {
    label: '语言管理',
    href: '/admin/languages',
    icon: <Languages className="w-5 h-5" />
  },
  {
    // 仅管理员可见（账号/角色归 Keycloak 管理，此处仅查看与编辑非关键资料）
    label: '用户管理',
    href: '/admin/users',
    icon: <Users className="w-5 h-5" />,
    adminOnly: true
  },
  {
    // 仅管理员可见：管理登录方式（本地/Keycloak）的启用与账号创建策略
    label: '登录管理',
    href: '/admin/auth',
    icon: <Key className="w-5 h-5" />,
    adminOnly: true
  },
  {
    label: '系统设置',
    href: '/admin/settings',
    icon: <Settings className="w-5 h-5" />
  }
]

export default function AdminLayout({
  children,
  title = '后台管理',
  description = '科技公司后台管理系统'
}: AdminLayoutProps) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false)
  const [user, setUser] = useState<UserType | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [showProfileModal, setShowProfileModal] = useState(false)
  const [showPasswordModal, setShowPasswordModal] = useState(false)
  const router = useRouter()

  const pageTitle = title === '后台管理' ? title : `${title} - 后台管理`

  // 用户显示名（姓+名，回退 username）与头像首字符
  const userDisplayName = ([user?.last_name, user?.first_name].filter(Boolean).join('')) || user?.username || ''
  const userInitial = userDisplayName ? userDisplayName.charAt(0).toUpperCase() : ''

  // 强调色实心圆头像
  const Avatar = ({ size = 'w-8 h-8', text = 'text-sm' }: { size?: string; text?: string }) => (
    <div
      className={`${size} rounded-full flex items-center justify-center text-white select-none ${text}`}
      style={{ backgroundColor: 'var(--color-accent)' }}
    >
      {userInitial}
    </div>
  )

  // 检查认证状态
  const refreshUserProfile = async (): Promise<void> => {
    const response = await authApi.getProfile()
    if (response.success) {
      setUser(response.data)
      return
    }
    throw new Error('获取用户信息失败')
  }

  useEffect(() => {
    const checkAuth = async () => {
      try {
        const token = getAccessToken()
        if (token) {
          await refreshUserProfile()
          return
        }

        const refreshed = await authApi.refresh()
        const newToken = (refreshed as any)?.data?.token
        if (!newToken) {
          router.replace('/admin/login')
          return
        }
        setAccessToken(newToken)
        await refreshUserProfile()
      } catch (error: any) {
        console.error('AdminLayout: 认证失败:', error)
        clearAccessToken()
        router.replace('/admin/login')
        toast.error('登录已过期，请重新登录')
      } finally {
        setIsLoading(false)
      }
    }

    // 添加短暂延迟避免竞态
    const timer = setTimeout(checkAuth, 100)
    return () => clearTimeout(timer)
  }, [router])

  // 登出功能
  const handleLogout = async () => {
    try {
      await authApi.logout()
    } catch (error) {
      console.error('登出错误:', error)
    } finally {
      clearAccessToken()
      router.replace('/admin/login')
      toast.success('已安全退出登录')
    }
  }

  const handleOpenProfile = () => {
    setIsUserMenuOpen(false)
    setShowProfileModal(true)
  }

  const handleOpenPassword = () => {
    setIsUserMenuOpen(false)
    setShowPasswordModal(true)
  }

  const { settings } = useSettings()
  const currentThemeId = settings?.site_theme
  const activeTheme = useMemo(() => getThemeById(currentThemeId || defaultTheme.id), [currentThemeId])
  const backgroundPreference: ThemeBackgroundChoice = (settings?.theme_background || 'theme-default') as ThemeBackgroundChoice
  const resolvedBackground = useMemo(
    () => resolveBackgroundEffect(activeTheme, backgroundPreference),
    [activeTheme, backgroundPreference]
  )
  const isThemeDefaultBg = backgroundPreference === 'theme-default'
  const backgroundEffect = isThemeDefaultBg ? undefined : resolvedBackground
  const visibleMenuItems = menuItems.filter((item) => !item.adminOnly || user?.role === 'admin')
  const activeMenuHref = visibleMenuItems.reduce((activeHref, { href }) => {
    const matchesRoute = router.pathname === href || router.pathname.startsWith(`${href}/`)
    return matchesRoute && href.length > activeHref.length ? href : activeHref
  }, '')

  const logoSrc = settings?.site_logo || ''
  const siteName = settings?.site_name || ''

  useEffect(() => {
    if (!settings?.site_favicon) return
    const applyFavicon = (rel: string) => {
      let link = document.querySelector<HTMLLinkElement>(`link[rel='${rel}']`)
      if (!link) {
        link = document.createElement('link')
        link.rel = rel
        document.head.appendChild(link)
      }
      link.href = settings.site_favicon as string
    }
    applyFavicon('icon')
    applyFavicon('shortcut icon')
  }, [settings?.site_favicon])

  if (isLoading) {
    return (
      <div className="min-h-screen bg-semantic-mutedBg text-theme-text flex items-center justify-center transition-colors">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-theme-accent mx-auto mb-4"></div>
          <p className="text-theme-textSecondary">加载中...</p>
        </div>
      </div>
    )
  }

  return (
    <>
      <Head>
        <title>{pageTitle}</title>
        <meta name="description" content={description} />
        <meta name="robots" content="noindex,nofollow" />
      </Head>

      <div className="relative min-h-screen overflow-hidden">
        <BackgroundRenderer effect={backgroundEffect} />
        <div
          className={`admin-shell relative z-990 min-h-screen text-theme-text transition-colors ${
            isThemeDefaultBg ? 'bg-semantic-mutedBg' : 'bg-transparent'
          }`}
        >
        <aside
          id="admin-sidebar"
          className={`${styles.sidebar} fixed inset-y-0 left-0 z-[1210] flex w-64 max-w-full flex-col border-r shadow-lg transition-[transform,visibility] duration-200 motion-reduce:transition-none lg:visible lg:z-50 lg:translate-x-0 lg:shadow-none ${
            isSidebarOpen ? 'visible translate-x-0' : 'invisible -translate-x-full'
          }`}
        >
          <div className="flex h-16 shrink-0 items-center justify-between gap-2 border-b border-[color:var(--semantic-panel-border)] px-4">
            <Link
              href="/admin/dashboard"
              aria-label={siteName || '后台首页'}
              onClick={() => setIsSidebarOpen(false)}
              className="flex min-w-0 items-center gap-3 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--color-accent)]"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-r from-primary to-accent shadow-md">
                {logoSrc ? <img src={logoSrc} alt="" className="max-h-6 max-w-6 object-contain" /> : null}
              </div>
              {siteName ? <span className="truncate text-base font-semibold text-[color:var(--color-text-primary)]">{siteName}</span> : null}
            </Link>

            <button
              type="button"
              aria-label="关闭侧栏"
              onClick={() => setIsSidebarOpen(false)}
              className="shrink-0 rounded-lg p-2 text-[color:var(--color-text-secondary)] transition-colors hover:bg-sky-500/10 hover:text-[color:var(--color-text-primary)] lg:hidden"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav aria-label="后台导航" className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain px-3 py-4">
            {visibleMenuItems.map((item) => {
              const isActive = item.href === activeMenuHref
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? (item.href === router.pathname ? 'page' : 'location') : undefined}
                  onClick={() => setIsSidebarOpen(false)}
                  className={`${styles.navLink} flex min-h-10 items-center gap-3 rounded-lg border px-3 py-2 text-sm font-medium transition duration-150 motion-reduce:transition-none`}
                >
                  <span
                    aria-hidden="true"
                    className={`${styles.navIcon} shrink-0 transition-colors motion-reduce:transition-none`}
                  >
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </Link>
              )
            })}
          </nav>
        </aside>

        <div className="lg:pl-64">
          {/* 顶部导航栏*/}
          <header className="bg-transparent h-16 shadow-sm relative z-999">
            <div className="flex items-center justify-between h-full px-6">
              {/* 移动端菜单按钮*/}
              <button
                type="button"
                aria-label="打开侧栏"
                aria-controls="admin-sidebar"
                aria-expanded={isSidebarOpen}
                onClick={() => setIsSidebarOpen(true)}
                className="rounded-lg p-2 text-[color:var(--color-text-secondary)] transition-colors hover:bg-sky-500/10 hover:text-[color:var(--color-text-primary)] lg:hidden"
              >
                <Menu className="w-6 h-6" />
              </button>

              {/* 桌面导航*/}
              <div className="hidden lg:block">
                <h1 className="text-xl font-semibold text-theme-text">
                  {title}
                </h1>
              </div>

              {/* 用户菜单 */}
              <div className="relative z-[1200]">
                <button
                  onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
                  className="flex items-center space-x-3 p-2 rounded-lg text-theme-textSecondary hover:text-theme-text transition-colors"
                >
                  <Avatar />
                  <span className="hidden md:block text-sm font-medium">
                    {([user?.last_name, user?.first_name].filter(Boolean).join('')) || user?.username || ''}
                  </span>
                  <ChevronDown className="w-4 h-4" />
                </button>

                <AnimatePresence>
                  {isUserMenuOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 10 }}
                      className="absolute right-0 mt-2 w-72 rounded-lg shadow-lg z-[1200]"
                      style={{ backgroundColor: 'var(--semantic-panel-bg)', border: '1px solid var(--semantic-panel-border)' }}
                    >
                      <div className="py-2">
                        <div className="px-4 py-2">
                          <p className="text-sm font-medium text-theme-text">
                            {([user?.last_name, user?.first_name].filter(Boolean).join('')) || user?.username || ''}
                          </p>
                          <p className="text-xs text-theme-textSecondary">
                            {user?.email}
                          </p>
                        </div>

                        <button
                          onClick={handleOpenProfile}
                          className="w-full text-left px-4 py-2 text-sm text-theme-text hover:bg-[rgba(var(--color-text-muted-rgb),0.1)] flex items-center space-x-2 transition-colors"
                        >
                          <User className="w-4 h-4" />
                          <span>账户资料</span>
                        </button>
                        <button
                          onClick={handleOpenPassword}
                          className="w-full text-left px-4 py-2 text-sm text-theme-text hover:bg-[rgba(var(--color-text-muted-rgb),0.1)] flex items-center space-x-2 transition-colors"
                        >
                          <Key className="w-4 h-4" />
                          <span>修改密码</span>
                        </button>

                        <button
                          onClick={handleLogout}
                          className="w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-[rgba(var(--color-text-muted-rgb),0.1)] flex items-center space-x-2 transition-colors"
                        >
                          <LogOut className="w-4 h-4" />
                          <span>退出登录</span>
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </header>

          {/* 页面内容 */}
          <main className="p-6">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}
            >
              {children}
            </motion.div>
          </main>
        </div>

        {/* 移动端遮罩*/}
        {isSidebarOpen && (
          <div
            className="fixed inset-0 z-[1205] bg-black/50 lg:hidden"
            onClick={() => setIsSidebarOpen(false)}
          />
        )}
        </div>
      </div>
      <UserProfileModal
        isOpen={showProfileModal}
        user={user}
        onClose={() => setShowProfileModal(false)}
        onProfileUpdated={refreshUserProfile}
      />
      <ChangePasswordModal
        isOpen={showPasswordModal}
        onClose={() => setShowPasswordModal(false)}
        onPasswordChanged={refreshUserProfile}
      />
    </>
  )
}




