// Safari 13 及更早版本的 MediaQueryList 只有 addListener/removeListener。
export function matchesMaxWidth(width: number) {
  return window.matchMedia?.(`(max-width: ${width}px)`).matches ?? window.innerWidth <= width
}

export function onWidthChange(width: number, listener: (matches: boolean) => void) {
  const query = window.matchMedia?.(`(max-width: ${width}px)`)
  const change = () => listener(query?.matches ?? matchesMaxWidth(width))
  if (query?.addEventListener) {
    query.addEventListener('change', change)
    return () => query.removeEventListener('change', change)
  }
  if (query?.addListener) {
    query.addListener(change)
    return () => query.removeListener(change)
  }
  let previous = matchesMaxWidth(width)
  const resize = () => {
    const next = matchesMaxWidth(width)
    if (next !== previous) listener(next)
    previous = next
  }
  window.addEventListener('resize', resize)
  return () => window.removeEventListener('resize', resize)
}

// 旧 WebView 无法观察元素尺寸，至少在转屏、窗口缩放、图片和字体就绪时重测。
export function observeSize(elements: Element[], measure: () => void) {
  measure()
  if (typeof ResizeObserver === 'function') {
    const observer = new ResizeObserver(measure)
    elements.forEach(element => observer.observe(element))
    return () => observer.disconnect()
  }
  window.addEventListener('resize', measure)
  window.addEventListener('load', measure)
  document.fonts?.addEventListener?.('loadingdone', measure)
  return () => {
    window.removeEventListener('resize', measure)
    window.removeEventListener('load', measure)
    document.fonts?.removeEventListener?.('loadingdone', measure)
  }
}
