import { contrastRatio, ensureContrast, getContrastColor, luminance, mixColors, normalizeColor, rgbChannels, saturate } from './themeColors'
import type { CSSProperties } from 'react'

// 全局配色方案系统

// 主题颜色定义
export interface SemanticColors {
  panelBg: string
  panelBorder: string
  heroBg: string
  heroAccent: string
  ctaPrimaryBg: string
  ctaPrimaryText: string
  ctaSecondaryBorder: string
  tagBg: string
  tagText: string
  mutedBg: string
  dividerStrong: string
  highlight: string
}

export interface IntensitySettings {
  borderWeight: number
  shadowStep: number
  hoverScale: number
  accentGlow: number
}

export interface ThemeOverrides {
  accentSaturation: number
  panelBrightness: number
  borderRadiusScale: number
  shadowDepth: number
}

export interface CustomThemePalette {
  name?: string
  description?: string
  primary: string
  secondary: string
  accent: string
  background: string
  surface: string
  surfaceAlt: string
  border: string
  divider: string
  textPrimary: string
  textSecondary: string
  textMuted: string
  ctaPrimaryBg: string
  ctaPrimaryText: string
  heroBg: string
  heroAccent: string
  companyName?: string
}

export type ThemeBackgroundEffect =
  | {
      type: 'starfield'
      baseColor: string
      starColor: string
      glowColor?: string
      density?: number
    }
  | {
      type: 'gradient'
      colors: string[]
      angle?: number
      baseColor: string
    }
  | {
      type: 'pattern'
      backgroundColor: string
      patternColor: string
      secondaryColor?: string
      opacity?: number
    }
  | {
      type: 'mesh'
      baseColor: string
      colors: string[]
    }
  | {
      type: 'grid'
      baseColor: string
      lineColor: string
      glowColor: string
      size: number
    }

export type ThemeBackgroundChoice =
  | 'theme-default'
  | 'starfield'
  | 'gradient'
  | 'pattern'
  | 'mesh'
  | 'grid'

export interface ColorTheme {
  id: string
  name: string
  description: string
  preview: string
  colors: {
    primary: string
    secondary: string
    accent: string
    background: string
    surface: string
    text: {
      primary: string
      secondary: string
      muted: string
    }
    gradient: {
      primary: string
      secondary: string
      hero: string
    }
    status: {
      success: string
      warning: string
      error: string
      info: string
    }
    // 公司名称专用颜色，用于在不同背景下保持可读
    companyName?: string
  }
  neutral: {
    border: string
    divider: string
    surfaceAlt: string
  }
  semantic: SemanticColors
  intensity: IntensitySettings
  background: ThemeBackgroundEffect
  visual: {
    series: string[]
    grid: string
    tooltipBg: string
    tooltipText: string
    positive: string
    negative: string
  }
}

// 主题组件样式接口
export interface ThemeComponentStyles {
  [component: string]: {
    base?: React.CSSProperties
    [variant: string]: React.CSSProperties | undefined
  }
}

export const DEFAULT_THEME_OVERRIDES: ThemeOverrides = {
  accentSaturation: 1, panelBrightness: 1, borderRadiusScale: 1, shadowDepth: 1
}

export const CUSTOM_THEME_ID = 'custom'
export const DEFAULT_CUSTOM_THEME_PALETTE: CustomThemePalette = {
  name: '自定义主题', description: '根据品牌色生成文字、按钮与环境光',
  primary: '#79bcff', secondary: '#99aaff', accent: '#5be3e2',
  background: '#081522', surface: '#102336', surfaceAlt: '#172f45',
  border: '#345268', divider: '#243b50',
  textPrimary: '#f0f8ff', textSecondary: '#c2d6e6', textMuted: '#9eb6ca',
  ctaPrimaryBg: '#65dcf4', ctaPrimaryText: '#061d2a',
  heroBg: '#0b2032', heroAccent: '#65dcf4', companyName: '#f0f8ff'
}

type Effect = ThemeBackgroundEffect['type']
interface Palette {
  id: string
  name: string
  description: string
  surfaces: [string, string, string] // 页面、卡片、次级表面
  ink: [string, string, string] // 主文字、正文、注释
  brand: [string, string, string] // 品牌、辅助、强调
  effect: Effect
  custom?: CustomThemePalette
}

const presets: Palette[] = [
  {
    id: 'serene-white', name: '素雅白色', description: '瓷白底色、石墨字与雾青色细节',
    surfaces: ['#f6f8f9', '#ffffff', '#edf1f3'],
    ink: ['#182731', '#435360', '#596975'],
    brand: ['#253e4d', '#385f6d', '#076775'], effect: 'gradient'
  },
  {
    id: 'neo-futuristic', name: '未来主义', description: '深海蓝与电光青，叠加精细坐标线',
    surfaces: ['#061322', '#0d2135', '#132d45'],
    ink: ['#f0f8ff', '#c0d7eb', '#9ebbd3'],
    brand: ['#5adbff', '#86aaff', '#4fefcf'], effect: 'grid'
  },
  {
    id: 'corporate-blue', name: '商务蓝', description: '云白与靛蓝，点缀一抹海湾青',
    surfaces: ['#eff5fc', '#ffffff', '#e5effa'],
    ink: ['#102842', '#364f6c', '#506580'],
    brand: ['#16499e', '#106685', '#005b8b'], effect: 'mesh'
  },
  {
    id: 'classic-blue', name: '经典蓝', description: '群青、钴蓝与浅蓝图纸纹理',
    surfaces: ['#f0f3ff', '#fcfdff', '#e6ebfb'],
    ink: ['#132153', '#364870', '#536385'],
    brand: ['#243ca7', '#483c97', '#174fc2'], effect: 'pattern'
  },
  {
    id: 'elegant-dark', name: '优雅暗色', description: '暖黑岩面与香槟金，柔和的琥珀光',
    surfaces: ['#151414', '#211f20', '#2d2a2b'],
    ink: ['#faf6ef', '#dbd3c8', '#bab1a6'],
    brand: ['#f6d39c', '#e7ad90', '#f3c17c'], effect: 'gradient'
  },
  {
    id: 'starry-night', name: '深邃星空', description: '午夜靛蓝、月光蓝与稀疏星尘',
    surfaces: ['#080d22', '#111a34', '#1d2746'],
    ink: ['#f4f6ff', '#cbd4f5', '#a8b6dd'],
    brand: ['#a6b9ff', '#b5a2ff', '#83deff'], effect: 'starfield'
  },
  {
    id: 'emerald-forest', name: '翡翠森林', description: '雨后松绿与薄荷白，柔和的水纹',
    surfaces: ['#f0f8f4', '#fcfffd', '#e1f1e9'],
    ink: ['#0e322b', '#32584f', '#496c62'],
    brand: ['#00634f', '#27664c', '#005a62'], effect: 'pattern'
  },
  {
    id: 'royal-amber', name: '皇家琥珀', description: '象牙纸、赭红与暖金色光晕',
    surfaces: ['#fcf6eb', '#fffdf8', '#f7ecdb'],
    ink: ['#361f17', '#67473a', '#795e50'],
    brand: ['#8a3e14', '#87333c', '#804e06'], effect: 'gradient'
  },
  {
    id: 'mystic-purple', name: '神秘紫', description: '黑莓紫、兰花粉与流动的紫罗兰光',
    surfaces: ['#150f25', '#221935', '#302546'],
    ink: ['#faf6ff', '#e0d2ef', '#c3afd9'],
    brand: ['#cdb4ff', '#f3afd8', '#b3b9ff'], effect: 'mesh'
  },
  {
    id: 'minimal-pro', name: '极简专业', description: '炭灰底、银白字与低饱和青灰色细节',
    surfaces: ['#101718', '#192223', '#253031'],
    ink: ['#f2f7f5', '#cbd7d5', '#a8b9b7'],
    brand: ['#c7dedb', '#a4bdbf', '#98d8c4'], effect: 'gradient'
  }
]

const rgba = (color: string, alpha: number) => `rgba(${rgbChannels(color)}, ${alpha})`

function makeBackground(type: Effect, colors: ColorTheme['colors']): ThemeBackgroundEffect {
  const { background: baseColor, primary, secondary, accent } = colors
  // 使用和画布预混合后的颜色，避免多层光斑叠加时积累亮度。
  const ink = [...Object.values(colors.text), colors.companyName || colors.text.primary, primary, secondary, accent, ...Object.values(colors.status)]
  const wash = (color: string, factor: number) =>
    ensureContrast(mixColors(baseColor, saturate(color, 2.15), factor), ink, 4.65)
  const glowColor = wash(accent, 0.21)
  switch (type) {
    case 'starfield':
      return { type, baseColor, starColor: wash(primary, 0.48), glowColor: wash(secondary, 0.21), density: 1.05 }
    case 'grid':
      return { type, baseColor, lineColor: wash(primary, 0.22), glowColor, size: 56 }
    case 'pattern':
      return { type, backgroundColor: baseColor, patternColor: wash(primary, 0.24), secondaryColor: wash(accent, 0.12) }
    case 'mesh':
      return { type, baseColor, colors: [wash(primary, 0.24), wash(secondary, 0.22), glowColor] }
    case 'gradient':
      return { type, baseColor, colors: [wash(primary, 0.18), baseColor, wash(secondary, 0.16)], angle: 132 }
  }
}

function makeTheme(palette: Palette, overrides = DEFAULT_THEME_OVERRIDES): ColorTheme {
  const { id, name, description, surfaces, ink, brand, custom, effect } = palette
  // 同一套文字必须能在页面、浮层、卡片以及透明区块之间安全复用。
  const endpoint = getContrastColor(surfaces[0]) === '#ffffff' ? '#ffffff' : '#000000'
  const background = ensureContrast(surfaces[0], endpoint, 11)
  const plane = (color: string) => {
    const amount = overrides.panelBrightness - 1
    const adjusted = mixColors(color, amount > 0 ? '#ffffff' : '#000000', Math.abs(amount))
    return contrastRatio(adjusted, endpoint) >= 10 ? adjusted : mixColors(background, adjusted, 0.055)
  }
  const surface = plane(surfaces[1])
  const surfaceAlt = plane(surfaces[2])
  const heroBg = custom ? plane(custom.heroBg) : mixColors(background, surfaceAlt, 0.65)
  const planes = [background, surface, surfaceAlt, heroBg]
  const text = {
    primary: ensureContrast(ink[0], planes, 9),
    secondary: ensureContrast(ink[1], planes, 6.4),
    muted: ensureContrast(ink[2], planes, 5.4)
  }
  const emphasis = (value: string) => ensureContrast(value, planes, 5.8)
  const primary = emphasis(brand[0])
  const secondary = emphasis(brand[1])
  const accent = emphasis(saturate(brand[2], overrides.accentSaturation))
  const heroAccent = custom ? emphasis(saturate(custom.heroAccent, overrides.accentSaturation)) : accent
  const ctaPrimaryBg = custom ? ensureContrast(saturate(custom.ctaPrimaryBg, overrides.accentSaturation), planes, 4.8) : primary
  const onButton = custom?.ctaPrimaryText || getContrastColor(ctaPrimaryBg)
  const ctaPrimaryText = contrastRatio(onButton, ctaPrimaryBg) >= 4.5 ? onButton : getContrastColor(ctaPrimaryBg)
  const border = custom?.border || mixColors(surface, text.primary, 0.18)
  const divider = custom?.divider || mixColors(surface, text.primary, 0.11)
  const tagBg = mixColors(surface, accent, 0.095)
  const tagText = ensureContrast(accent, tagBg, 4.9)
  const requestedName = custom?.companyName
  const companyName = requestedName && planes.every(plane => contrastRatio(requestedName, plane) >= 5)
    ? requestedName : text.primary
  const status = {
    success: emphasis('#129664'), warning: emphasis('#d38a0e'),
    error: emphasis('#df4155'), info: emphasis('#3382db')
  }
  const gradient = {
    primary: `linear-gradient(115deg, ${primary}, ${secondary})`,
    secondary: `linear-gradient(115deg, ${secondary}, ${accent})`,
    hero: `linear-gradient(120deg, ${background}, ${heroBg} 60%, ${surfaceAlt})`
  }
  const colors = { primary, secondary, accent, background, surface, text, gradient, status, companyName }

  return {
    id, name, description, preview: primary, colors,
    neutral: { surfaceAlt, border, divider },
    semantic: {
      panelBg: surface, panelBorder: border, heroBg, heroAccent,
      ctaPrimaryBg, ctaPrimaryText, ctaSecondaryBorder: primary, tagBg, tagText,
      mutedBg: surfaceAlt, dividerStrong: mixColors(surface, text.primary, 0.38), highlight: accent
    },
    intensity: { borderWeight: 1, shadowStep: 0.65 * overrides.shadowDepth, hoverScale: 1.015, accentGlow: 0.18 },
    visual: {
      series: [primary, accent, secondary, status.warning, status.success, status.error],
      grid: rgba(text.muted, 0.2), tooltipBg: surface, tooltipText: text.primary,
      positive: status.success, negative: status.error
    },
    background: makeBackground(effect, colors)
  }
}

export const colorThemes = presets.map(palette => makeTheme(palette))
export const defaultTheme = colorThemes.find(theme => theme.id === 'neo-futuristic') || colorThemes[0]

function normalizePalette(input?: Partial<CustomThemePalette> | null): CustomThemePalette {
  const result = { ...DEFAULT_CUSTOM_THEME_PALETTE }
  if (!input) return result
  for (const key of Object.keys(result) as Array<keyof CustomThemePalette>) {
    const value = input[key]
    if (typeof value !== 'string' || !value.trim()) continue
    result[key] = key === 'name' || key === 'description' ? value.trim() : normalizeColor(value, result[key]!)
  }
  return result
}

function customPalette(custom: CustomThemePalette): Palette {
  return {
    id: CUSTOM_THEME_ID, name: custom.name!, description: custom.description!, effect: 'mesh', custom,
    surfaces: [custom.background, custom.surface, custom.surfaceAlt],
    ink: [custom.textPrimary, custom.textSecondary, custom.textMuted],
    brand: [custom.primary, custom.secondary, custom.accent]
  }
}

export const createCustomTheme = (input?: Partial<CustomThemePalette> | null) =>
  makeTheme(customPalette(normalizePalette(input)))

let customThemePalette = normalizePalette()
const defaultCustomTheme = createCustomTheme()
let customTheme = defaultCustomTheme
export const setCustomThemePalette = (input?: Partial<CustomThemePalette> | null) => {
  customThemePalette = normalizePalette(input)
  customTheme = makeTheme(customPalette(customThemePalette))
}
export const getCustomThemePalette = () => customThemePalette
export const getCustomTheme = () => customTheme

export function getThemeById(id: string): ColorTheme {
  if (id === CUSTOM_THEME_ID) return customTheme
  return colorThemes.find(theme => theme.id === id) || defaultTheme
}

// SSR 不读客户端可变的自定义主题缓存。相同设置对象可在同一页面的多个组件间复用。
const resolvedCustom = new WeakMap<Partial<CustomThemePalette>, ColorTheme>()
export function getSettingsTheme(settings?: { site_theme?: string; custom_theme?: Partial<CustomThemePalette> | null } | null) {
  if (settings?.site_theme !== CUSTOM_THEME_ID) return getThemeById(settings?.site_theme || defaultTheme.id)
  const palette = settings.custom_theme
  if (!palette || typeof palette !== 'object') return defaultCustomTheme
  const cached = resolvedCustom.get(palette)
  if (cached) return cached
  const theme = createCustomTheme(palette)
  resolvedCustom.set(palette, theme)
  return theme
}

export function resolveTheme(theme: ColorTheme, overrides?: ThemeOverrides) {
  const merged = { ...DEFAULT_THEME_OVERRIDES, ...overrides }
  if (!overrides || Object.values(merged).every(value => value === 1)) return { theme, overrides: merged }
  const { colors, neutral, semantic } = theme
  const palette = presets.find(p => p.id === theme.id) || customPalette({
    name: theme.name, description: theme.description,
    primary: colors.primary, secondary: colors.secondary, accent: colors.accent,
    background: colors.background, surface: colors.surface, surfaceAlt: neutral.surfaceAlt,
    border: neutral.border, divider: neutral.divider,
    textPrimary: colors.text.primary, textSecondary: colors.text.secondary, textMuted: colors.text.muted,
    ctaPrimaryBg: semantic.ctaPrimaryBg, ctaPrimaryText: semantic.ctaPrimaryText,
    heroBg: semantic.heroBg, heroAccent: semantic.heroAccent, companyName: colors.companyName
  })
  return { theme: makeTheme(palette, merged), overrides: merged }
}

export function resolveBackgroundEffect(theme: ColorTheme, choice?: ThemeBackgroundChoice): ThemeBackgroundEffect {
  if (!choice || choice === 'theme-default' || choice === theme.background.type) return theme.background
  return makeBackground(choice, theme.colors) || theme.background
}

// SSR、根节点、后台预览和隔离 HTML 均使用同一份变量。
const variableCache = new WeakMap<ColorTheme, CSSProperties & Record<string, string>>()
export function getThemeVariables(input: ColorTheme, overrides?: ThemeOverrides) {
  const cached = !overrides && variableCache.get(input)
  if (cached) return cached
  const { theme, overrides: options } = resolveTheme(input, overrides)
  const { colors, neutral, semantic, intensity, visual } = theme
  const vars: Record<string, string> = {}
  function set(name: string, value: string | number) {
    vars['--' + name] = String(value)
    if (typeof value === 'string' && value.startsWith('#')) {
      const rgb = rgbChannels(value)
      if (rgb) vars['--' + name + '-rgb'] = rgb
    }
  }

  for (const [name, color] of Object.entries({
    primary: colors.primary, secondary: colors.secondary, accent: colors.accent, ...colors.status
  })) {
    set('color-' + name, color)
    set('color-' + name + '-contrast', getContrastColor(color))
  }
  set('color-background', colors.background)
  set('color-surface', colors.surface)
  set('color-surface-alt', neutral.surfaceAlt)
  set('color-text-primary', colors.text.primary)
  set('color-text-secondary', colors.text.secondary)
  set('color-text-muted', colors.text.muted)
  set('color-border', neutral.border)
  set('color-divider', neutral.divider)
  set('color-company-name', colors.companyName || colors.text.primary)
  set('color-on-media', '#ffffff')
  set('color-media-scrim', rgba(mixColors('#020914', colors.primary, 0.075), 0.66))
  set('color-logo-surface', mixColors('#ffffff', colors.primary, 0.025))
  set('color-shadow', mixColors('#040a13', colors.primary, 0.075))
  set('gradient-primary', colors.gradient.primary)
  set('gradient-secondary', colors.gradient.secondary)
  set('gradient-hero', colors.gradient.hero)
  set('semantic-panel-bg', semantic.panelBg)
  set('semantic-panel-border', semantic.panelBorder)
  set('semantic-hero-bg', semantic.heroBg)
  set('semantic-hero-accent', semantic.heroAccent)
  set('semantic-hero-accent-contrast', getContrastColor(semantic.heroAccent))
  set('semantic-cta-primary-bg', semantic.ctaPrimaryBg)
  set('semantic-cta-primary-text', semantic.ctaPrimaryText)
  set('semantic-cta-primary-contrast', semantic.ctaPrimaryText)
  set('semantic-cta-secondary-border', semantic.ctaSecondaryBorder)
  set('semantic-tag-bg', semantic.tagBg)
  set('semantic-tag-text', semantic.tagText)
  set('semantic-muted-bg', semantic.mutedBg)
  set('semantic-divider-strong', semantic.dividerStrong)
  set('semantic-highlight', semantic.highlight)
  set('intensity-border-weight', intensity.borderWeight)
  set('intensity-shadow-step', intensity.shadowStep)
  set('intensity-hover-scale', intensity.hoverScale)
  set('intensity-accent-glow', intensity.accentGlow)
  set('theme-radius-scale', options.borderRadiusScale)
  set('theme-shadow-depth', options.shadowDepth)
  visual.series.forEach((color, i) => set('visual-series-' + (i + 1), color))
  // 只通知浏览器如何绘制原生表单控件，不依赖系统外观。
  set('theme-scheme', luminance(colors.background) < luminance(colors.text.primary) ? 'dark' : 'light')
  const result = vars as CSSProperties & Record<string, string>
  if (!overrides) variableCache.set(input, result)
  return result
}

let transitionFrame: number | undefined

export function applyTheme(theme: ColorTheme, overrides?: ThemeOverrides) {
  const root = document.documentElement
  const className = 'theme-' + theme.id
  const variables = getThemeVariables(theme, overrides)
  const changed = Object.entries(variables).filter(([name, value]) => root.style.getPropertyValue(name) !== value)
  if (changed.length && root.style.getPropertyValue('--color-background')) {
    root.dataset.changingTheme = ''
    if (transitionFrame !== undefined) cancelAnimationFrame(transitionFrame)
    transitionFrame = requestAnimationFrame(() => {
      transitionFrame = requestAnimationFrame(() => {
        delete root.dataset.changingTheme
        transitionFrame = undefined
      })
    })
  }
  if (!root.classList.contains(className)) {
    root.classList.remove(...colorThemes.map(item => 'theme-' + item.id), 'theme-' + CUSTOM_THEME_ID)
    root.classList.add(className)
  }
  for (const [key, value] of changed) root.style.setProperty(key, value)
  const scheme = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')
  if (scheme) scheme.content = variables['--theme-scheme'] === 'dark' ? 'dark' : 'only light'
  window.dispatchEvent(new CustomEvent('themeChanged', { detail: { themeId: theme.id } }))
}

export function getCurrentThemeId() {
  if (typeof document === 'undefined') return defaultTheme.id
  const classes = document.documentElement.classList
  if (classes.contains('theme-' + CUSTOM_THEME_ID)) return CUSTOM_THEME_ID
  return colorThemes.find(item => classes.contains('theme-' + item.id))?.id || defaultTheme.id
}

export const getThemeStyles = (theme: ColorTheme) => ({
  ...theme.colors,
  neutral: theme.neutral,
  visual: theme.visual,
  semantic: theme.semantic,
  intensity: theme.intensity,
  backgroundEffect: theme.background
})
