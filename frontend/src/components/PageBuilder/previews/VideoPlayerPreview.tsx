import React, { useEffect, useRef } from 'react'
import { TemplateComponent } from '@/types/templates'

export const VideoPlayerPreview: React.FC<{ component: TemplateComponent }> = ({ component }) => {
  const {
    title,
    description,
    videoUrl,
    poster,
    autoPlay = false,
    loop = false,
    muted = true,
    controls = true,
    widthOption = 'full',
    backgroundColorOption = 'default'
  } = component.props || {}

  const player = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    const video = player.current
    if (!video || !videoUrl || poster || autoPlay === true) return
    // 无封面时仅在接近视口后读取首帧。原生控件随时都能直接触发播放。
    if (!window.IntersectionObserver) {
      video.preload = 'metadata'
      return
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      video.preload = 'metadata'
      observer.disconnect()
    }, { rootMargin: '128px 0px' })
    observer.observe(video)
    return () => observer.disconnect()
  }, [videoUrl, poster, autoPlay])

  const containerClass = widthOption === 'standard' ? 'max-w-5xl mx-auto' : 'w-full'
  const shellClass =
    backgroundColorOption === 'transparent'
      ? 'overflow-hidden'
      : 'overflow-hidden bg-theme-surface shadow-lg'
  const metaClass =
    backgroundColorOption === 'transparent'
      ? 'p-4'
      : 'p-4 bg-theme-surfaceAlt'

  const renderVideo = () => {
    if (!videoUrl) {
      return (
        <div className="aspect-video w-full bg-theme-surfaceAlt text-theme-textSecondary flex flex-col items-center justify-center gap-2">
          <div className="text-4xl">🎞️</div>
          <p className="text-sm">请选择要播放的视频</p>
        </div>
      )
    }

    return (
      <video
        key={videoUrl}
        ref={player}
        preload={autoPlay === true ? 'auto' : 'none'}
        className="block w-full aspect-video bg-theme-surfaceAlt"
        src={videoUrl}
        poster={poster || undefined}
        controls={controls !== false}
        autoPlay={autoPlay === true}
        loop={loop === true}
        muted={muted !== false || autoPlay === true}
        playsInline
      >
        Your browser does not support video playback.
      </video>
    )
  }

  return (
    <div className={containerClass}>
      <div className={shellClass}>
        {renderVideo()}

        {(title || description) && (
          <div className={`${metaClass} space-y-1`}>
            {title && <h4 className="text-lg font-semibold text-theme-textPrimary">{title}</h4>}
            {description && <p className="text-sm text-theme-textSecondary leading-relaxed">{description}</p>}
          </div>
        )}
      </div>
    </div>
  )
}
