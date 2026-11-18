import React, { useEffect, useState, useRef } from "react"
import { TemplateComponent } from "@/types/templates"

const getOverlayPositionClass = (
  position?: 'top-left' | 'top-center' | 'top-right' | 'center-left' | 'center' | 'center-right' | 'bottom-left' | 'bottom-center' | 'bottom-right'
) => {
  switch (position) {
    case 'top-left':
      return 'top-6 left-6 md:top-10 md:left-10'
    case 'top-center':
      return 'top-6 left-1/2 -translate-x-1/2'
    case 'top-right':
      return 'top-6 right-6 md:top-10 md:right-10'
    case 'center-left':
      return 'top-1/2 left-6 md:left-10 -translate-y-1/2'
    case 'center-right':
      return 'top-1/2 right-6 md:right-10 -translate-y-1/2'
    case 'bottom-left':
      return 'bottom-6 left-6 md:bottom-10 md:left-10'
    case 'bottom-center':
      return 'bottom-6 left-1/2 -translate-x-1/2'
    case 'bottom-right':
      return 'bottom-6 right-6 md:bottom-10 md:right-10'
    default:
      return 'top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2'
  }
}

interface BannerSlide {
  mediaType?: 'image' | 'video'
  image?: string
  videoUrl?: string
  title?: string
  description?: string
  buttonText?: string
  buttonLink?: string
  overlayPosition?: Parameters<typeof getOverlayPositionClass>[0]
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
  const slides: BannerSlide[] = configuredSlides

  const containerClass = `${widthOption === 'standard' ? 'max-w-screen-2xl mx-auto' : 'w-full'} ${
    backgroundColorOption === 'transparent' ? '' : 'bg-color-surface'
  }`

  const [currentIndex, setCurrentIndex] = useState(0)
  const [allImagesLoaded, setAllImagesLoaded] = useState(false)
  const [videoResult, setVideoResult] = useState<VideoResult | null>(null)
  const activeVideoRef = useRef<HTMLVideoElement>(null)
  const slideCount = slides.length
  const activeIndex = currentIndex < slideCount ? currentIndex : 0
  const currentSlide = slides[activeIndex]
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

  // 图片预加载
  useEffect(() => {
    setAllImagesLoaded(false)
    const imageUrls = slides.flatMap((slide) => slide.mediaType !== 'video' && slide.image ? [slide.image] : [])
    if (imageUrls.length === 0) {
      setAllImagesLoaded(true)
      return
    }
    let cancelled = false
    let loaded = 0
    imageUrls.forEach((src: string) => {
      const img = new Image()
      img.onload = img.onerror = () => {
        loaded++
        if (loaded >= imageUrls.length && !cancelled) {
          setAllImagesLoaded(true)
        }
      }
      img.src = src
    })
    return () => { cancelled = true }
  }, [slides])

  // 每次进入视频页时尝试静音播放。若浏览器拦截，仍可用原生控件手动播放。
  useEffect(() => {
    setVideoResult(null)
    const video = activeVideoRef.current
    if (!currentVideoUrl || !video) return
    let active = true
    video.muted = true
    video.play().catch(() => {
      if (active && activeVideoRef.current === video && video.paused) {
        setVideoResult({ index: activeIndex, url: currentVideoUrl, failed: Boolean(video.error) })
      }
    })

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
        <div className="relative overflow-hidden bg-gray-200 dark:bg-gray-700 banner-carousel-preview">
          <div className="relative w-full h-96 flex items-center justify-center">
            <div className="text-center text-white">
              <div className="text-5xl mb-4">🖼️</div>
              <h3 className="text-2xl font-bold mb-2">横幅轮播图</h3>
              <p className="text-lg opacity-90">支持图片和视频的轮播组件</p>
            </div>
          </div>
        </div>
      </div>
    )
  }

  const useAutoHeight = imageHeightMode === 'auto'

  // 控件亮暗色：跟随当前幻灯片的 overlayTheme（亮=深色控件，暗=浅色控件）
  const overlayTheme = currentSlide?.overlayTheme === 'dark' ? 'dark' : 'light'
  const arrowCls =
    overlayTheme === 'dark'
      ? 'bg-black/40 text-white hover:bg-white hover:text-[var(--color-text-primary)]'
      : 'bg-color-surface/70 text-text-primary hover:bg-text-primary hover:text-white'
  const dotCls =
    overlayTheme === 'dark' ? 'bg-white/60 hover:bg-white' : 'bg-text-primary/50 hover:bg-text-primary/70'
  const dotActiveCls = overlayTheme === 'dark' ? 'bg-white' : 'bg-text-primary'

  return (
    <div className={containerClass}>
      <div className="relative overflow-hidden bg-color-background banner-carousel-preview">
        {/* 滑动容器 - 渲染全部幻灯片 */}
        <div
          className={`relative w-full ${useAutoHeight ? '' : 'h-96 md:h-[480px]'} banner-slide-container`}
        >
          <div
            className={`flex w-full ${useAutoHeight ? '' : 'h-full'} transition-transform duration-500 ease-in-out will-change-transform`}
            style={{
              transform: `translateX(-${activeIndex * 100}%)`,
              opacity: isVideoSlide || allImagesLoaded ? 1 : 0,
              transition: 'transform 500ms ease-in-out, opacity 300ms ease-in-out'
            }}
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
                  className={`relative w-full flex-shrink-0 ${useAutoHeight ? '' : 'h-full'}`}
                >
                  {isVideo ? (
                    <div className={`relative w-full bg-black ${useAutoHeight ? 'aspect-video' : 'h-full'}`}>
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
                        <p className="pointer-events-none absolute inset-x-0 top-4 text-center text-sm text-white" role="status">
                          {videoUrl ? '视频无法播放' : '请选择视频'}
                        </p>
                      )}
                    </div>
                  ) : useAutoHeight && slide.image ? (
                    <>
                      <img
                        src={slide.image}
                        alt={slide.title || 'banner'}
                        className="w-full h-auto block"
                        onError={(e) => {
                          const target = e.target as HTMLImageElement
                          target.style.display = 'none'
                        }}
                      />
                      <div className="absolute inset-0 bg-black/25" />
                    </>
                  ) : (
                    <div className="absolute inset-0">
                      {slide.image ? (
                        <img
                          src={slide.image}
                          alt={slide.title || 'banner'}
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            const target = e.target as HTMLImageElement
                            target.style.display = 'none'
                          }}
                        />
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-primary/70 to-secondary/70 flex items-center justify-center">
                          <div className="text-5xl opacity-50">???</div>
                        </div>
                      )}
                      <div className="absolute inset-0 bg-black/25" />
                    </div>
                  )}

                  {(slide.title || slide.description || slide.buttonText) && (
                    <div className={`pointer-events-none absolute inset-x-0 top-0 z-10 ${isVideo ? 'bottom-20 overflow-hidden' : 'bottom-0'}`}>
                      <div className={`absolute ${getOverlayPositionClass(slide.overlayPosition)} banner-slide-content-container px-4 md:px-6`}>
                        <div className="w-full sm:max-w-3xl bg-color-surface/70 backdrop-blur-sm rounded-xl p-4 md:p-6 lg:p-8 banner-slide-content">
                          {slide.title && (
                            <h2
                              className="text-xl md:text-2xl lg:text-3xl font-bold text-text-primary mb-3 md:mb-4 leading-tight banner-slide-title"
                              style={
                                slide.titleColor
                                  ? { color: slide.titleColor }
                                  : titleColorMode === 'custom' && customTitleColor
                                  ? { color: customTitleColor }
                                  : undefined
                              }
                            >
                              {slide.title}
                            </h2>
                          )}
                          {slide.description && (
                            <p
                              className="text-sm md:text-base lg:text-lg text-text-secondary mb-4 md:mb-6 opacity-90 banner-slide-description"
                              style={
                                slide.descriptionColor
                                  ? { color: slide.descriptionColor }
                                  : subtitleColorMode === 'custom' && customSubtitleColor
                                  ? { color: customSubtitleColor }
                                  : undefined
                              }
                            >
                              {slide.description}
                            </p>
                          )}
                          {slide.buttonText && (
                            <a
                              href={slide.buttonLink || '#'}
                            tabIndex={isActive ? undefined : -1}
                              className="pointer-events-auto inline-flex items-center gap-2 px-1 py-2 text-primary font-medium group/banner-btn transition-colors duration-300 hover:text-secondary banner-slide-button"
                              style={
                                slide.buttonTextColor
                                  ? { color: slide.buttonTextColor }
                                  : buttonColorMode === 'custom' && customButtonColor
                                  ? { color: customButtonColor }
                                  : undefined
                              }
                            >
                              <span>{slide.buttonText}</span>
                              <svg
                                className="w-4 h-4 flex-shrink-0 transition-transform duration-300 group-hover/banner-btn:translate-x-1.5"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                              >
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
                              </svg>
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>

          {showIndicators && slideCount > 1 && (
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
                  className={`w-3 h-3 rounded-full transition-all duration-300 ${
                    index === activeIndex ? `${dotActiveCls} w-6` : dotCls
                  }`}
                  aria-label={`切换到第${index + 1}张幻灯片`}
                  aria-current={index === activeIndex ? 'true' : undefined}
                />
              ))}
            </div>
          )}

          {showArrows && slideCount > 1 && (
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

      {(title || subtitle) && (
        <div className="p-4 bg-color-surface banner-info-container">
          <div className="text-center">
            {title && (
              <h3
                className="font-bold text-text-primary mb-1 banner-info-title"
                style={titleColorMode === 'custom' && customTitleColor ? { color: customTitleColor } : undefined}
              >
                {title}
              </h3>
            )}
            {subtitle && (
              <p
                className="text-sm text-text-secondary banner-info-subtitle"
                style={subtitleColorMode === 'custom' && customSubtitleColor ? { color: customSubtitleColor } : undefined}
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
                style={titleColorMode === 'custom' && customTitleColor ? { color: customTitleColor } : undefined}
              >
                {title}
              </h3>
            )}
            {subtitle && (
              <p
                className="text-sm text-text-secondary banner-info-subtitle"
                style={subtitleColorMode === 'custom' && customSubtitleColor ? { color: customSubtitleColor } : undefined}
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
