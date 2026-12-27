import { useSettings } from '@/contexts/SettingsContext'
import { getSettingsTheme } from '@/styles/themes'

// 原生取色器需要十六进制色值。仅展示主题缺省值，用户选色前不将其写入页面。
export function useEditorTheme() {
  return getSettingsTheme(useSettings().settings)
}
