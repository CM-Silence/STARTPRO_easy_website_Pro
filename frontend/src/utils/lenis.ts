import Lenis from 'lenis'

/**
 * Lenis 平滑滚动单例（公开页专用）。
 * - 平滑的是真实滚动条位置，因此 whileInView / 返回顶部 / 锚点等现有滚动消费方全部兼容。
 * - 模块级单例，避免路由切换时叠加多个实例。
 */
let instance: Lenis | null = null
let rafId = 0
let lastFrame = 0
let elapsed = 0

// Lenis 按相邻两次 raf 的时间差推进，唤醒时只计入实际的滚动时间。
function advanceScroll(time: number) {
  rafId = 0
  if (!instance?.isSmooth) return
  elapsed += Math.min(60, Math.max(0, time - lastFrame))
  lastFrame = time
  instance.raf(elapsed)
  if (instance.isSmooth) rafId = requestAnimationFrame(advanceScroll)
}

function scheduleScroll() {
  if (rafId) return
  lastFrame = performance.now()
  rafId = requestAnimationFrame(advanceScroll)
}

export function getLenis(): Lenis | null {
  return instance
}

/** 顺滑回到顶部（优先走 Lenis，否则回退原生 smooth） */
export function scrollToTop() {
  if (instance) {
    instance.scrollTo(0)
    scheduleScroll()
  } else {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reduced || !('scrollBehavior' in document.documentElement.style)) window.scrollTo(0, 0)
    else window.scrollTo({ top: 0, behavior: 'smooth' })
  }
}

export interface SmoothScrollOptions {
  duration?: number
  easing?: (t: number) => number
}

/** 创建并挂载 Lenis（会自动销毁旧的，避免叠加） */
export function createLenis(opts: SmoothScrollOptions = {}) {
  destroyLenis()
  // Lenis 在构造时就会监听尺寸，在滚轮事件中依赖 composedPath 和对象式 scrollTo。
  if (typeof window === 'undefined' || typeof ResizeObserver !== 'function' ||
    !window.matchMedia || !window.requestAnimationFrame || !Event.prototype.composedPath ||
    !('scrollBehavior' in document.documentElement.style)) return null

  instance = new Lenis({
    duration: opts.duration ?? 0.9,
    easing: opts.easing ?? ((t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t))),
    smoothWheel: true,
    touchMultiplier: 1.4
  })

  // 触摸滚动交给浏览器，空闲时不占用动画帧。
  instance.on('virtual-scroll', ({ event }) => {
    if (event.type === 'wheel' && !instance?.isStopped) scheduleScroll()
  })
  return instance
}

export function destroyLenis() {
  if (rafId) cancelAnimationFrame(rafId)
  rafId = 0
  elapsed = 0
  if (instance) {
    instance.destroy()
    instance = null
  }
}
