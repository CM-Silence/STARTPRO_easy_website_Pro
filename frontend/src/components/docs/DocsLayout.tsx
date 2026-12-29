import React, { useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { Home, Menu, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLocale } from '@/i18n/LocaleProvider'
import { getSettingsTheme, resolveBackgroundEffect } from '@/styles/themes'
import type { Settings } from '@/types'
import BackgroundRenderer from '@/components/theme-backgrounds/BackgroundRenderer'
import SiteLanguageMenu from '@/components/SiteLanguageMenu'
import { onWidthChange } from '@/utils/browser'
import { useHydrated } from '@/hooks/useHydrated'

interface DocsFooter {
  /** 版权 / 网站声明（来自系统设置） */
  copyright?: string | null
  statement?: string | null
}

interface DocsLayoutProps {
  settings: Partial<Settings>
  logo?: { url?: string | null; name?: string | null }
  footer?: DocsFooter
  breadcrumbs: React.ReactNode
  sidebar: React.ReactNode
  toc?: React.ReactNode
  children: React.ReactNode
}

export const DocsLayout: React.FC<DocsLayoutProps> = ({
  settings,
  logo,
  footer,
  breadcrumbs,
  sidebar,
  toc,
  children
}) => {
  const { t } = useTranslation('common')
  const { localize } = useLocale()
  const interactive = useHydrated()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const background = useMemo(
    () => resolveBackgroundEffect(getSettingsTheme(settings), settings.theme_background),
    [settings]
  )

  React.useEffect(() => {
    const handler = () => setSidebarOpen(false)
    window.addEventListener('docs-sidebar-navigate', handler)
    return () => window.removeEventListener('docs-sidebar-navigate', handler)
  }, [])

  React.useEffect(() => {
    if (!sidebarOpen) return
    closeButton.current?.focus()
    // 展开时切到桌面宽度，清除抽屉状态，避免再次缩窄时遮住正文。
    return onWidthChange(1100, mobile => { if (!mobile) setSidebarOpen(false) })
  }, [sidebarOpen])

  const closeSidebar = () => {
    setSidebarOpen(false)
    menuButton.current?.focus()
  }

  return (
    <div
      className="docs-shell relative isolate"
      onKeyDown={e => { if (e.key === 'Escape' && sidebarOpen) closeSidebar() }}
    >
      <BackgroundRenderer effect={background} />
      <div className="doc-layout">
        <header className="doc-topbar">
          <div className="doc-logo">
            {interactive && <button
              ref={menuButton}
              type="button"
              className="doc-menu-btn"
              aria-label={t('nav.toggleMenu')}
              aria-expanded={sidebarOpen}
              aria-controls="docs-navigation"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu size={19} aria-hidden />
            </button>}
            <Link href={localize('/')}>
              {logo?.url && <img src={logo.url} alt="" />}
              <span>{logo?.name || t('docs.home')}</span>
            </Link>
          </div>
          <div className="doc-topbar__right">
            <div className="doc-breadcrumb">{breadcrumbs}</div>
            <SiteLanguageMenu />
            <Link href={localize('/')} aria-label={t('page.backHome')} className="doc-home-btn">
              <Home size={17} aria-hidden />
            </Link>
          </div>
        </header>

        <div className="doc-breadcrumb-bar">{breadcrumbs}</div>

        <div className={`doc-grid ${toc ? 'has-toc' : ''}`}>
          {interactive ? <aside id="docs-navigation" className={`doc-aside ${sidebarOpen ? 'is-open' : ''}`}>
            <div className="doc-aside__inner">
              <button
                ref={closeButton}
                type="button"
                className="doc-menu-btn"
                aria-label={t('nav.toggleMenu')}
                onClick={closeSidebar}
              >
                <X size={19} aria-hidden />
              </button>
              {sidebar}
            </div>
          </aside> : (
            <details className="doc-native-nav">
              <summary>{t('docs.toc')}</summary>
              {sidebar}
            </details>
          )}
          <main className="doc-main">{children}</main>
          {toc ? (
            <aside className="doc-toc">
              <div className="doc-toc__inner">{toc}</div>
            </aside>
          ) : null}
        </div>
      </div>

      {sidebarOpen && <div className="doc-aside__mask" onClick={closeSidebar} />}

      <footer className="doc-footer">
        <div className="doc-footer__inner">
          <span>
            {footer?.statement || footer?.copyright ? `${footer.statement || footer.copyright} | ` : ''}Powered by STARTPRO_easy_website
          </span>
        </div>
      </footer>
    </div>
  )
}
