import { getIconColorStyle, isAssetUrl, isInlineSvg, sanitizeInlineSvg } from './common'
import { ContentImage } from './ContentImage'
import React, { useEffect, useMemo, useState } from 'react'
import { TemplateComponent } from '@/types/templates'

interface ShowcaseControl {
  id?: string
  label?: string
  title?: string
  icon?: string
  iconColor?: string
  image?: string
  description?: string
  imageDescription?: string
}

const FALLBACK_CONTROLS: ShowcaseControl[] = [
  {
    id: 'ops',
    label: '运营&反馈',
    title: '运营&反馈',
    icon: '✨',
    image: '/images/banners/banner1.jpg',
    description: '采集关键运营指标并实时响应用户反馈。',
    imageDescription: '运营界面用流光特效展示任务状态与反馈列表。'
  },
  {
    id: 'knowledge',
    label: '知识库',
    title: '知识库',
    icon: '🗂️',
    image: '/images/banners/banner2.jpg',
    description: '沉淀知识案例，支撑多对话通道与流程编排。',
    imageDescription: '知识建模界面展示文档、标签与权限提示。'
  },
  {
    id: 'automation',
    label: '智能自动化',
    title: '智能自动化',
    icon: '🤖',
    image: '/images/hero-bg.jpg',
    description: '组合 RPA 与 AI 模型，搭建自动化 SOP。',
    imageDescription: '流程脑图呈现数据流与执行节点的实时状态。'
  }
]

const ShowcaseIcon = ({ icon, caption = false }: { icon: string; caption?: boolean }) => {
  if (isInlineSvg(icon)) {
    return <span dangerouslySetInnerHTML={{ __html: sanitizeInlineSvg(icon, true) }} />
  }
  if (!isAssetUrl(icon)) return <>{icon}</>
  if (/\.svg(?:$|[?#])|^data:image\/svg\+xml/i.test(icon)) {
    return (
      <span
        className={`cyber-showcase__icon-mask ${caption ? 'caption' : ''}`}
        style={{ WebkitMaskImage: `url(${icon})`, maskImage: `url(${icon})` }}
      />
    )
  }
  return <img src={icon} alt="" className={caption ? 'w-4 h-4 object-contain' : 'w-5 h-5 object-contain'} />
}

const cleanText = (value?: string) => (typeof value === 'string' ? value.trim() : '')

export const CyberShowcasePreview: React.FC<{ component: TemplateComponent }> = ({ component }) => {
  const {
    controls,
    widthOption = 'full',
    backgroundColorOption = 'default',
    imagePosition = 'right'
  } = component.props || {}

  const showcaseControls = useMemo<ShowcaseControl[]>(() => {
    if (Array.isArray(controls) && controls.length > 0) {
      return controls
    }
    return FALLBACK_CONTROLS
  }, [controls])

  const [activeIndex, setActiveIndex] = useState(0)

  useEffect(() => {
    if (activeIndex > showcaseControls.length - 1) {
      setActiveIndex(0)
    }
  }, [activeIndex, showcaseControls.length])

  const containerClass = widthOption === 'standard' ? 'max-w-screen-2xl mx-auto' : 'w-full'
  const variantClass =
    backgroundColorOption === 'transparent' ? 'cyber-showcase--transparent' : 'cyber-showcase--default'
  const positionClass = imagePosition === 'left' ? 'is-image-left' : 'is-image-right'

  const activeItem = showcaseControls[activeIndex] || showcaseControls[0]
  const activeTitle = cleanText(activeItem?.title) || cleanText(activeItem?.label) || `展示项 ${activeIndex + 1}`
  const activeDescription = cleanText(activeItem?.description)
  const activeCaption = cleanText(activeItem?.imageDescription)

  return (
    <section className={containerClass}>
      <div className={`cyber-showcase ${variantClass} ${positionClass}`}>
        <div className="cyber-showcase__inner">
          <div className="cyber-showcase__content">
            <div>
              <h3 className="cyber-showcase__title">{activeTitle}</h3>
              {activeDescription && (
                <p className="cyber-showcase__description whitespace-pre-line">{activeDescription}</p>
              )}
            </div>

            <div className="cyber-showcase__controls">
              {showcaseControls.map((control, index) => {
                const active = index === activeIndex
                const iconStyle = active ? undefined : getIconColorStyle({ iconColorMode: 'custom', iconColor: control.iconColor })
                return (
                  <button
                    key={control.id || `${control.label}-${index}`}
                    type="button"
                    className={`cyber-showcase__control ${active ? 'is-active' : ''}`}
                    aria-pressed={active}
                    onClick={() => setActiveIndex(index)}
                  >
                    {control.icon && (
                      <span className="cyber-showcase__control-icon" style={iconStyle}>
                        <ShowcaseIcon icon={control.icon} />
                      </span>
                    )}
                    <span className="cyber-showcase__control-label">
                      {control.label || `展示项${index + 1}`}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="cyber-showcase__visual">
            {activeItem?.image ? (
              <>
                <ContentImage
                  sizes="(min-width: 768px) 65vw, 100vw"
                  src={activeItem.image}
                  alt={activeItem.label || `展示项${activeIndex + 1}`}
                  className="cyber-showcase__image"
                />
                {activeCaption && (
                  <div className="cyber-showcase__caption">
                    {activeItem.icon && (
                      <span className="cyber-showcase__caption-pill">
                        <ShowcaseIcon icon={activeItem.icon} caption />
                      </span>
                    )}
                    <div>
                      {activeItem.label && (
                        <div className="cyber-showcase__caption-label">{activeItem.label}</div>
                      )}
                      <p className="cyber-showcase__caption-text">{activeCaption}</p>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="cyber-showcase__image-placeholder">
                <span role="img" aria-label="placeholder">
                  🖼️
                </span>
                <p>为按钮配置对应的图片资源</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
