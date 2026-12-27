/** 主题只持有不透明的 sRGB 色值。透明度在最终图层上合成。 */
type RGB = [number, number, number]

function channels(value: string): RGB | undefined {
  const s = String(value || '').trim()
  const hex = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(s)
  if (hex) {
    const h = hex[1].length === 3 ? hex[1].replace(/./g, '$&$&') : hex[1]
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4), 16)]
  }
  const rgb = /^rgb\(\s*(\d{1,3})[,\s]+(\d{1,3})[,\s]+(\d{1,3})\s*\)$/i.exec(s)
  if (rgb && rgb.slice(1).every(part => Number(part) <= 255)) {
    return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])]
  }
}

const toHex = (rgb: number[]) => '#' + rgb.map(n =>
  Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0')
).join('')

export function normalizeColor(value: string | undefined, fallback: string) {
  const rgb = value && channels(value)
  return rgb ? toHex(rgb) : fallback
}

export function rgbChannels(value: string) {
  return channels(value)?.join(', ')
}

export function mixColors(a: string, b: string, amount: number) {
  const from = channels(a)
  const to = channels(b)
  if (!from || !to) return a
  const t = Math.min(1, Math.max(0, amount))
  return toHex(from.map((c, i) => c + (to[i] - c) * t))
}

export function saturate(color: string, amount: number) {
  const rgb = channels(color)
  if (!rgb || amount === 1) return color
  const gray = rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722
  return toHex(rgb.map(channel => gray + (channel - gray) * amount))
}

// WCAG 相对亮度使用线性化后的分量，直接对 8 位通道加权会误判蓝色和中间色。
const linear = Array.from({ length: 256 }, (_, index) => {
  const c = index / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
})

export function luminance(color: string) {
  const [r, g, b] = channels(color) || [0, 0, 0]
  return linear[r] * 0.2126 + linear[g] * 0.7152 + linear[b] * 0.0722
}

const ratio = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)

export function contrastRatio(a: string, b: string) {
  return ratio(luminance(a), luminance(b))
}

export function getContrastColor(background: string) {
  const l = luminance(background)
  if (ratio(1, l) >= ratio(0, l)) return '#ffffff'
  return ratio(luminance('#07121e'), l) >= 4.5 ? '#07121e' : '#000000'
}

/** 取所有承载面的最差对比度，仅在不足时向同方向的黑/白端点校正。 */
export function ensureContrast(color: string, background: string | string[], min = 4.5): string {
  const levels = (Array.isArray(background) ? background : [background]).map(luminance)
  const score = (value: string) => {
    const y = luminance(value)
    return Math.min(...levels.map(x => ratio(x, y)))
  }
  const end = score('#ffffff') > score('#000000') ? '#ffffff' : '#000000'
  const start = normalizeColor(color, end)
  if (score(start) >= min) return start
  if (score(end) < min) return end
  let lo = 0
  let hi = 1
  for (let i = 0; i < 11; i++) {
    const t = (lo + hi) / 2
    if (score(mixColors(start, end, t)) < min) lo = t
    else hi = t
  }
  return mixColors(start, end, hi)
}
