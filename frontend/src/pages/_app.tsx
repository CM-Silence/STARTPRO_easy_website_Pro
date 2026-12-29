import '@/styles/globals.css'
import '@/styles/cyber-timeline.css'
import '@/styles/cyber-showcase.css'
import '@/styles/cyber-super-card.css'
import '@/styles/link-block.css'
import '@/styles/table-block.css'
import '@/styles/docs-page.css'
import '@/styles/pdf-viewer.css'
import '@/styles/text-block.css'
import '@/styles/accordion-preview.css'
import '@/styles/content-layout.css'
import type { AppProps } from 'next/app'
import Head from 'next/head'
import { Toaster } from 'react-hot-toast'
import { SettingsProvider, useSettings } from '@/contexts/SettingsContext'
import { LocaleProvider } from '@/i18n/LocaleProvider'
import { useMetaInfo } from '@/hooks/useMetaInfo'
import { useEffect, useLayoutEffect } from 'react'
import { applyTheme, getSettingsTheme, setCustomThemePalette } from '@/styles/themes'
import { applyFont } from '@/styles/fontLoader'
import { Cover } from '@/components/Cover'
import StaleDataBanner from '@/components/StaleDataBanner'
import type { PageTransitionChoice } from '@/types'

const useThemeEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

function AppContent({ Component, pageProps }: AppProps) {
  // 使用Hook来动态更新网站元信息
  useMetaInfo()
  const { settings } = useSettings()

  const transitionEnabled =
    ((settings?.page_transition as PageTransitionChoice) || 'slide') !== 'none'

  const theme = getSettingsTheme(settings)
  useThemeEffect(() => {
    setCustomThemePalette(settings?.custom_theme)
    applyTheme(theme)
  }, [theme, settings?.custom_theme])

  useEffect(() => {
    applyFont(settings?.site_font || 'inter', {
      name: settings?.site_font_custom_name,
      url: settings?.site_font_url
    })
  }, [settings?.site_font, settings?.site_font_custom_name, settings?.site_font_url])

  // 注册图片缓存 Service Worker（客户端；懒加载于页面完全加载后，避免与首屏资源竞争）
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return
    const register = async () => {
      try {
        await navigator.serviceWorker.register('/sw.js')
      } catch {
        // 受限 WebView 可能在读取 serviceWorker 属性时就抛错。
      }
    }
    if (document.readyState === 'complete') {
      register()
    } else {
      window.addEventListener('load', register)
    }
    return () => window.removeEventListener('load', register)
  }, [])

  return (
    <>
      <Head>
        <meta key="theme-color" name="theme-color" content={theme.colors.surface} />
      </Head>
      <Component {...pageProps} />
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 4000,
          style: {
            background: 'var(--color-surface)',
            color: 'var(--color-text-primary)',
            border: '1px solid var(--color-border)',
          },
          success: {
            style: {
              border: '1px solid var(--color-success)',
            },
          },
          error: {
            style: {
              border: '1px solid var(--color-error)',
            },
          },
        }}
      />
      <Cover enabled={transitionEnabled} />
      <StaleDataBanner />
    </>
  )
}

export default function App(props: AppProps) {
  return (
    <LocaleProvider initialLocale={props.pageProps.initialLocale} initialLanguages={props.pageProps.initialLanguages}>
      <SettingsProvider
        initialSettings={props.pageProps.initialSettings ?? props.pageProps.settings}
        completeSnapshot={Boolean(props.pageProps.initialSettings)}
      >
        <AppContent {...props} />
      </SettingsProvider>
    </LocaleProvider>
  )
}
