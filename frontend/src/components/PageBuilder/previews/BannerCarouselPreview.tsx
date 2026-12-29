import React, { useEffect, useState, useRef } from "react"
import { TemplateComponent } from "@/types/templates"
import { resolveBannerHeight } from "@/lib/bannerHeight"
import { useHydrated } from '@/hooks/useHydrated'

import { useBannerImages } from './useBannerImages'
import { BannerCaption, type OverlayPosition } from './BannerCaption'
import { useContentInk } from './useContentInk'
import styles from './MediaOverlay.module.css'

interface BannerSlide {
  mediaType?: 'image' | 'video'
  image?: string
  videoUrl?: string
  title?: string
  description?: string
  buttonText?: string
  buttonLink?: string
  overlayPosition?: OverlayPosition
  overlayTheme?: 'light' | 'dark'
  titleColor?: string
  descriptionColor?: string
  buttonTextColor?: string
}

interface VideoResult {
  index: number
  url: string
  failed: boolean
}

const emptySlides: BannerSlide[] = []

export const BannerCarouselPreview: React.FC<{ component: TemplateComponent }> = ({ component }) => {
  const {
    title,
    subtitle,
    slides: configuredSlides = emptySlides,
    autoPlay = true,
    interval = 5000,
    showIndicators = true,
    showArrows = true,
    widthOption = 'full',
    backgroundColorOption = 'default',
    imageHeightMode = 'fixed',
    titleColorMode = 'default',
    customTitleColor = '',
    subtitleColorMode = 'default',
    customSubtitleColor = '',
    buttonColorMode = 'default',
    customButtonColor = ''
  } = component.props
  const ink = useContentInk()
  const interactive = useHydrated()
  const slides: BannerSlide[] = configuredSlides
  const height = imageHeightMode === 'custom' ? resolveBannerHeight(component.props.bannerHeight) : undefined

  const containerClass = `${widthOption === 'standard' ? 'max-w-screen-2xl mx-auto rounded-2xl md:rounded-3xl overflow-hidden shadow-semantic' : 'w-full'} ${
    backgroundColorOption === 'transparent' ? '' : 'bg-color-surface'
  }`

  const [currentIndex, setCurrentIndex] = useState(0)
  const [videoResult, setVideoResult] = useState<VideoResult | null>(null)
  const activeVideoRef = useRef<HTMLVideoElement>(null)
  const slideCount = slides.length
  const activeIndex = currentIndex < slideCount ? currentIndex : 0
  const currentSlide = slides[activeIndex]
  const useAutoHeight = imageHeightMode === 'auto'
  const renderImage = useBannerImages(slides, activeIndex, useAutoHeight)
  const isVideoSlide = currentSlide?.mediaType === 'video'
  const currentVideoUrl = isVideoSlide ? currentSlide.videoUrl?.trim() : undefined
  const activeVideoResult = videoResult?.index === activeIndex && videoResult.url === currentVideoUrl
    ? videoResult
    : null

  const goTo = (index: number) => {
    const nextIndex = (index + slideCount) % slideCount
    if (nextIndex === activeIndex) return
    setVideoResult(null)
    setCurrentIndex(nextIndex)
  }
  const goPrev = () => goTo(activeIndex - 1)
  const goNext = () => goTo(activeIndex + 1)

  useEffect(() => {
    setCurrentIndex(0)
  }, [slideCount])

  // 每次进入视频页时尝试静音播放。若浏览器拦截，仍可用原生控件手动播放。
  useEffect(() => {
    setVideoResult(null)
    const video = activeVideoRef.current
    if (!currentVideoUrl || !video) return
    let active = true
    video.muted = true
    const blocked = () => {
      if (active && activeVideoRef.current === video && video.paused) {
        setVideoResult({ index: activeIndex, url: currentVideoUrl, failed: Boolean(video.error) })
      }
    }
    try {
      // 旧版 WebView 的 play() 可能返回 void，或直接抛出自动播放限制错误。
      const playback = video.play()
      if (playback) playback.catch(blocked)
      else blocked()
    } catch {
      blocked()
    }

    return () => {
      active = false
      video.pause()
    }
  }, [activeIndex, currentVideoUrl])

  // 仅在当前页可以切换时开始一次完整的轮播计时。
  useEffect(() => {
    if (!autoPlay || slideCount <= 1 || (currentVideoUrl && !activeVideoResult)) return
    const timer = setTimeout(() => {
      const video = activeVideoRef.current
      if (video && !video.error && ((!video.paused && !video.ended) || video.seeking)) return
      setVideoResult(null)
      setCurrentIndex((activeIndex + 1) % slideCount)
    }, interval || 5000)
    return () => clearTimeout(timer)
  }, [activeIndex, activeVideoResult, autoPlay, currentVideoUrl, interval, slideCount])

  // 占位态
  if (slideCount === 0) {
    return (
      <div className={containerClass}>
        <div className="relative overflow-hidden bg-theme-surfaceAlt banner-carousel-preview">
          <div className="relative w-full h-96 flex items-center justify-center" style={{ height }}>
            <div className="text-center text-theme-text">
              <div className="text-5xl mb-4">🖼️</div>
              <h3 className="text-2xl font-bold mb-2">横幅轮播图</h3>
              <p className="text-lg text-theme-textSecondary">支持图片和视频的轮播组件</p>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // 使用带 RGB 通道的主题色。普通 CSS 变量无法生成 Tailwind 的半透明底色。
  const dark = currentSlide?.overlayTheme === 'dark'
  const arrowCls = dark ? styles.darkArrow
    : 'bg-theme-surface/90 text-theme-textPrimary hover:bg-theme-textPrimary hover:text-theme-surface'
  const dotCls = dark ? styles.darkDot : 'bg-theme-textPrimary/50 hover:bg-theme-textPrimary/70'
  const dotActiveCls = dark ? styles.darkDot : 'bg-theme-textPrimary'

  return (
    <div className={containerClass}>
      <div
        className={`relative overflow-hidden bg-color-background banner-carousel-preview ${styles.frame}`}
        style={height ? { '--banner-height': `${height}px` } as React.CSSProperties : undefined}
      >
        {/* 固定高度为下限。常规文案沿用轨道等高布局，兼顾移动端的长译文。 */}
        <div className="relative w-full banner-slide-container">
          <div
            className="flex w-full transition-transform duration-500 ease-in-out motion-reduce:transition-none"
            style={{ transform: `translateX(-${activeIndex * 100}%)` }}
          >
            {slides.map((slide, index) => {
              const isActive = index === activeIndex
              const isVideo = slide.mediaType === 'video'
              const videoUrl = isVideo ? slide.videoUrl?.trim() : undefined
              const finishVideo = (event: React.SyntheticEvent<HTMLVideoElement>) => {
                if (videoUrl && event.currentTarget.paused && !event.currentTarget.error) {
                  setVideoResult({ index, url: videoUrl, failed: false })
                }
              }

              return (
                <div
                  key={isVideo ? `video-${index}-${videoUrl}` : `image-${index}-${slide.image}`}
                  aria-hidden={!isActive}
                  className={`relative overflow-hidden w-full flex-shrink-0 ${isVideo ? '' : styles.photo} ${useAutoHeight ? '' : 'grid grid-cols-1 min-h-[clamp(20rem,96vw,24rem)] md:min-h-[480px]'}`}
                  style={{ minHeight: height }}
                >
                  {isVideo ? (
                    <div className={`relative w-full bg-theme-surfaceAlt ${useAutoHeight ? 'aspect-video' : 'h-full'}`}>
                      {isActive && videoUrl && (
                        <video
                          ref={activeVideoRef}
                          className="absolute inset-0 block h-full w-full object-contain"
                          src={videoUrl}
                          aria-label={slide.title || '横幅视频'}
                          controls
                          muted
                          playsInline
                          preload="none"
                          onPlay={() => setVideoResult(null)}
                          onSeeking={() => setVideoResult(null)}
                          onSeeked={finishVideo}
                          onPause={finishVideo}
                          onEnded={() => setVideoResult({ index, url: videoUrl, failed: false })}
                          onError={() => setVideoResult({ index, url: videoUrl, failed: true })}
                        />
                      )}
                      {isActive && (!videoUrl || activeVideoResult?.failed) && (
                        <p className="pointer-events-none absolute inset-x-0 top-4 text-center text-sm text-theme-textPrimary bg-theme-surface" role="status">
                          {videoUrl ? '视频无法播放' : '请选择视频'}
                        </p>
                      )}
                    </div>
                  ) : renderImage(slide, index)}

                  <BannerCaption
                    slide={slide}
                    isActive={isActive}
                    isVideo={isVideo}
                    autoHeight={useAutoHeight}
                    titleInk={titleColorMode === 'custom' ? customTitleColor : undefined}
                    subtitleInk={subtitleColorMode === 'custom' ? customSubtitleColor : undefined}
                    actionInk={buttonColorMode === 'custom' ? customButtonColor : undefined}
                  />
                </div>
              )
            })}
          </div>
        </div>

        <div className={isVideoSlide ? 'contents' : styles.mediaBounds}>
          {interactive && showIndicators && slideCount > 1 && (
            <div
              aria-hidden={isVideoSlide}
              className={`absolute bottom-4 left-1/2 transform -translate-x-1/2 flex space-x-2 z-20 banner-indicators transition-opacity duration-300 motion-reduce:transition-none ${
                isVideoSlide ? 'pointer-events-none opacity-0' : 'opacity-100'
              }`}
            >
              {slides.map((_, index) => (
                <button
                  key={index}
                  type="button"
                  onClick={() => goTo(index)}
                  disabled={isVideoSlide}
                  className={`w-3 h-3 rounded-full border border-theme-surface/80 transition-all duration-300 ${
                    index === activeIndex ? `${dotActiveCls} w-6` : dotCls
                  }`}
                  aria-label={`切换到第${index + 1}张幻灯片`}
                  aria-current={index === activeIndex ? 'true' : undefined}
                />
              ))}
            </div>
          )}

          {interactive && showArrows && slideCount > 1 && (
            <>
              <button
                type="button"
                onClick={goPrev}
                className={`absolute left-3 md:left-4 top-1/2 transform -translate-y-1/2 ${arrowCls} p-2 rounded-full shadow-sm transition-colors z-20 banner-arrow banner-arrow-left`}
                aria-label="上一张"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" /></svg>
              </button>
              <button
                type="button"
                onClick={goNext}
                className={`absolute right-3 md:right-4 top-1/2 transform -translate-y-1/2 ${arrowCls} p-2 rounded-full shadow-sm transition-colors z-20 banner-arrow banner-arrow-right`}
                aria-label="下一张"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" /></svg>
              </button>
            </>
          )}
        </div>
      </div>

      {(title || subtitle) && (
        <div className="p-4 bg-color-surface banner-info-container">
          <div className="text-center">
            {title && (
              <h3
                className="font-bold text-text-primary mb-1 banner-info-title"
                style={titleColorMode === 'custom' && customTitleColor ? { color: ink.text(customTitleColor) } : undefined}
              >
                {title}
              </h3>
            )}
            {subtitle && (
              <p
                className="text-sm text-text-secondary banner-info-subtitle"
                style={subtitleColorMode === 'custom' && customSubtitleColor ? { color: ink.text(customSubtitleColor) } : undefined}
              >
                {subtitle}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

// 横幅轮播图实际组件（已发布页）
export const BannerCarousel: React.FC<{ component: TemplateComponent }> = ({ component }) => {
  const {
    title,
    subtitle,
    slides = [],
    autoPlay = true,
    interval = 5000,
    showIndicators = true,
    showArrows = true,
    widthOption = 'full',
    backgroundColorOption = 'default',
    imageHeightMode = 'fixed',
    titleColorMode = 'default',
    customTitleColor = '',
    subtitleColorMode = 'default',
    customSubtitleColor = '',
    buttonColorMode = 'default',
    customButtonColor = ''
  } = component.props
  const ink = useContentInk()
  const containerClass = `${widthOption === 'standard' ? 'max-w-screen-2xl mx-auto' : 'w-full'} ${
    backgroundColorOption === 'transparent' ? '' : 'bg-color-surface'
  }`

  const BannerCarouselComponent = require('@/components/BannerCarousel').default

  return (
    <div className={containerClass}>
      <BannerCarouselComponent
        slides={slides}
        autoPlay={autoPlay}
        interval={interval}
        showIndicators={showIndicators}
        showArrows={showArrows}
        imageHeightMode={imageHeightMode}
        bannerHeight={component.props.bannerHeight}
        titleColorMode={titleColorMode}
        customTitleColor={customTitleColor}
        subtitleColorMode={subtitleColorMode}
        customSubtitleColor={customSubtitleColor}
        buttonColorMode={buttonColorMode}
        customButtonColor={customButtonColor}
        className="overflow-hidden"
      />

      {/* 仅保留标题与副标题信息 */}
      {(title || subtitle) && (
        <div className="p-4 bg-color-surface banner-info-container">
          <div className="text-center">
            {title && (
              <h3
                className="font-bold text-text-primary mb-1 banner-info-title"
                style={titleColorMode === 'custom' && customTitleColor ? { color: ink.text(customTitleColor) } : undefined}
              >
                {title}
              </h3>
            )}
            {subtitle && (
              <p
                className="text-sm text-text-secondary banner-info-subtitle"
                style={subtitleColorMode === 'custom' && customSubtitleColor ? { color: ink.text(customSubtitleColor) } : undefined}
              >
                {subtitle}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
