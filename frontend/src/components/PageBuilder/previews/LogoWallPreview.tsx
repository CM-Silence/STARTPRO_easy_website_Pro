import React, { useEffect, useRef, useState } from 'react'
import { ContentImage } from './ContentImage'
import { TemplateComponent } from '@/types/templates'
import { useHydrated } from '@/hooks/useHydrated'

export const LogoWallPreview: React.FC<{ component: TemplateComponent }> = ({ component }) => {
  const {title = '合作伙伴', subtitle = '值得信赖的合作伙伴网络', logos = [], shape = 'rounded', widthOption = 'full', backgroundColorOption = 'default'} = component.props || {}

  // 一面墙可能包含几十张图片，整组接近视口再请求。固定尺寸的格子提前占位。
  const wall = useRef<HTMLDivElement>(null)
  const interactive = useHydrated()
  const [nearby, setNearby] = useState(false)
  useEffect(() => {
    if (!wall.current || !window.IntersectionObserver) {
      setNearby(true)
      return
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      setNearby(true)
      observer.disconnect()
    }, { rootMargin: '360px 0px' })
    observer.observe(wall.current)
    return () => observer.disconnect()
  }, [])

  // 根据宽度选项设置容器类名
  const containerClass = widthOption === 'standard' ? 'max-w-screen-2xl mx-auto' : 'w-full'

  // 如果logos为空，提供默认的演示数据
  const displayLogos = logos.length > 0 ? logos : [
    { alt: '合作伙伴 1' },
    { alt: '合作伙伴 2' },
    { alt: '合作伙伴 3' },
    { alt: '合作伙伴 4' },
    { alt: '合作伙伴 5' },
    { alt: '合作伙伴 6' }
  ]

  const shapeClass = shape === 'circle' ? 'rounded-full'
    : shape === 'square' ? '' : shape === 'rounded-rectangle' ? 'rounded-2xl' : 'rounded-xl'

  return (
    <div className={containerClass}>
      <div className={`px-4 md:px-6 py-5 md:py-8 rounded-2xl ${backgroundColorOption === 'transparent' ? '' : 'bg-color-surface'}`}>
        <div className="text-center mb-6 md:mb-10 [overflow-wrap:anywhere]">
          <h2 className="text-2xl md:text-3xl font-bold mb-3 md:mb-4 text-text-primary">{title}</h2>
          {subtitle && <p className="text-base md:text-lg text-text-secondary w-full">{subtitle}</p>}
        </div>
        <div ref={wall} className="flex flex-wrap justify-center gap-4">
          {displayLogos.map((logo: any, index: number) => (
            <div
              key={index}
              className={`isolate overflow-hidden flex items-center justify-center h-24 md:h-32 w-[calc(50%-0.55rem)] md:w-[calc(33.333%-0.7rem)] lg:w-[calc(16.666%-0.85rem)] p-3 md:p-4 border border-theme-divider ${shapeClass} ${logo.image ? 'bg-[var(--color-logo-surface)]' : 'bg-theme-surfaceAlt'}`}
            >
              {logo.image && !nearby ? (
                // 脚本下载失败时 noscript 不生效。先保留名称和原图入口，不提前下载整组图片。
                !interactive && <a
                  href={/^(?:https?:\/\/|\/)/i.test(logo.image) ? logo.image : undefined}
                  target="_blank" rel="noopener noreferrer"
                  className="logo-wall-link w-full text-center text-sm underline"
                  style={{ color: '#1e293b' }}
                >
                  <noscript><img src={logo.image} alt="" className="w-full h-10 object-contain" /></noscript>
                  <span className="block truncate">{logo.alt || `Logo ${index + 1}`}</span>
                </a>
              ) : logo.image ? (
                <ContentImage
                  sizes="auto, (min-width: 1024px) 16vw, (min-width: 768px) 32vw, 44vw"
                  src={logo.image}
                  alt={logo.alt || `Logo ${index + 1}`}
                  className="w-full h-full object-contain mix-blend-multiply motion-safe:transition-transform duration-300 motion-safe:hover:scale-105"
                  onError={e => { e.currentTarget.style.display = 'none' }}
                />
              ) : (
                <div className="text-text-muted text-2xl">🏢</div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
