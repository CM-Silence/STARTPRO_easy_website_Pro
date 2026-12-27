import { useMemo } from 'react'
import { useSettings } from '@/contexts/SettingsContext'
import { getSettingsTheme } from '@/styles/themes'
import { contrastRatio, ensureContrast, normalizeColor } from '@/styles/themeColors'

// 只有编辑器显式指定的颜色才需要计算，缺省值始终由就近的主题变量决定。
export const useContentInk = () => {
  const { settings } = useSettings()
  const theme = useMemo(() => getSettingsTheme(settings), [settings])
  const { colors, neutral, semantic } = theme
  const surfaces = [colors.background, colors.surface, neutral.surfaceAlt, semantic.panelBg, semantic.heroBg]
  return {
    text(value?: string) {
      const color = normalizeColor(value, '')
      return color && settings ? ensureContrast(color, surfaces, 5.2) : undefined
    },
    action(value?: string) {
      const color = normalizeColor(value, '')
      return color && settings && color !== semantic.ctaPrimaryText && contrastRatio(color, semantic.ctaPrimaryBg) >= 4.5
        ? color : undefined
    }
  }
}

// 图片可以任意明亮。媒体遮罩和前景成对使用，保留自定义色相但限制其明度偏移。
export const mediaInk = (value?: string) => {
  const color = normalizeColor(value, '')
  return color ? `color-mix(in srgb, var(--color-on-media) 92%, ${color})` : undefined
}
