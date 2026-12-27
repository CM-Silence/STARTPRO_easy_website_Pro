import React from 'react'
import styles from './MediaOverlay.module.css'
import { mediaInk, useContentInk } from './useContentInk'

export type OverlayPosition = 'top-left' | 'top-center' | 'top-right' | 'center-left' | 'center' | 'center-right' | 'bottom-left' | 'bottom-center' | 'bottom-right'

// 估计全角字符占位，字号仍由容器宽度决定。首帧不依赖客户端测量或字体加载。
function copyLength(text = '') {
  return typeof text === 'string'
    ? text.replace(/[\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff01-\uff60]/g, '$&$&').length : 0
}

export function headingDensity(text?: string) {
  const length = copyLength(text)
  return length > 72 ? 'dense' : length > 36 ? 'long' : undefined
}

interface CaptionProps {
  slide: {
    title?: string
    description?: string
    buttonText?: string
    buttonLink?: string
    overlayPosition?: OverlayPosition
    titleColor?: string
    descriptionColor?: string
    buttonTextColor?: string
  }
  isActive: boolean
  isVideo?: boolean
  autoHeight: boolean
  titleInk?: string
  subtitleInk?: string
  actionInk?: string
}

// 仅处理媒体图文和行动按钮；翻页控件由各自轮播组件管理。
export const BannerCaption = React.memo(function BannerCaption({
  slide, isActive, isVideo, autoHeight, titleInk, subtitleInk, actionInk
}: CaptionProps) {
  const ink = useContentInk()
  if (!slide.title && !slide.description && !slide.buttonText) return null
  const density = headingDensity(slide.title)
  const extended = density === 'dense' || copyLength(slide.description) > 320 || copyLength(slide.buttonText) > 64
  return (
    <div
      className={`${styles.placement} ${autoHeight ? styles.auto : ''} banner-slide-content-container`}
      data-position={slide.overlayPosition || 'center'}
      data-video={isVideo || undefined}
      data-inactive={!isActive || undefined}
      data-density={density}
      data-extended={extended || undefined}
    >
      <div className={`${styles.caption} banner-slide-content`}>
        {slide.title && (
          <h2
            className={`${styles.title} banner-slide-title`}
            style={{ '--media-ink': mediaInk(slide.titleColor || titleInk) } as React.CSSProperties}
          >
            {slide.title}
          </h2>
        )}
        {slide.description && (
          <p
            className={`${styles.description} banner-slide-description`}
            style={{ '--media-ink': mediaInk(slide.descriptionColor || subtitleInk) } as React.CSSProperties}
          >
            {slide.description}
          </p>
        )}
        {slide.buttonText && (
          <a
            href={slide.buttonLink || '#'}
            tabIndex={isActive ? undefined : -1}
            className={`${styles.action} banner-slide-button`}
            style={{ color: ink.action(slide.buttonTextColor || actionInk) }}
          >
            <span>{slide.buttonText}</span>
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 12h16m-6-6 6 6-6 6" />
            </svg>
          </a>
        )}
      </div>
    </div>
  )
})
