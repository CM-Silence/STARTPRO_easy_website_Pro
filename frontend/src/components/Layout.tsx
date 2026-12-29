import React, { ReactNode, useMemo } from 'react'
import Head from 'next/head'
import { useTranslation } from 'react-i18next'
import ThemeAwareHeader from './ThemeAwareHeader'
import ThemeAwareFooter from './ThemeAwareFooter'
import { motion } from 'framer-motion'
import { useSettings } from '@/contexts/SettingsContext'
import { useLocale } from '@/i18n/LocaleProvider'

import BackgroundRenderer from '@/components/theme-backgrounds/BackgroundRenderer'
import { getSettingsTheme, resolveBackgroundEffect } from '@/styles/themes'
import { navigationApi } from '@/utils/api'
import { scrollToTop as smoothScrollTop } from '@/utils/lenis'
import { getCachedData, registerSource, unregisterSource, onCacheChanged } from '@/utils/dataCache'
import SmoothScroll from '@/components/SmoothScroll'
import type { ApiResponse, NavigationItem, Settings } from '@/types'
import type { NavItem } from '@/types/navigation'


interface LayoutProps {
  children: ReactNode
  title?: string
  description?: string
  keywords?: string
  fullWidthContent?: boolean
  noindex?: boolean
  className?: string
  headerProps?: any
  initialNavigation?: NavigationItem[]
  footerProps?: any
  settings?: Settings
  disableDefaultMeta?: boolean
}

export type LayoutPropsType = LayoutProps;

export default function Layout({
  children,
  title,
  description,
  keywords,
  fullWidthContent = false,
  noindex = false,
  className = '',
  headerProps = {},
  initialNavigation,
  footerProps = {},
  disableDefaultMeta = false,
  settings: settingsProp
}: LayoutProps) {
  const { settings: contextSettings } = useSettings()
  const settings = settingsProp || contextSettings
  const { t } = useTranslation('common')
  const { locale } = useLocale()
  const [navigation, setNavigation] = React.useState<{ locale: string; items: NavigationItem[] }>()
  const providedNavigation = headerProps?.navigation

  React.useEffect(() => {
    if (providedNavigation) return
    const source = {
      key: `navigation:${locale}`, entity: 'navigation' as const, lang: locale,
      fetcher: () => navigationApi.getAll(locale)
    }
    let active = true
    const update = (response: ApiResponse<NavigationItem[]>) => {
      if (!active) return
      const items = response.success && Array.isArray(response.data) ? response.data : []
      setNavigation(previous => previous?.locale === locale && previous.items === items ? previous : { locale, items })
    }
    registerSource(source)
    // 刷新成功时直接使用新条目，避免再次进入缓存校验并重复发起版本请求。
    const unsubscribe = onCacheChanged(source.key, entry => update(entry.data as ApiResponse<NavigationItem[]>))
    getCachedData(source).then(update).catch(() => { if (active) setNavigation(undefined) })
    return () => {
      active = false
      unsubscribe()
      unregisterSource(source.key)
    }
  }, [providedNavigation, locale])

  const navigationItems = useMemo<NavItem[]>(() => {
    // 路由切换会复用 Layout。等待新语言的菜单时，不能给旧菜单套用新语言前缀。
    const items = navigation?.locale === locale ? navigation.items : initialNavigation
    if (!items) return []
    return items.map(item => ({
      label: item.name,
      href: item.url,
      external: item.target === '_blank',
      children: item.children?.map(child => ({
        label: child.name,
        href: child.url,
        external: child.target === '_blank'
      }))
    }))
  }, [locale, navigation, initialNavigation])

  const themeSettings = contextSettings || settings
  const activeTheme = getSettingsTheme(themeSettings)
  const preference = themeSettings?.theme_background
  const backgroundEffect = useMemo(
    () => resolveBackgroundEffect(activeTheme, preference),
    [activeTheme, preference]
  )

  const siteName = settings?.site_name || ''
  const siteDescription = description || settings?.site_description || ''
  const resolvedKeywords =
    keywords ??
    (settings?.site_keywords ??
      settings?.site_description ??
      t('meta.defaultKeywords'))
  const companyName = settings?.company_name || ''
  const favicon = settings?.site_favicon || ''
  const logo = settings?.site_logo || ''
  const allowSearchIndex = settings?.allow_search_index !== false
  const shouldNoIndex = noindex || !allowSearchIndex
  const verificationTags = settings?.verification_tags || {}

  const pageTitle = title ? `${title} - ${siteName}` : siteName

  const finalHeaderProps = {
    ...(logo ? { logo } : {}),
    ...(companyName ? { siteName: companyName } : {}),
    navigation: providedNavigation ?? navigationItems,
    ...headerProps
  }

  const finalFooterProps = {
    siteName: companyName,
    icpNumber: settings?.icp_number,
    contactInfo: {
      email: settings?.contact_email,
      phone: settings?.contact_phone,
      address: settings?.address
    },
    socialLinks: settings?.social_links,
    quickLinks: settings?.quick_links,
    footerLayout: settings?.footer_layout,
    footerSocialLinks: settings?.footer_social_links,
    ...footerProps
  }

  return (
    <>
      <Head>
        {!disableDefaultMeta && (
          <>
            <title key="meta:title">{pageTitle}</title>
            <meta key="meta:description" name="description" content={siteDescription} />
            <meta key="meta:keywords" name="keywords" content={resolvedKeywords} />
            {shouldNoIndex && <meta key="meta:robots" name="robots" content="noindex,nofollow" />}

            {favicon && (
              <>
                <link rel="icon" href={favicon} id="favicon" />
                <link rel="shortcut icon" href={favicon} />
                <link rel="apple-touch-icon" href={favicon} id="apple-touch-icon" />
              </>
            )}

            <meta key="og:title" property="og:title" content={pageTitle} />
            <meta key="og:description" property="og:description" content={siteDescription} />
            <meta key="og:type" property="og:type" content="website" />
            <meta key="og:site_name" property="og:site_name" content={siteName} />

            <meta key="twitter:card" name="twitter:card" content="summary_large_image" />
            <meta key="twitter:title" name="twitter:title" content={pageTitle} />
            <meta key="twitter:description" name="twitter:description" content={siteDescription} />

            {verificationTags.google && (
              <meta key="google-site-verification" name="google-site-verification" content={verificationTags.google as string} />
            )}
            {verificationTags.bing && (
              <meta key="msvalidate.01" name="msvalidate.01" content={verificationTags.bing as string} />
            )}
            {verificationTags.baidu && (
              <meta key="baidu-site-verification" name="baidu-site-verification" content={verificationTags.baidu as string} />
            )}
          </>
        )}

        {settings?.analytics_code && (
          <script dangerouslySetInnerHTML={{ __html: settings.analytics_code }} />
        )}
      </Head>

      <div
        className={`layout-container isolate relative min-h-screen overflow-clip bg-theme-background text-theme-text ${className}`}
      >
        <BackgroundRenderer effect={backgroundEffect} />

        <div className="relative z-10 min-h-screen">
          <ThemeAwareHeader {...finalHeaderProps} />

          <main
            className={`pt-2 main-content content-container mx-auto ${fullWidthContent ? 'w-full' : 'max-w-[90%]'}`}
          >
            {children}
          </main>

          <ThemeAwareFooter {...finalFooterProps} />
          {(() => {
            const stmt = (settings as any)?.site_statement ? String((settings as any).site_statement).trim() : ''
            const icp = settings?.icp_number ? String(settings.icp_number).trim() : ''
            const icpLink = (settings as any)?.icp_link ? String((settings as any).icp_link).trim() : ''
            const hasLegal = stmt || icp
            if (!hasLegal) return null
            return (
              <div className="bg-theme-surface px-[min(5vw,1.25rem)] pb-5 text-center text-xs leading-relaxed text-theme-textSecondary [overflow-wrap:anywhere]">
                <div className="mx-auto flex max-w-screen-2xl flex-wrap justify-center items-center gap-x-4 gap-y-1">
                  {stmt && <span>{stmt}</span>}
                  {icp && (
                    icpLink
                      ? <a href={icpLink} target="_blank" rel="noopener noreferrer" className="hover:text-theme-primary hover:underline underline-offset-4">{icp}</a>
                      : <span>{icp}</span>
                  )}
                </div>
              </div>
            )
          })()}
        </div>

        <BackToTop />
        <SmoothScroll />
      </div>
    </>
  )
}

function BackToTop() {
  const [isVisible, setIsVisible] = React.useState(false)
  const { t } = useTranslation('common')

  React.useEffect(() => {
    const toggleVisibility = () => {
      if (window.pageYOffset > 300) {
        setIsVisible(true)
      } else {
        setIsVisible(false)
      }
    }

    toggleVisibility()
    window.addEventListener('scroll', toggleVisibility, { passive: true })
    return () => window.removeEventListener('scroll', toggleVisibility)
  }, [])

  const scrollToTop = () => {
    smoothScrollTop()
  }

  if (!isVisible) {
    return null
  }

  return (
    <motion.button
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.8 }}
      onClick={scrollToTop}
      className="back-to-top-button"
      whileHover={{ scale: 1.1 }}
      whileTap={{ scale: 0.95 }}
      title={t('ui.backToTop')}
    >
      <svg
        className="w-5 h-5 transition-transform duration-300 hover:-translate-y-1"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 10l7-7m0 0l7 7m-7-7v18" />
      </svg>
    </motion.button>
  )
}
