import React, { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { createPortal } from 'react-dom'
import { Mail, Phone, MapPin, ExternalLink } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { useSettings } from '@/contexts/SettingsContext'
import { useLocale } from '@/i18n/LocaleProvider'
import { documentLanguage } from '@/i18n/language'
import { cleanSvg } from '@/components/PageHtml'
import { getCurrentThemeId } from '@/styles/themes'
import { getContrastColor, normalizeColor } from '@/styles/themeColors'
import type { ThemeAwareFooterProps } from '@/types/navigation'
import type { FooterLayout, FooterSocialLink, FooterSection } from '@/types'
import { getDefaultFooterLayout, getDefaultFooterSocialLinks } from '@/constants/footerDefaults'
import styles from './ThemeAwareFooter.module.css'

const makeDefaultQuickLinks = (t: TFunction): Array<{ label: string; href: string; external?: boolean }> => [
  { label: t('footer.linkAbout'), href: '/about' },
  { label: t('nav.products'), href: '/services' },
  { label: t('nav.solutions'), href: '/solutions' },
  { label: t('nav.contact'), href: '/contact' },
  { label: t('footer.privacy'), href: '/privacy' },
  { label: t('footer.terms'), href: '/terms' }
]

const sanitizeSvg = (svgMarkup: string) =>
  svgMarkup
    .replace(/<\?xml.*?\?>/gi, '')
    .replace(/<!DOCTYPE.*?>/gi, '')

// 用 currentColor 统一单色 SVG，并保留描边图标的透明填充及渐变定义。
const prepareSvgMarkup = (markup: string) => sanitizeSvg(markup)
  .replace(/\b(fill|stroke)\s*=\s*(["'])(?!none|transparent|url\()[^"']*\2/gi, '$1="currentColor"')

const isSvgUrl = (value?: string) => {
  if (!value) return false
  const url = value.split('?')[0] || ''
  return url.toLowerCase().endsWith('.svg')
}

export default function ThemeAwareFooter({
  siteName = '科技公司',
  contactInfo = {
    email: 'contact@example.com',
    phone: '400-123-4567',
    address: '北京市朝阳区科技园'
  },
  socialLinks = {},
  quickLinks: propQuickLinks,
  className = '',
  onThemeChange,
  footerLayout: footerLayoutProp,
  footerSocialLinks: footerSocialLinksProp,
  footerSocialTitle: footerSocialTitleProp
}: ThemeAwareFooterProps) {
  const { settings } = useSettings()
  const { t } = useTranslation('common')
  const { locale, localize } = useLocale()
  const socialTitle = footerSocialTitleProp ?? settings?.footer_social_title ?? t('footer.followUs')
  const hrefOf = (url: string) => (url && url.startsWith('/') && !url.startsWith('//') ? localize(url) : url)

  const [hoverPreview, setHoverPreview] = useState<{
    src: string
    label: string
    x: number
    y: number
    below: boolean
    visible: boolean
  }>({ src: '', label: '', x: 0, y: 0, below: false, visible: false })

  useEffect(() => {
    if (!onThemeChange) return
    const notify = () => onThemeChange(getCurrentThemeId())
    notify()
    window.addEventListener('themeChanged', notify)
    return () => window.removeEventListener('themeChanged', notify)
  }, [onThemeChange])

  const quickLinks = useMemo(() => {
    const raw = propQuickLinks || settings?.quick_links
    if (Array.isArray(raw) && raw.length) return raw
    return makeDefaultQuickLinks(t)
  }, [propQuickLinks, settings?.quick_links, t])

  const providedFooterLayout = footerLayoutProp ?? settings?.footer_layout
  const hasExplicitFooterLayout = providedFooterLayout !== undefined && providedFooterLayout !== null
  const resolvedFooterLayout: FooterLayout = providedFooterLayout || getDefaultFooterLayout(t)

  const providedSocialLinks = footerSocialLinksProp ?? settings?.footer_social_links
  const hasExplicitFooterSocialLinks = providedSocialLinks !== undefined && providedSocialLinks !== null
  const resolvedFooterSocialLinks = useMemo<FooterSocialLink[]>(() => {
    const normalizedLinks = Array.isArray(providedSocialLinks)
      ? providedSocialLinks.filter(link => link && ((link.label && link.label.trim()) || (link.url && link.url.trim())))
      : []
    if (normalizedLinks.length) return normalizedLinks
    if (hasExplicitFooterSocialLinks) return []
    return getDefaultFooterSocialLinks(t)
  }, [hasExplicitFooterSocialLinks, providedSocialLinks, t])

  const legacySocialLinks = useMemo<FooterSocialLink[]>(() => {
    if (!socialLinks) return []
    return Object.entries(socialLinks)
      .filter(([, url]) => !!url)
      .map(([id, url]) => ({
        id,
        label: id,
        url: url as string,
        target: '_blank'
      }))
  }, [socialLinks])

  const socialLinksToRender = resolvedFooterSocialLinks.length ? resolvedFooterSocialLinks : legacySocialLinks

  const footerSections = Array.isArray(providedFooterLayout?.sections)
    ? providedFooterLayout.sections
    : !hasExplicitFooterLayout && Array.isArray(resolvedFooterLayout.sections)
      ? resolvedFooterLayout.sections
      : []

  const sectionsToRender: FooterSection[] = footerSections.length
    ? footerSections
    : hasExplicitFooterLayout
      ? []
      : [{
          id: 'quick-links',
          title: t('footer.quickLinks'),
          description: '',
          links: quickLinks.map((link, index) => ({
            id: `quick-link-${index}`,
            label: link.label,
            url: link.href,
            target: link.external ? '_blank' : '_self',
            icon: '',
            color: ''
          }))
        }]

  const brandInfo = hasExplicitFooterLayout
    ? (providedFooterLayout?.brand || { name: '', description: '', logo: '' })
    : (resolvedFooterLayout.brand || getDefaultFooterLayout(t).brand)
  const brandNameToShow = hasExplicitFooterLayout ? (brandInfo.name || '') : (brandInfo.name || siteName)

  const hasContactInfo = !!(contactInfo?.email || contactInfo?.phone || contactInfo?.address)
  const hasBrand = !!(brandNameToShow?.trim() || brandInfo?.description?.trim() || hasContactInfo)
  const hasSections = sectionsToRender.length > 0
  const hasSocial = socialLinksToRender.length > 0
  if (!hasBrand && !hasSections && !hasSocial) return null

  const handleHover = (
    link: FooterSocialLink,
    e: React.SyntheticEvent<HTMLAnchorElement>,
    show: boolean
  ) => {
    if (!show || !link.show_hover_image || !link.hover_image) {
      setHoverPreview(prev => ({ ...prev, visible: false }))
      return
    }
    const rect = e.currentTarget.getBoundingClientRect()
    const inset = Math.min(162, window.innerWidth / 2)
    const below = rect.top < window.innerHeight - rect.bottom
    setHoverPreview({
      src: link.hover_image,
      label: link.label,
      x: Math.min(window.innerWidth - inset, Math.max(inset, rect.left + rect.width / 2)),
      y: below ? rect.bottom + 12 : rect.top - 12,
      below,
      visible: true
    })
  }

  const renderSocialIcon = (link: FooterSocialLink) => {
    const icon = link.icon?.trim()
    if (!icon) {
      return <span className="text-sm font-semibold uppercase">{(link.label || link.id).slice(0, 2)}</span>
    }
    if (icon.startsWith('<svg')) {
      return (
        <span
          className={styles.svgIcon}
          dangerouslySetInnerHTML={{ __html: cleanSvg(prepareSvgMarkup(icon)) }}
        />
      )
    }
    if (isSvgUrl(icon) && (!/^(?:https?:)?\/\//i.test(icon) || link.color)) {
      return (
        <span
          className={styles.maskIcon}
          style={{ WebkitMaskImage: `url("${icon}")`, maskImage: `url("${icon}")` }}
        />
      )
    }
    return <img src={icon} alt="" className="w-6 h-6 object-contain" loading="lazy" />
  }

  return (
    <>
      <footer lang={documentLanguage(locale)} className={`relative z-10 ${styles.footer} ${className}`}>
        <div className={styles.inner}>
          {(hasBrand || hasSocial) && (
            <div className="space-y-4">
              {hasBrand && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    {brandNameToShow && <p className={styles.brand}>{brandNameToShow}</p>}
                    {brandInfo.description && <p className="text-sm leading-relaxed">{brandInfo.description}</p>}
                  </div>
                  {hasContactInfo && (
                    <div className={styles.contact}>
                      {contactInfo.email && (
                        <a href={`mailto:${contactInfo.email}`}>
                          <Mail size={16} aria-hidden />
                          <span>{contactInfo.email}</span>
                        </a>
                      )}
                      {contactInfo.phone && (
                        <a href={`tel:${contactInfo.phone}`}>
                          <Phone size={16} aria-hidden />
                          <span>{contactInfo.phone}</span>
                        </a>
                      )}
                      {contactInfo.address && (
                        <div>
                          <MapPin size={16} aria-hidden />
                          <span>{contactInfo.address}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
              {hasSocial && (
                <div className={styles.socialRow}>
                  <h4>{socialTitle}</h4>
                  <div className="flex flex-wrap gap-3">
                    {socialLinksToRender.map(link => {
                      const custom = normalizeColor(link.color || undefined, '')
                      return (
                        <a
                          key={link.id}
                          href={hrefOf(link.url)}
                          target={link.target || '_blank'}
                          rel="noopener noreferrer"
                          aria-label={link.label || link.id}
                          className={styles.social}
                          style={custom ? { color: custom, backgroundColor: getContrastColor(custom) } : undefined}
                          onMouseEnter={e => handleHover(link, e, true)}
                          onMouseLeave={e => handleHover(link, e, false)}
                          onFocus={e => handleHover(link, e, true)}
                          onBlur={e => handleHover(link, e, false)}
                        >
                          {renderSocialIcon(link)}
                        </a>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {hasSections && (
            <div className={styles.sections}>
              {sectionsToRender.map(section => (
                <div key={section.id} className={styles.section}>
                  <div>
                    <h4>{section.title}</h4>
                    {section.description && <p className="text-sm mt-1">{section.description}</p>}
                  </div>
                  <ul className="space-y-2">
                    {(section.links || []).map(link => (
                      <li key={link.id || `${section.id}-${link.label}`}>
                        <Link
                          href={hrefOf(link.url)}
                          className="inline-flex items-center gap-1 text-sm footer-nav-link"
                          target={link.target || '_self'}
                          rel={link.target === '_blank' ? 'noopener noreferrer' : undefined}
                        >
                          <span>{link.label}</span>
                          {link.target === '_blank' && <ExternalLink size={13} aria-hidden />}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>
      </footer>
      {hoverPreview.visible && hoverPreview.src && createPortal(
        <div className={styles.preview} data-below={hoverPreview.below} style={{ left: hoverPreview.x, top: hoverPreview.y }}>
          <img src={hoverPreview.src} alt={`${hoverPreview.label} ${t('footer.previewImage')}`} />
        </div>,
        document.body
      )}
    </>
  )
}
