import { useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, Palette, SlidersHorizontal, X } from 'lucide-react'
import { useSettings } from '@/contexts/SettingsContext'
import {
  colorThemes, CUSTOM_THEME_ID, DEFAULT_THEME_OVERRIDES,
  getSettingsTheme, getThemeVariables,
  type ColorTheme, type ThemeBackgroundChoice, type ThemeOverrides
} from '@/styles/themes'
import { backgroundOptions } from '@/components/admin/settings/themeOptions'

const controls = [
  { key: 'accentSaturation', label: '强调色饱和度', min: 0.8, max: 1.2 },
  { key: 'panelBrightness', label: '面板亮度', min: 0.8, max: 1.2 },
  { key: 'borderRadiusScale', label: '圆角比例', min: 0.8, max: 1.2 },
  { key: 'shadowDepth', label: '阴影深度', min: 0.8, max: 1.5 }
] as const

export function normalizeDemoOverrides(saved: Partial<ThemeOverrides> | null) {
  const values = { ...DEFAULT_THEME_OVERRIDES }
  for (const { key, min, max } of controls) {
    const value = saved?.[key]
    if (typeof value === 'number' && Number.isFinite(value)) {
      values[key] = Math.max(min, Math.min(max, value))
    }
  }
  return values
}

interface AdjustmentProps {
  value: ThemeOverrides
  onChange: (next: ThemeOverrides) => void
}

export function ThemeAdjustments({ value, onChange }: AdjustmentProps) {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold text-theme-text">微调参数</h3>
        <button type="button" onClick={() => onChange(DEFAULT_THEME_OVERRIDES)} className="text-sm text-theme-accent hover:underline">
          恢复默认
        </button>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        {controls.map(({ key, label, min, max }) => (
          <label key={key} className="block min-w-0 space-y-2 text-sm">
            <span className="flex flex-wrap items-center justify-between gap-2 text-theme-text">
              {label}
              <span className="font-mono text-theme-textSecondary">{Math.round(value[key] * 100)}%</span>
            </span>
            <input
              aria-label={label}
              type="range"
              min={min}
              max={max}
              step={0.01}
              value={value[key]}
              onChange={event => onChange({ ...value, [key]: event.currentTarget.valueAsNumber })}
              className="w-full cursor-pointer accent-theme-accent"
            />
          </label>
        ))}
      </div>
    </div>
  )
}

interface ThemeSelectorProps {
  selectedThemeId: string
  onThemeChange: (theme: ColorTheme) => void
  className?: string
  overrides: ThemeOverrides
  onOverridesChange: (overrides: ThemeOverrides) => void
  backgroundChoice: ThemeBackgroundChoice
  onBackgroundChange: (choice: ThemeBackgroundChoice) => void
}

/** 仅控制预览，由所在页面决定应用范围，不覆盖站点设置。 */
export default function ThemeSelector({
  selectedThemeId, onThemeChange, className = '',
  overrides, onOverridesChange, backgroundChoice, onBackgroundChange
}: ThemeSelectorProps) {
  const { settings } = useSettings()
  const dialog = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)
  const options = useMemo(() => {
    if (!settings?.custom_theme && selectedThemeId !== CUSTOM_THEME_ID) return colorThemes
    const custom = getSettingsTheme({ site_theme: CUSTOM_THEME_ID, custom_theme: settings?.custom_theme })
    return [...colorThemes, custom]
  }, [settings?.custom_theme, selectedThemeId])
  const selected = options.find(theme => theme.id === selectedThemeId) || options[0]

  return (
    <div className={`min-w-0 max-w-full [overflow-wrap:anywhere] ${className}`}>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          dialog.current?.showModal()
          setOpen(true)
        }}
        className="inline-flex max-w-full items-center gap-2 rounded-xl border border-theme-border bg-theme-surface px-3 py-2.5 text-sm font-medium text-theme-text shadow-sm hover:border-theme-accent"
      >
        <Palette className="h-4 w-4 shrink-0 text-theme-accent" />
        <span className="min-w-0 text-balance">{selected.name}</span>
        <ChevronDown className="h-4 w-4 shrink-0 text-theme-textSecondary" />
      </button>
      <dialog
        ref={dialog}
        aria-label="选择配色方案"
        onClose={() => setOpen(false)}
        onClick={event => {
          if (event.target === event.currentTarget) dialog.current?.close()
        }}
        className="m-auto max-h-[85dvh] w-[min(46rem,92vw)] max-w-none overflow-y-auto overscroll-contain rounded-2xl border border-theme-border bg-theme-surface p-0 text-theme-text shadow-2xl backdrop:bg-theme-shadow/50"
      >
        <div className="space-y-4 p-4 sm:p-6">
          <div className="flex items-start justify-between gap-2">
            <h2 className="text-lg font-semibold">选择配色方案</h2>
            <button
              type="button"
              aria-label="关闭主题选择"
              className="shrink-0 rounded-lg p-2 text-theme-textSecondary hover:bg-theme-surfaceAlt hover:text-theme-text"
              onClick={() => dialog.current?.close()}
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {open && options.map(theme => {
              const active = selectedThemeId === theme.id
              return (
                <button
                  type="button"
                  key={theme.id}
                  aria-pressed={active}
                  onClick={() => {
                    onThemeChange(theme)
                    dialog.current?.close()
                  }}
                  className={`min-w-0 rounded-xl border p-0.5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-accent ${
                    active ? 'border-theme-accent ring-1 ring-theme-accent' : 'border-theme-divider hover:border-theme-accent'
                  }`}
                >
                  <span
                    style={getThemeVariables(theme, overrides)}
                    className="block h-full rounded-[10px] bg-theme-background p-3 text-theme-text"
                  >
                    <span className="flex flex-wrap items-center gap-2">
                      <span aria-hidden="true" className="flex h-6 w-14 shrink-0 overflow-hidden rounded-md">
                        <span className="flex-1 bg-theme-primary" />
                        <span className="flex-1 bg-theme-secondary" />
                        <span className="flex-1 bg-theme-accent" />
                      </span>
                      <span className="min-w-0 flex-[1_1_5em] text-balance text-sm font-semibold">{theme.name}</span>
                      {active && <Check className="h-5 w-5 shrink-0 rounded-full bg-theme-accent p-1 text-theme-accentContrast" />}
                    </span>
                    <span className="mt-2 block text-xs leading-5 text-theme-textSecondary">{theme.description}</span>
                  </span>
                </button>
              )
            })}
          </div>
          <label className="flex flex-wrap items-center justify-between gap-2 text-sm font-medium">
            背景效果
            <select
              value={backgroundChoice}
              onChange={event => onBackgroundChange(event.target.value as ThemeBackgroundChoice)}
              className="min-w-0 max-w-full rounded-lg border border-theme-border bg-theme-background px-3 py-2 text-theme-text"
            >
              {backgroundOptions.map(option => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
          <details className="border-t border-theme-divider pt-3">
            <summary className="cursor-pointer text-sm font-medium">
              <SlidersHorizontal className="mx-1 inline h-4 w-4" /> 微调参数
            </summary>
            <div className="pt-4">
              <ThemeAdjustments value={overrides} onChange={onOverridesChange} />
            </div>
          </details>
        </div>
      </dialog>
    </div>
  )
}
