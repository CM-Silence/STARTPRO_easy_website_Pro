import React, { useEffect, useRef } from 'react'
import { EASINGS, grabMotionSettings, revealTransform, type MotionSettings } from '@/styles/motion-presets'
import { parallaxProps } from './Parallax'

export type RevealAs = 'div' | 'section' | 'article' | 'li' | 'span' | 'figure'

interface RevealProps {
  config?: Partial<MotionSettings>
  staggerDelay?: number
  as?: RevealAs
  className?: string
  forceStatic?: boolean // 编辑器画布等滚动容器内保持静止，避免预览隐藏
  style?: React.CSSProperties
  children: React.ReactNode
}

export function Reveal({
  config,
  staggerDelay = 0,
  as: Tag = 'div',
  className,
  forceStatic = false,
  style,
  children
}: RevealProps) {
  const ref = useRef<HTMLElement | null>(null)
  const { reveal, parallax, parallaxSpeed, direction, distance, delay, duration, ease, once } = grabMotionSettings({ motion: config })
  const enabled = reveal && !forceStatic

  useEffect(() => {
    const node = ref.current
    if (!enabled || !node?.animate || !window.IntersectionObserver || !window.matchMedia) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (reduced.matches) return
    let initial = true
    let animation: Animation | undefined
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        // 首屏直接保留 SSR 内容。只有从屏外进入时才播放，避免重挂载图片和 iframe。
        if (entry.isIntersecting) {
          if (!initial && !reduced.matches) {
            animation?.cancel()
            animation = node.animate([
              { opacity: 0, transform: revealTransform(direction, distance) },
              { opacity: 1, transform: 'none' }
            ], {
              duration: Math.max(0, duration * 1000),
              delay: (delay + staggerDelay) * 1000,
              easing: `cubic-bezier(${EASINGS[ease] || EASINGS.easeOut})`,
              fill: 'backwards'
            })
          }
          if (once) observer.disconnect()
        }
        initial = false
      }
    })
    observer.observe(node)
    return () => {
      observer.disconnect()
      animation?.cancel()
    }
  }, [enabled, Tag, direction, distance, delay, duration, ease, once, staggerDelay])

  const props = parallaxProps({ className, style, speed: enabled && parallax ? parallaxSpeed : 0 })
  return <Tag ref={(node: HTMLElement | null) => { ref.current = node }} {...props}>{children}</Tag>
}

export default Reveal
