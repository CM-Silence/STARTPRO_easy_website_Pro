import React from 'react'
import { TemplateComponent } from '@/types/templates'
import { useTranslation } from 'react-i18next'
import { useContentInk } from './useContentInk'
import styles from './MediaOverlay.module.css'

export const CallToActionPreview: React.FC<{ component: TemplateComponent }> = ({ component }) => {
  const { t } = useTranslation('common')
  const {
    title,
    subtitle,
    buttonText,
    buttonLink,
    widthOption = 'full',
    backgroundColorOption = 'default',
    titleColorMode = 'default',
    customTitleColor = '',
    subtitleColorMode = 'default',
    customSubtitleColor = '',
    buttonColorMode = 'default',
    customButtonColor = ''
  } = component.props

  const containerClass = `${widthOption === 'standard' ? 'max-w-screen-2xl mx-auto' : 'w-full'}`

  const ink = useContentInk()
  // 旧模板的 backgroundColor 是保存模板时的默认底色，跟随当前站点面板重新配色。
  const surface = backgroundColorOption === 'transparent' ? '' : 'bg-[var(--semantic-hero-bg)]'

  return (
    <div className={containerClass}>
      <div className={`call-to-action-preview py-12 px-6 md:py-16 rounded-2xl text-center relative overflow-hidden ${surface}`}>
        <div className="call-to-action-content relative z-10 max-w-4xl mx-auto">
          <h2
            className="call-to-action-title text-3xl md:text-4xl font-bold leading-tight text-balance text-text-primary"
            style={{ color: titleColorMode === 'custom' ? ink.text(customTitleColor) : undefined }}
          >
            {title || t('cta.defaultTitle')}
          </h2>
          {subtitle && (
            <p
              className="call-to-action-subtitle text-lg md:text-xl mt-5 leading-relaxed text-balance text-text-secondary"
              style={{ color: subtitleColorMode === 'custom' ? ink.text(customSubtitleColor) : undefined }}
            >
              {subtitle}
            </p>
          )}
          {buttonText && (
            <a
              href={buttonLink || '#'}
              className={`call-to-action-button ${styles.action}`}
              style={{ color: buttonColorMode === 'custom' ? ink.action(customButtonColor) : undefined }}
            >
              {buttonText}
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 12h16m-6-6 6 6-6 6" />
              </svg>
            </a>
          )}
        </div>
        {surface && (
          <div className="absolute inset-0 pointer-events-none" aria-hidden="true"
            style={{ background: 'radial-gradient(ellipse 32% 100% at 0 100%, rgba(var(--color-primary-rgb), .12), transparent), radial-gradient(ellipse 32% 100% at 100% 0, rgba(var(--color-accent-rgb), .12), transparent)' }}
          />
        )}
      </div>
    </div>
  )
}
