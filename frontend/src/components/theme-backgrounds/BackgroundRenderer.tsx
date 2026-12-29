import { memo, useEffect, useRef } from 'react'
import type { ThemeBackgroundEffect } from '@/styles/themes'
import StarfieldBackground from './StarfieldBackground'
import GradientBackground from './GradientBackground'
import PatternBackground from './PatternBackground'
import MeshBackground from './MeshBackground'
import GridBackground from './GridBackground'
import styles from './Background.module.css'

interface BackgroundRendererProps {
  effect?: ThemeBackgroundEffect
  preview?: boolean
}

// 外层使用 isolate 建立堆叠上下文。长页面固定在视窗内，编辑器与局部预览只占父容器。
function BackgroundRenderer({ effect, preview = false }: BackgroundRendererProps) {
  const canvas = useRef<HTMLDivElement>(null)
  const active = !!effect
  useEffect(() => {
    const node = canvas.current
    if (!node) return
    let visible = true
    const sync = () => {
      if (document.hidden || !visible) node.setAttribute('data-paused', '')
      else node.removeAttribute('data-paused')
    }
    const observer = preview && window.IntersectionObserver
      ? new IntersectionObserver(([entry]) => {
          visible = entry.isIntersecting
          sync()
        })
      : undefined
    observer?.observe(node)
    document.addEventListener('visibilitychange', sync)
    sync()
    return () => {
      observer?.disconnect()
      document.removeEventListener('visibilitychange', sync)
    }
  }, [preview, active])

  if (!effect) return null
  return (
    <div
      ref={canvas}
      aria-hidden="true"
      data-background={effect.type}
      className={`${styles.canvas} ${preview ? styles.preview : ''}`}
      style={{ backgroundColor: effect.type === 'pattern' ? effect.backgroundColor : effect.baseColor }}
    >
      {effect.type === 'starfield' && <StarfieldBackground config={effect} />}
      {effect.type === 'gradient' && <GradientBackground config={effect} />}
      {effect.type === 'pattern' && <PatternBackground config={effect} />}
      {effect.type === 'mesh' && <MeshBackground config={effect} />}
      {effect.type === 'grid' && <GridBackground config={effect} />}
    </div>
  )
}

export default memo(BackgroundRenderer)
