import React from 'react'
import { TemplateComponent } from '@/types/templates'
import { ContentImage } from './ContentImage'
import { headingDensity } from './BannerCaption'
import { useTranslation } from 'react-i18next'
import { mediaInk, useContentInk } from './useContentInk'
import styles from './MediaOverlay.module.css'

export const HeroPreview: React.FC<{ component: TemplateComponent }> = ({ component }) => {
  const { t } = useTranslation('common')
  const {
    title,
    subtitle,
    backgroundImage,
    buttonText,
    buttonLink,
    widthOption = 'full',
    backgroundColorOption = 'default',
    imageHeightMode = 'fixed',
    titleColorMode = 'default',
    customTitleColor = '',
    subtitleColorMode = 'default',
    customSubtitleColor = '',
    // 首屏质感（新增，默认值保证旧组件安全）
    contentAlign = 'center',
    overlayOpacity = 0.45,
    enableKenBurns = true
  } = component.props
  const ink = useContentInk()
  const [failedBackground, setFailedBackground] = React.useState<string>()
  const shouldShowBackgroundImage = Boolean(backgroundImage && failedBackground !== backgroundImage)
  const useAutoHeight = imageHeightMode === 'auto' && shouldShowBackgroundImage
  const overlayText = Boolean(shouldShowBackgroundImage && !useAutoHeight)
  const textColor = (mode: string, value: string) =>
    mode !== 'custom' ? undefined : overlayText ? mediaInk(value) : ink.text(value)

  const heroStyle = {
    backgroundColor: backgroundColorOption === 'transparent'
      ? undefined
      : 'var(--semantic-hero-bg)'
  }

  const containerClass = `${widthOption === 'standard' ? 'max-w-screen-2xl mx-auto' : 'w-full'} ${backgroundColorOption === 'transparent' ? '' : 'bg-color-surface'}`

  const alignClass = contentAlign === 'left' ? 'text-left' : 'text-center'

  return (
    <div className={containerClass}>
      <div
        className={`hero-preview relative overflow-hidden ${styles.hero} ${useAutoHeight ? '' : 'flex items-center'} ${alignClass}`}
        data-density={headingDensity(title)}
        data-auto={useAutoHeight || undefined}
        style={heroStyle}
      >
        {shouldShowBackgroundImage && (
          <ContentImage
            src={backgroundImage}
            alt={title || 'Hero'}
            loading="eager"
            fetchPriority="high"
            className={useAutoHeight ? 'w-full h-auto block' : `absolute inset-0 w-full h-full object-cover ${enableKenBurns ? 'kenburns' : ''}`}
            style={useAutoHeight ? { aspectRatio: 'auto 16 / 9' } : undefined}
            onError={() => setFailedBackground(backgroundImage)}
          />
        )}

        {/* 文字下层始终保留局部遮罩，编辑器的遮罩浓度仅调整其余画面。 */}
        {overlayText && backgroundColorOption !== 'transparent' && (
          <div
            className="absolute inset-0 pointer-events-none"
            style={{ background: 'linear-gradient(120deg, var(--color-media-scrim), rgba(var(--color-primary-rgb), .55), var(--color-media-scrim))', opacity: Math.max(0, Math.min(overlayOpacity, 0.8)) }}
          />
        )}
        {backgroundImage && failedBackground === backgroundImage && (
          <div className="absolute top-2 right-2 bg-theme-surface text-theme-error text-xs px-2 py-1 rounded">
            {t('hero.loadImageError')}
          </div>
        )}
        {/* 主内容 */}
        <div
          className={`relative w-full min-w-0 px-4 md:px-12 [overflow-wrap:anywhere] z-10 ${useAutoHeight ? 'py-6 md:py-12' : ''} ${contentAlign === 'left' ? 'max-w-4xl md:ml-[4vw]' : 'max-w-6xl mx-auto'}`}
        >
          <div className={`${overlayText ? `${styles.caption} ${styles.heroCaption}` : 'text-text-primary'} ${contentAlign === 'left' ? '' : 'mx-auto'}`}>
            {title && (
              <h1
                className={`hero-title ${styles.heroTitle} font-bold text-balance`}
                style={{ color: textColor(titleColorMode, customTitleColor) }}
              >
                {title}
              </h1>
            )}

            {subtitle && (
              <p
                className={`hero-subtitle ${styles.heroSubtitle} ${contentAlign === 'left' ? 'mx-0' : 'mx-auto'} ${overlayText ? '' : 'text-text-secondary'}`}
                style={{ color: textColor(subtitleColorMode, customSubtitleColor) }}
              >
                {subtitle}
              </p>
            )}

            {buttonText && buttonLink && (
              <a
                href={buttonLink}
                className={`${styles.action} md:text-lg`}
              >
                <span>{buttonText}</span>
                <svg aria-hidden="true" className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 12h16m-6-6 6 6-6 6" />
                </svg>
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
