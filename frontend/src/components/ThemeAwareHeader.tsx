import Link from 'next/link'
import { useRouter } from 'next/router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronDown, Menu, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { navigationApi } from '@/utils/api'
import { readCacheKey } from '@/utils/dataCache'
import { observeSize } from '@/utils/browser'
import { useHydrated } from '@/hooks/useHydrated'
import { useSettings } from '@/contexts/SettingsContext'
import { useLocale } from '@/i18n/LocaleProvider'
import { documentLanguage } from '@/i18n/language'
import type { ApiResponse, NavigationItem } from '@/types'
import type { NavItem, ThemeAwareHeaderProps } from '@/types/navigation'
import SiteLanguageMenu from './SiteLanguageMenu'
import { useClientLayoutEffect, useMenuScroll } from './useMenuScroll'
import styles from './ThemeAwareHeader.module.css'

const toNavItem = (item: NavigationItem): NavItem => ({
  label: item.name,
  href: item.url,
  external: item.target === '_blank',
  children: item.children?.map(toNavItem)
})

const toNavigation = (response?: ApiResponse<NavigationItem[]>) =>
  response?.success && Array.isArray(response.data) ? response.data.map(toNavItem) : null

export default function ThemeAwareHeader({
  logo,
  siteName,
  navigation,
  className = ''
}: ThemeAwareHeaderProps) {
  const { t } = useTranslation('common')
  const { locale, localize } = useLocale()
  const interactive = useHydrated()
  const { settings } = useSettings()
  const router = useRouter()
  const [isOpen, setIsOpen] = useState(false)
  const [compact, setCompact] = useState(false)
  const [dropdown, setDropdown] = useState<{ label: string; hover?: boolean } | null>(null)
  const [scrolled, setScrolled] = useState(false)
  const navSpace = useRef<HTMLDivElement>(null)
  const desktopMenu = useRef<HTMLElement>(null)
  const desktopPopup = useRef<HTMLDivElement>(null)
  const mobileMenu = useRef<HTMLElement>(null)
  const menuButton = useRef<HTMLButtonElement>(null)
  const [loaded, setLoaded] = useState<{ locale: string; items: NavItem[] | null }>()
  // 等待真实导航时不渲染示例链接，避免 Next 预取错误地址或串用上一语言的菜单。
  const items = loaded?.locale === locale ? loaded.items : []
  const currentNavigation = navigation ?? items ?? [{ label: t('nav.home'), href: '/' }]
  const hasNavigation = currentNavigation.length > 0

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 10)
    window.addEventListener('scroll', handleScroll, { passive: true })
    handleScroll()
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  const closeMenu = useCallback(() => {
    setIsOpen(false)
    setDropdown(null)
  }, [])
  useMenuScroll(mobileMenu, isOpen, closeMenu, 'navigation')
  useMenuScroll(desktopPopup, !isOpen && dropdown?.label, closeMenu, 'dropdown')

  // 只观察可用宽度与整行菜单的自然宽度。译文、图标和字体加载也会触发重测。
  useClientLayoutEffect(() => {
    if (!interactive || !hasNavigation) {
      closeMenu()
      setCompact(false)
      return
    }
    const slot = navSpace.current!
    const nav = desktopMenu.current!
    const button = menuButton.current!
    let folded = compact
    const measure = () => {
      // 折叠后按钮占用的空间也可用于展开，避免在临界宽度来回切换。
      const controls = button.parentElement!
      const buttonSpace = button.offsetWidth
        ? controls.getBoundingClientRect().width - (button.previousElementSibling?.getBoundingClientRect().width ?? 0)
        : 0
      const next = nav.getBoundingClientRect().width > slot.getBoundingClientRect().width + buttonSpace
      if (next === folded) return
      folded = next
      closeMenu()
      setCompact(next)
    }
    return observeSize([slot, nav], measure)
  }, [closeMenu, hasNavigation, navigation, loaded, interactive, compact])

  // Layout 已提供导航时，直接使用其 SSR / 缓存数据，避免再请求一份不同步的菜单。
  useEffect(() => {
    if (navigation !== undefined) return
    let mounted = true
    navigationApi.getAll(locale).catch(() => undefined).then(response => {
      if (!mounted) return
      // 空数组是有效配置。只有加载失败才回退到同语言缓存，最后保留首页入口。
      const items = toNavigation(response)
        ?? toNavigation(readCacheKey<ApiResponse<NavigationItem[]>>(`navigation:${locale}`)?.data)
      setLoaded({ locale, items })
    })
    return () => { mounted = false }
  }, [locale, navigation])

  const currentSiteName = siteName || settings?.company_name || settings?.site_name || ''
  const currentLogo = logo || settings?.site_logo || ''

  // Next 的 pathname 可能是 /pages/[slug]，需要用实际链接确定当前项和父栏目。
  const pathOf = (href: string) => href.split(/[?#]/)[0].replace(/\/+$/, '') || '/'
  const path = pathOf(router.asPath)
  const isCurrent = (item: NavItem) => {
    if (!item.href?.startsWith('/') || item.href.startsWith('//')) return false
    const href = pathOf(localize(item.href))
    return path === href || (href === pathOf(localize('/')) && path === pathOf(localize('/pages/home')))
  }
  const toggle = (label: string) => {
    setDropdown(current => current?.label === label && !current.hover ? null : { label })
  }
  const isCategory = (item: NavItem) => item.children?.length && (!item.href || item.href === '#')
  const linkProps = (item: NavItem) => ({
    href: localize(item.href),
    target: item.external ? '_blank' : undefined,
    rel: item.external ? 'noopener noreferrer' : undefined,
    'aria-current': isCurrent(item) ? 'page' as const : undefined,
    onClick: closeMenu
  })
  const links = (children: NavItem[]) => children.map(child => (
    <Link key={child.label} {...linkProps(child)} className={styles.menuItem}>
      {child.label}
    </Link>
  ))

  return (
    <header
      lang={documentLanguage(locale)}
      data-compact={compact || undefined}
      className={`nav-glass ${styles.header} ${scrolled ? styles.scrolled : ''} ${className}`}
      onBlur={e => {
        if (isOpen && e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) closeMenu()
      }}
      onKeyDown={e => {
        if (e.key !== 'Escape') return
        if (isOpen) menuButton.current?.focus()
        else if (dropdown) e.currentTarget.querySelector<HTMLButtonElement>('nav button[aria-expanded="true"]')?.focus()
        closeMenu()
      }}
    >
      <div className={styles.row}>
        <Link href={localize('/')} className={styles.brand} aria-label={currentSiteName || t('nav.home')} onClick={closeMenu}>
          {currentLogo && <img src={currentLogo} alt="" className={styles.logo} />}
          {currentSiteName && <span title={currentSiteName}>{currentSiteName}</span>}
        </Link>

        {interactive && <div ref={navSpace} className={styles.navSpace} data-expanded={!isOpen && !!dropdown || undefined}>
          <nav ref={desktopMenu} className={styles.desktop} aria-hidden={!hasNavigation || undefined}>
            {currentNavigation.map(item => {
              const hasChildren = Boolean(item.children?.length)
              const expanded = dropdown?.label === item.label
              return (
                <div
                  key={item.label}
                  className={styles.group}
                  data-active={isCurrent(item) || item.children?.some(isCurrent) || undefined}
                  onPointerEnter={e => {
                    if (e.pointerType === 'mouse') setDropdown(hasChildren ? { label: item.label, hover: true } : null)
                  }}
                  onPointerLeave={e => {
                    if (e.pointerType !== 'mouse') return
                    // 旧内核遇到不认识的伪类会抛异常。保留键盘焦点所在的菜单。
                    const focused = window.CSS?.supports?.('selector(:focus-visible)')
                      ? e.currentTarget.querySelector(':focus-visible')
                      : e.currentTarget.contains(document.activeElement)
                    if (!focused) setDropdown(null)
                  }}
                  onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setDropdown(null) }}
                >
                  {isCategory(item) ? (
                    <button type="button" aria-expanded={expanded} className={styles.navLink} onClick={() => toggle(item.label)}>
                      {item.label}
                      <ChevronDown size={14} aria-hidden />
                    </button>
                  ) : (
                    <Link {...linkProps(item)} className={styles.navLink}>{item.label}</Link>
                  )}
                  {hasChildren && !isCategory(item) && (
                    <button
                      type="button"
                      aria-label={t('nav.expandSubmenu', { label: item.label })}
                      aria-expanded={expanded}
                      className={styles.expand}
                      onClick={() => toggle(item.label)}
                    >
                      <ChevronDown size={14} aria-hidden />
                    </button>
                  )}
                  {!isOpen && expanded && item.children?.length ? (
                    <div className={styles.dropdown}>
                      <div ref={desktopPopup} data-nav-panel data-lenis-prevent className={`dropdown-glass ${styles.popup}`}>{links(item.children)}</div>
                    </div>
                  ) : null}
                </div>
              )
            })}
          </nav>
        </div>}

        <div className={styles.actions}>
          <SiteLanguageMenu onOpen={closeMenu} />
          {hasNavigation && !interactive && (
            <details className={styles.basic}>
              <summary aria-label={t('nav.toggleMenu')}><Menu size={24} aria-hidden /></summary>
              <nav className={styles.mobile}>
                {currentNavigation.map(item => (
                  <div key={item.label}>
                    {isCategory(item)
                      ? <strong className={styles.menuItem}>{item.label}</strong>
                      : <a {...linkProps(item)} className={styles.menuItem}>{item.label}</a>}
                    {item.children?.length ? (
                      <div className={styles.mobileChildren}>
                        {item.children.map(child => <a key={child.label} {...linkProps(child)} className={styles.menuItem}>{child.label}</a>)}
                      </div>
                    ) : null}
                  </div>
                ))}
              </nav>
            </details>
          )}
          {hasNavigation && interactive && (
            <button
              ref={menuButton}
              type="button"
              className={styles.hamburger}
              aria-expanded={isOpen}
              aria-label={t('nav.toggleMenu')}
              onClick={() => {
                setIsOpen(!isOpen)
                setDropdown(null)
              }}
            >
              {isOpen ? <X size={24} aria-hidden /> : <Menu size={24} aria-hidden />}
            </button>
          )}
        </div>
      </div>
      {isOpen && <div className={styles.backdrop} aria-hidden onClick={closeMenu} />}
      {isOpen && (
        <nav ref={mobileMenu} data-nav-panel data-lenis-prevent className={`dropdown-glass ${styles.mobile}`}>
          {currentNavigation.map(item => {
            const expanded = dropdown?.label === item.label
            return (
              <div key={item.label}>
                <div className="flex items-center justify-between">
                  {isCategory(item) ? (
                    <button type="button" aria-expanded={expanded} className={styles.menuItem} onClick={() => toggle(item.label)}>
                      {item.label}
                      <ChevronDown size={18} aria-hidden />
                    </button>
                  ) : (
                    <Link {...linkProps(item)} className={`flex-1 ${styles.menuItem}`}>{item.label}</Link>
                  )}
                  {item.children?.length && !isCategory(item) ? (
                    <button
                      type="button"
                      className={styles.expand}
                      aria-label={t('nav.expandSubmenu', { label: item.label })}
                      aria-expanded={expanded}
                      onClick={() => toggle(item.label)}
                    >
                      <ChevronDown size={18} aria-hidden />
                    </button>
                  ) : null}
                </div>
                {expanded && item.children?.length ? (
                  <div className={styles.mobileChildren}>{links(item.children)}</div>
                ) : null}
              </div>
            )
          })}
        </nav>
      )}
    </header>
  )
}
