import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/router'
import { Check, ChevronDown, Globe } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLocale } from '@/i18n/LocaleProvider'
import { documentLanguage } from '@/i18n/language'
import { coveredNavigate } from '@/lib/transitionNavigation'
import { readCacheKey } from '@/utils/dataCache'
import { matchesMaxWidth } from '@/utils/browser'
import { useHydrated } from '@/hooks/useHydrated'
import { MOBILE_MENU_WIDTH, useMenuScroll } from './useMenuScroll'
import styles from './ThemeAwareHeader.module.css'

type Language = ReturnType<typeof useLocale>['languages'][number]

// 文档与普通网页共用语言菜单。图标使用 currentColor，以便与按钮文字同步换色。
export default function SiteLanguageMenu({ onOpen }: { onOpen?: () => void }) {
  const { t } = useTranslation('common')
  const router = useRouter()
  const { locale, suffix, languages } = useLocale()
  const interactive = useHydrated()
  const container = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState<'hover' | 'click' | null>(null)
  const [cached, setCached] = useState<Language[]>([])

  // SSR 与客户端首帧保持一致。挂载后可先展示缓存中的启用语言，再由语言表更新。
  useEffect(() => {
    const list = readCacheKey<{ data?: Language[] }>('languages')?.data?.data
    setCached(Array.isArray(list) ? list.filter(l => l.is_enabled === 1) : [])
  }, [languages])

  useEffect(() => {
    if (!open) return
    const dismiss = (event: Event) => {
      if (!container.current?.contains(event.target as Node)) setOpen(null)
    }
    const event = window.PointerEvent ? 'pointerdown' : 'mousedown'
    document.addEventListener(event, dismiss)
    return () => document.removeEventListener(event, dismiss)
  }, [open])

  const choices = languages.length ? languages : cached
  const close = useCallback(() => setOpen(null), [])
  useMenuScroll(panel, Boolean(open) && choices.length >= 2, close, 'language')
  if (choices.length < 2) return null

  const currentName = choices.find(l => l.code === locale)?.display_name || locale
  const languageHref = (target: Language) => {
    const { asPath } = router
    const path = asPath.split(/[?#]/)[0]
    const prefix = suffix ? `/${suffix}` : ''
    const inner = prefix && (path === prefix || path.startsWith(`${prefix}/`)) ? path.slice(prefix.length) : path
    const next = target.suffix ? `/${target.suffix}${inner}` : inner
    return (next || '/') + asPath.slice(path.length)
  }
  const switchLocale = (target: Language) => {
    setOpen(null)
    if (target.code === locale) return
    const to = languageHref(target)
    if (!coveredNavigate(to)) router.push(to)
  }

  if (!interactive) {
    return (
      <details className={`${styles.language} ${styles.basic}`}>
        <summary aria-label={t('language.switchLabel')}><Globe size={18} aria-hidden /></summary>
        <div className={styles.languageMenu}>
          <div className={styles.popup}>
            {choices.map(l => (
              <a key={l.code} className={styles.menuItem} href={languageHref(l)} lang={documentLanguage(l.code)}>
                {l.display_name}
              </a>
            ))}
          </div>
        </div>
      </details>
    )
  }

  return (
    <div
      ref={container}
      className={styles.language}
      onPointerEnter={e => {
        if (e.pointerType !== 'mouse' || matchesMaxWidth(MOBILE_MENU_WIDTH)) return
        onOpen?.()
        setOpen(prev => prev || 'hover')
      }}
      onPointerLeave={() => setOpen(prev => prev === 'hover' ? null : prev)}
      onBlur={e => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) close() }}
      onKeyDown={e => {
        if (e.key === 'Escape' && open) {
          e.stopPropagation()
          setOpen(null)
          trigger.current?.focus()
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        className={styles.languageButton}
        aria-label={t('language.switchLabel')}
        title={currentName}
        aria-expanded={Boolean(open)}
        onClick={() => {
          if (open !== 'click') onOpen?.()
          setOpen(prev => prev === 'click' ? null : 'click')
        }}
      >
        <Globe size={16} aria-hidden />
        <span lang={documentLanguage(locale)} dir="auto">{currentName}</span>
        <ChevronDown size={14} aria-hidden />
      </button>
      {open && <div className={styles.backdrop} aria-hidden onClick={close} />}
      {open && (
        <div className={styles.languageMenu}>
          <div ref={panel} data-nav-panel data-lenis-prevent className={styles.popup}>
            {choices.map(l => (
              <button
                key={l.code}
                type="button"
                className={styles.menuItem}
                aria-pressed={locale === l.code}
                onClick={() => switchLocale(l)}
              >
                <span lang={documentLanguage(l.code)} dir="auto">{l.display_name}</span>
                {locale === l.code && <Check size={15} aria-hidden />}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
