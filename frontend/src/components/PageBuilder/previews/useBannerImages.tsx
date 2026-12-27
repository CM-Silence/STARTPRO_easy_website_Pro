import React, { useCallback, useState } from 'react'
import { ContentImage } from './ContentImage'

type ImageSlide = { image?: string; title?: string; mediaType?: 'image' | 'video' }

// 首帧直接输出当前图片。仅在它完成后预取下一张，已经访问过的图片保留以便回切。
export function useBannerImages(slides: ImageSlide[], activeIndex: number, autoHeight: boolean) {
  const [ready, setReady] = useState<ReadonlySet<string>>(() => new Set())
  const loaded = useCallback((src: string) => {
    setReady(previous => previous.has(src) ? previous : new Set(previous).add(src))
  }, [])
  const active = slides[activeIndex]
  const next = active?.mediaType !== 'video' && (!active?.image || ready.has(active.image))
    ? (activeIndex + 1) % slides.length : -1

  return (slide: ImageSlide, index: number) => {
    const src = slide.image
    const isActive = index === activeIndex
    if (!src || (!isActive && index !== next && !ready.has(src))) {
      return <div className={autoHeight ? 'w-full aspect-video bg-theme-surfaceAlt' : 'absolute inset-0 bg-theme-surfaceAlt'} />
    }
    return (
      <ContentImage
        src={src}
        alt={slide.title || 'banner'}
        loading={isActive ? 'eager' : 'lazy'}
        fetchPriority={isActive ? 'high' : 'low'}
        sizes={autoHeight ? '100vw' : '(max-width: 640px) 640px, 100vw'}
        className={autoHeight ? 'w-full h-auto block' : 'absolute inset-0 w-full h-full object-cover'}
        style={autoHeight ? { aspectRatio: 'auto 16 / 9' } : undefined}
        onReady={loaded}
        onError={event => {
          event.currentTarget.style.visibility = 'hidden'
          loaded(src)
        }}
      />
    )
  }
}
