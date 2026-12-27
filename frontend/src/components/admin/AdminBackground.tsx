import { useMemo } from 'react'
import BackgroundRenderer from '@/components/theme-backgrounds/BackgroundRenderer'
import { useSettings } from '@/contexts/SettingsContext'
import { getSettingsTheme, resolveBackgroundEffect } from '@/styles/themes'

/** 管理界面与编辑画布使用官网当前的主题和背景。 */
export default function AdminBackground({ preview = false }: { preview?: boolean }) {
  const { settings } = useSettings()
  const effect = useMemo(
    () => resolveBackgroundEffect(getSettingsTheme(settings), settings?.theme_background),
    [settings]
  )
  return <BackgroundRenderer effect={effect} preview={preview} />
}
