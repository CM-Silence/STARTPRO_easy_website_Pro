import React, { createContext, useCallback, useContext, useState, useEffect, useMemo } from 'react'
import { settingsApi } from '@/utils/api'
import { getCachedData, registerSource, unregisterSource, refreshSource, onCacheChanged } from '@/utils/dataCache'
import type { ApiResponse, Settings } from '@/types'
import { defaultTheme } from '@/styles/themes'
import { getDefaultFooterLayout, getDefaultFooterSocialLinks } from '@/constants/footerDefaults'
import { useLocale } from '@/i18n/LocaleProvider'

interface SettingsContextType {
  settings: Settings | null
  isLoading: boolean
  refreshSettings: () => Promise<void>
}

const SettingsContext = createContext<SettingsContextType>({
  settings: null,
  isLoading: true,
  refreshSettings: async () => {}
})

export const useSettings = () => useContext(SettingsContext)

function withDefaults(data?: Partial<Settings>): Settings {
  return {
    site_name: '', company_name: '', site_description: '', site_keywords: '',
    site_statement: '', icp_link: '', site_logo: '', site_favicon: '',
    contact_email: 'contact@example.com', contact_phone: '400-123-4567', address: '',
    icp_number: '', analytics_code: '', allow_search_index: true, verification_tags: {},
    social_links: {}, quick_links: [], page_transition: 'slide', transition_main_title: '',
    transition_subtitle: '', smooth_scroll: 'on', smooth_scroll_duration: '0.9',
    ...data,
    site_theme: data?.site_theme || defaultTheme.id,
    theme_background: data?.theme_background || 'theme-default',
    site_font: data?.site_font || 'inter',
    footer_layout: data?.footer_layout ?? getDefaultFooterLayout(),
    footer_social_links: data?.footer_social_links ?? (data ? [] : getDefaultFooterSocialLinks())
  }
}

interface SettingsProviderProps {
  children: React.ReactNode
  initialSettings?: Partial<Settings> | null
  completeSnapshot?: boolean
}

export function SettingsProvider({ children, initialSettings, completeSnapshot = false }: SettingsProviderProps) {
  const { locale } = useLocale()
  const key = `settings:${locale}`
  const snapshot = useMemo(() => initialSettings ? withDefaults(initialSettings) : null, [initialSettings])
  const [settings, setSettings] = useState<Settings | null>(snapshot)
  const [isLoading, setIsLoading] = useState(!initialSettings)

  useEffect(() => {
    const source = {
      key, entity: 'settings' as const, lang: locale, fetcher: () => settingsApi.get(locale)
    }
    let active = true
    let receivedUpdate = false
    registerSource(source)
    const unsubscribe = onCacheChanged(key, entry => {
      const response = entry.data as ApiResponse<Settings>
      if (!response?.success || !response.data) return
      receivedUpdate = true
      setSettings(withDefaults(response.data))
      setIsLoading(false)
    })

    // 完整的 SSR 快照已经是本次请求的最新设置，避免水合时再次拉取或被本地旧缓存覆盖。
    // 文档页只预取部分字段，仍需从缓存补全。两者都保留手动刷新订阅。
    if (snapshot) setSettings(snapshot)
    setIsLoading(!snapshot)
    if (!snapshot || !completeSnapshot) getCachedData(source).then(response => {
      if (!active || receivedUpdate || !response?.success) return
      const data = response.data || {}
      setSettings(withDefaults(initialSettings?.site_theme ? {
        ...data,
        site_theme: initialSettings.site_theme,
        theme_background: initialSettings.theme_background,
        custom_theme: initialSettings.custom_theme
      } : data))
    }).catch(() => {
      if (active) setSettings(previous => previous || withDefaults())
    }).finally(() => {
      if (active) setIsLoading(false)
    })

    return () => {
      active = false
      unsubscribe()
      unregisterSource(key)
    }
  }, [key, locale, initialSettings, snapshot, completeSnapshot])

  const refreshSettings = useCallback(async () => {
    await refreshSource(key)
  }, [key])

  const value = useMemo(() => ({ settings, isLoading, refreshSettings }), [settings, isLoading, refreshSettings])
  return (
    <SettingsContext.Provider value={value}>
      {children}
    </SettingsContext.Provider>
  )
}
