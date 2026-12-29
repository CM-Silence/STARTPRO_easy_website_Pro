import { useEffect, useLayoutEffect, type RefObject } from 'react'
import { getLenis } from '@/utils/lenis'
import { matchesMaxWidth, onWidthChange } from '@/utils/browser'

export const MOBILE_MENU_WIDTH = 1119
export const useClientLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

// 移动菜单由浏览器原生滚动。暂停页面惯性，关闭时只恢复本次打开前的状态。
export function useMenuScroll(
  panel: RefObject<HTMLElement>,
  open: boolean | string | undefined,
  close: () => void,
  kind: 'navigation' | 'language' | 'dropdown'
) {
  useClientLayoutEffect(() => {
    const element = panel.current
    if (!open || !element) return

    const unsubscribe = onWidthChange(MOBILE_MENU_WIDTH, close)
    const lock = kind === 'navigation' || (kind === 'language' && matchesMaxWidth(MOBILE_MENU_WIDTH))

    const root = document.documentElement
    const overflow = root.style.overflowY
    const gutter = root.style.scrollbarGutter
    const lenis = lock ? getLenis() : null
    const pause = lenis && !lenis.isStopped
    if (pause) lenis.stop()
    if (lock) {
      // 保留常驻滚动条的占位，否则桌面折叠菜单会在临界宽度因页面变宽而自行关闭。
      if (window.innerWidth > root.clientWidth) root.style.scrollbarGutter = 'stable'
      root.style.overflowY = 'hidden'
    }

    // Safari 地址栏收放时，可见区域与布局视口可能不同。
    const viewport = window.visualViewport
    const measure = () => {
      const bottom = viewport ? viewport.height + viewport.offsetTop : window.innerHeight
      const top = element.getBoundingClientRect().top
      // 长译文会使靠近边缘的下拉面板越界，按触发按钮的位置限制面板的左右边界。
      const wrapper = kind !== 'navigation' && element.parentElement
      if (wrapper && wrapper.parentElement) {
        const anchor = wrapper.parentElement.getBoundingClientRect()
        const width = wrapper.offsetWidth
        const start = (viewport?.offsetLeft ?? 0) - anchor.left
        const end = start + (viewport?.width ?? root.clientWidth) - width
        const target = kind === 'language' ? anchor.width - width : 0
        wrapper.style.left = window.CSS?.supports?.('left', 'clamp(0px, 1px, 2px)')
          ? `clamp(${start}px + var(--edge-left, 12px), ${target}px, ${end}px - var(--edge-right, 12px))`
          : `${Math.max(start + 12, Math.min(target, end - 12))}px`
      }
      element.style.setProperty('--menu-space', `${Math.floor(bottom - top)}px`)
    }
    measure()
    window.addEventListener('resize', measure)
    viewport?.addEventListener('resize', measure)
    viewport?.addEventListener('scroll', measure)
    return () => {
      unsubscribe()
      window.removeEventListener('resize', measure)
      viewport?.removeEventListener('resize', measure)
      viewport?.removeEventListener('scroll', measure)
      if (lock) {
        root.style.overflowY = overflow
        root.style.scrollbarGutter = gutter
      }
      if (pause && lenis === getLenis()) lenis.start()
    }
  }, [panel, open, close, kind])
}
