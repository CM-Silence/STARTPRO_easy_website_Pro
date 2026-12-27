import React from 'react'
import { TemplateComponent } from '@/types/templates'
import { renderIconVisual, getIconColorStyle } from './common'
import { HoverFX } from '@/components/motion'
import { grabMotionSettings } from '@/styles/motion-presets'
import { useTranslation } from 'react-i18next'

export const FeatureGridPreview: React.FC<{ component: TemplateComponent }> = ({ component }) => {
  const { t } = useTranslation('common')
  const { title, subtitle, features = [], widthOption = 'full', backgroundColorOption = 'default' } = component.props
  const iconColorStyle = getIconColorStyle(component.props)
  const motionSettings = grabMotionSettings(component.props)
  const hover = motionSettings.hover
  const hoverEnabled = hover !== 'none'
  const hoverDuration = motionSettings.hoverDuration

  // 根据宽度选项设置容器类名
  const containerClass = widthOption === 'standard' ? 'max-w-screen-2xl mx-auto' : 'w-full';
  // 根据背景色选项设置组件内部背景色
  const componentClass = backgroundColorOption === 'transparent' ? 'feature-grid-preview p-4 md:p-8 rounded-xl' : 'feature-grid-preview bg-gradient-to-br from-color-background to-color-surface p-4 md:p-8 rounded-xl';

  return (
    <div className={containerClass}>
      <div className={`card-deck ${componentClass}`}>
      {title && (
        <div className="feature-grid-header text-center mb-12">
          <h2 className="feature-grid-title section-heading font-bold mb-6 text-text-primary">
            {title}
          </h2>
          {subtitle && (
            <p className="feature-grid-subtitle text-base md:text-xl text-text-secondary w-full leading-relaxed">
              {subtitle}
            </p>
          )}
        </div>
      )}

      <div className="feature-grid-container" data-card-columns={component.props.cardsPerRow || 3}>
        {features.map((feature: any, index: number) => (
          <HoverFX
            key={index}
            hover={hover}
            duration={hoverDuration}
            className={`feature-card ${hoverEnabled ? "group/card " : ""}relative bg-color-surface p-4 sm:p-6 md:p-8 rounded-2xl shadow-sm border border-theme-border overflow-hidden`}
          >
            {/* 背景装饰 */}
            <div
              className={`feature-card-decoration absolute top-0 right-0 w-20 h-20 bg-gradient-to-br from-theme-primary/10 to-theme-secondary/10 rounded-full -mr-10 -mt-10 ${hoverEnabled ? 'group-hover/card:scale-150 transition-transform' : ''}`}
              style={hoverEnabled ? { transitionDuration: `${hoverDuration}s` } : undefined}
            ></div>

            {/* 图标 */}
            <div className="feature-icon-container relative mb-6">
              <div className="feature-icon w-16 h-16 mx-auto bg-semantic-tagBg rounded-2xl flex items-center justify-center text-2xl text-semantic-tagText shadow-sm">
                {renderIconVisual(feature.icon, {
                  wrapperClassName: 'w-10 h-10 flex items-center justify-center',
                  imageClassName: 'w-10 h-10 object-contain',
                  colorStyle: iconColorStyle
                })}
              </div>
            </div>

            {/* 内容 */}
            <div className="text-center relative z-10">
              <h3 className="text-xl font-bold mb-4 text-text-primary">
                {feature.title || '功能标题'}
              </h3>
              <p className="text-text-secondary leading-relaxed [overflow-wrap:anywhere]">
                {feature.description || '功能描述'}
              </p>
            </div>

            {/* 链接按钮 */}
            {feature.link && (
              <div className="mt-auto pt-6 text-center">
                <a
                  href={feature.link}
                  className="inline-flex max-w-full items-center text-primary hover:text-secondary font-medium transition-transform duration-200"
                >
                  {t('ui.readMore')}
                  <svg className="w-4 h-4 ml-1 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </a>
              </div>
            )}

            {/* 底部装饰线 */}
            <div className="absolute bottom-0 left-0 w-full h-1 bg-gradient-to-r from-primary to-accent origin-left"></div>
          </HoverFX>
        ))}
      </div>
    </div>
  </div>
  )
}

// 价格卡片预览
