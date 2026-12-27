import React, { useState, useEffect, useRef, useCallback } from 'react'
import { useBannerImages } from './PageBuilder/previews/useBannerImages'
import { BannerCaption } from './PageBuilder/previews/BannerCaption'
import { resolveBannerHeight } from '@/lib/bannerHeight'

interface Slide {
  image: string
  title: string
  description: string
  buttonText: string
  buttonLink: string
  overlayPosition: 'top-left' | 'top-center' | 'top-right' | 'center-left' | 'center' | 'center-right' | 'bottom-left' | 'bottom-center' | 'bottom-right'
  titleColor?: string
  descriptionColor?: string
  buttonTextColor?: string
}

interface BannerCarouselProps {
  slides: Slide[]
  autoPlay?: boolean
  interval?: number
  showIndicators?: boolean
  showArrows?: boolean
  imageHeightMode?: 'fixed' | 'auto' | 'custom'
  bannerHeight?: number
  className?: string
  titleColorMode?: 'default' | 'custom'
  customTitleColor?: string
  subtitleColorMode?: 'default' | 'custom'
  customSubtitleColor?: string
  buttonColorMode?: 'default' | 'custom'
  customButtonColor?: string
}

const BannerCarousel: React.FC<BannerCarouselProps> = ({
  slides = [],
  autoPlay = true,
  interval = 5000,
  showIndicators = true,
  showArrows = true,
  imageHeightMode = 'fixed',
  bannerHeight,
  className = '',
  titleColorMode = 'default',
  customTitleColor = '',
  subtitleColorMode = 'default',
  customSubtitleColor = '',
  buttonColorMode = 'default',
  customButtonColor = ''
}) => {
  const [currentIndex, setCurrentIndex] = useState(0)
  const intervalRef = useRef<NodeJS.Timeout | null>(null)
  const carouselRef = useRef<HTMLDivElement>(null)
  const goToNextSlideRef = useRef<() => void>(() => {})
  const useAutoHeight = imageHeightMode === 'auto'
  const renderImage = useBannerImages(slides, currentIndex, useAutoHeight)
  const height = imageHeightMode === 'custom' ? resolveBannerHeight(bannerHeight) : undefined

  // 切换到指定幻灯片
  const goToSlide = useCallback((index: number) => {
    setCurrentIndex(index)
  }, [])

  // 切换到下一张幻灯片
  const goToNextSlide = useCallback(() => {
    setCurrentIndex((prevIndex) => (prevIndex + 1) % slides.length)
  }, [slides.length])

  // 切换到上一张幻灯片
  const goToPrevSlide = useCallback(() => {
    setCurrentIndex((prevIndex) => (prevIndex - 1 + slides.length) % slides.length)
  }, [slides.length])

  // 保持 ref 与 goToNextSlide 同步，供 interval 使用
  goToNextSlideRef.current = goToNextSlide

  // 开始自动播放
  const startAutoPlay = useCallback(() => {
    if (autoPlay && slides.length > 1) {
      if (intervalRef.current) {
        clearInterval(intervalRef.current)
      }
      intervalRef.current = setInterval(() => {
        goToNextSlideRef.current()
      }, interval)
    }
  }, [autoPlay, slides.length, interval])

  // 停止自动播放
  const stopAutoPlay = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current)
      intervalRef.current = null
    }
  }, [])

  // 初始化和清理
  useEffect(() => {
    startAutoPlay()

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current)
        intervalRef.current = null
      }
    }
  }, [startAutoPlay])

  // 鼠标悬停时暂停自动播放
  const handleMouseEnter = () => {
    stopAutoPlay()
  }

  const handleMouseLeave = () => {
    startAutoPlay()
  }

  if (slides.length === 0) {
    return (
      <div className={`relative w-full h-96 bg-theme-surfaceAlt overflow-hidden ${className}`} style={{ height }}>
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="text-center">
            <div className="text-4xl mb-4">🖼️</div>
            <p className="text-theme-textSecondary">暂无幻灯片内容</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div 
      ref={carouselRef}
      className={`relative w-full overflow-hidden ${className}`}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      {/* 与页面编辑器共享图片加载策略及自适应标题高度。 */}
      <div
        className="relative w-full transition-transform duration-500 ease-in-out motion-reduce:transition-none"
        style={{ transform: `translateX(-${currentIndex * 100}%)` }}
      >
        <div className="flex w-full">
          {slides.map((slide, index) => (
            <div
              key={slide.image ? `${slide.image}-${index}` : index}
              aria-hidden={currentIndex !== index}
              className={`relative overflow-hidden w-full flex-shrink-0 ${useAutoHeight ? '' : 'grid grid-cols-1 min-h-[clamp(20rem,96vw,24rem)] md:min-h-[500px]'}`}
              style={{ minHeight: height }}
            >
              {renderImage(slide, index)}
              <BannerCaption
                slide={slide}
                isActive={currentIndex === index}
                autoHeight={useAutoHeight}
                titleInk={titleColorMode === 'custom' ? customTitleColor : undefined}
                subtitleInk={subtitleColorMode === 'custom' ? customSubtitleColor : undefined}
                actionInk={buttonColorMode === 'custom' ? customButtonColor : undefined}
              />
            </div>
          ))}
        </div>
      </div>

      {/* 导航箭头 */}
      {showArrows && slides.length > 1 && (
        <>
          <button
            onClick={goToPrevSlide}
            className="absolute left-4 top-1/2 transform -translate-y-1/2 bg-black bg-opacity-30 hover:bg-opacity-50 text-white p-3 rounded-full transition-all duration-300 z-20"
            aria-label="上一张"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <button
            onClick={goToNextSlide}
            className="absolute right-4 top-1/2 transform -translate-y-1/2 bg-black bg-opacity-30 hover:bg-opacity-50 text-white p-3 rounded-full transition-all duration-300 z-20"
            aria-label="下一张"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </>
      )}

      {/* 指示器 */}
      {showIndicators && slides.length > 1 && (
        <div className="absolute bottom-6 left-1/2 transform -translate-x-1/2 flex space-x-2 z-20">
          {slides.map((_, index) => (
            <button
              key={index}
              onClick={() => goToSlide(index)}
              className={`w-3 h-3 rounded-full transition-all duration-300 ${
                index === currentIndex 
                  ? 'bg-white w-6' 
                  : 'bg-white bg-opacity-50 hover:bg-opacity-75'
              }`}
              aria-label={`切换到第${index + 1}张幻灯片`}
            />
          ))}
        </div>
      )}
    </div>
  )
}

export default BannerCarousel
