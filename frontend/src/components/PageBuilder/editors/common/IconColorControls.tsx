import { normalizeColor } from '@/styles/themeColors'
import { useEditorTheme } from '@/components/PageBuilder/hooks/useEditorTheme'
import React from 'react'
import { Palette } from 'lucide-react'

interface IconColorControlsProps {
  iconColorMode: 'default' | 'custom'
  iconColor: string
  onModeChange: (mode: 'default' | 'custom') => void
  onColorChange: (value: string) => void
}

export const IconColorControls: React.FC<IconColorControlsProps> = ({
  iconColorMode,
  iconColor,
  onModeChange,
  onColorChange
}) => {
  const theme = useEditorTheme()
  const presets = Array.from(new Set([theme.colors.accent, theme.colors.primary, theme.colors.secondary, ...theme.visual.series]))
  const colorValue = normalizeColor(iconColor, theme.colors.accent)

  return (
    <div className="mb-6 bg-theme-surface rounded-lg border border-theme-divider p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 mb-1">
            <Palette className="w-4 h-4 text-theme-accent" />
            <h4 className="font-medium text-theme-text">图标颜色</h4>
          </div>
          <p className="text-xs text-theme-textSecondary break-words">
            统一覆盖当前组件的图标颜色，支持 currentColor 的 SVG
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onModeChange('default')}
            className={`px-3 py-1 text-xs whitespace-nowrap rounded-full border ${
              iconColorMode === 'default'
                ? 'bg-semantic-cta-primary text-semantic-cta-text border-semantic-cta-primary'
                : 'text-theme-textSecondary border-theme-border hover:border-theme-accent hover:text-theme-accent'
            }`}
          >
            保持原色
          </button>
          <button
            type="button"
            onClick={() => onModeChange('custom')}
            className={`px-3 py-1 text-xs whitespace-nowrap rounded-full border ${
              iconColorMode === 'custom'
                ? 'bg-semantic-cta-primary text-semantic-cta-text border-semantic-cta-primary'
                : 'text-theme-textSecondary border-theme-border hover:border-theme-accent hover:text-theme-accent'
            }`}
          >
            统一颜色
          </button>
        </div>
      </div>

      {iconColorMode === 'custom' && (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="color"
              aria-label="图标颜色"
              value={colorValue}
              onChange={(e) => onColorChange(e.target.value)}
              className="w-14 h-10 rounded border border-theme-border p-0"
            />
            <input
              type="text"
              value={iconColor}
              onChange={(e) => onColorChange(e.target.value)}
              className="w-32 min-w-0 px-3 py-2 border border-theme-border rounded theme-input focus:ring-2 focus:ring-theme-accent focus:border-transparent"
              placeholder="跟随主题"
            />
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {presets.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => onColorChange(preset)}
                className={`w-8 h-8 rounded-full border-2 ${
                  colorValue.toLowerCase() === preset.toLowerCase()
                    ? 'border-theme-surface ring-2 ring-theme-accent'
                    : 'border-transparent'
                }`}
                style={{ backgroundColor: preset }}
                aria-label={`选择 ${preset} 颜色`}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
