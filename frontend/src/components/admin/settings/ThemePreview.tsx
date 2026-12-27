import { useMemo } from 'react'
import { ArrowUpRight } from 'lucide-react'
import BackgroundRenderer from '@/components/theme-backgrounds/BackgroundRenderer'
import { getThemeVariables, resolveBackgroundEffect, type ColorTheme, type ThemeBackgroundChoice } from '@/styles/themes'
import { backgroundOptions } from './themeOptions'

interface ThemePreviewProps {
  theme: ColorTheme
  background?: ThemeBackgroundChoice
  title?: string
  description?: string
  showDetails?: boolean
}

const swatches = [
  { key: 'primary', label: '主色', classes: 'bg-theme-primary text-theme-primaryContrast' },
  { key: 'secondary', label: '辅色', classes: 'bg-theme-secondary text-theme-secondaryContrast' },
  { key: 'accent', label: '强调', classes: 'bg-theme-accent text-theme-accentContrast' }
] as const

/** 预览草稿时仅作用于当前容器，保持后台和其他页面的配色不变。 */
export default function ThemePreview({ theme, background, title, description, showDetails }: ThemePreviewProps) {
  const effect = useMemo(() => resolveBackgroundEffect(theme, background), [theme, background])
  const variables = useMemo(() => getThemeVariables(theme), [theme])
  const effectName = backgroundOptions.find(option => option.value === effect.type)?.label

  return (
    <figure
      aria-label="主题实时预览"
      className="relative isolate overflow-hidden rounded-2xl border border-theme-border bg-theme-background text-theme-text"
      style={variables}
    >
      <BackgroundRenderer effect={effect} preview />
      <div className="relative grid items-center gap-6 p-5 sm:p-8 xl:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="min-w-0 break-words">
          <div className="flex flex-wrap items-center gap-3 text-xs" aria-live="polite">
            <span className="rounded-full bg-semantic-tagBg px-3 py-1.5 font-semibold text-semantic-tagText">{theme.name}</span>
            <span className="font-medium text-theme-textSecondary">{effectName}</span>
          </div>
          <h3 className="mt-5 text-2xl font-bold tracking-tight text-theme-text sm:text-3xl">
            {title?.trim() || theme.name}
          </h3>
          <p className="mt-3 max-w-xl text-sm leading-6 text-theme-textSecondary">
            {description?.trim() || theme.description}
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3 text-xs font-semibold">
            <span className="inline-flex items-center gap-2 rounded-lg bg-semantic-cta-primary px-4 py-2.5 text-semantic-cta-text">
              主按钮 <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="rounded-lg border border-semantic-cta-secondary-border bg-theme-surface px-4 py-2.5 text-theme-text">次按钮</span>
          </div>
        </div>
        <div className="min-w-0 rounded-xl border border-semantic-panelBorder bg-semantic-panel p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-theme-text">主题配色</span>
            <span className="text-theme-textMuted">实际显示色</span>
          </div>
          <div className="mt-3 grid grid-cols-3 overflow-hidden rounded-lg">
            {swatches.map(({ key, label, classes }) => (
              <div key={key} className={`flex flex-col items-center gap-1 py-4 text-xs font-medium ${classes}`}>
                {label}
                <span className="font-mono text-[10px] uppercase">{theme.colors[key]}</span>
              </div>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 border-t border-theme-divider pt-3 text-xs">
            <span className="font-semibold text-theme-text">标题</span>
            <span className="text-theme-textSecondary">正文</span>
            <span className="text-theme-textMuted">辅助说明</span>
            <span className="font-medium text-theme-accent">链接</span>
          </div>
        </div>
        {showDetails && (
          <div className="grid grid-cols-2 gap-2 text-center text-xs sm:grid-cols-4 xl:col-span-2">
            <span className="rounded-lg border border-theme-border bg-theme-background p-3 text-theme-text">页面背景</span>
            <span className="rounded-lg border border-theme-border bg-theme-surface p-3 text-theme-text">面板</span>
            <span className="rounded-lg border border-theme-border bg-theme-surfaceAlt p-3 text-theme-textSecondary">次级面板</span>
            <span className="rounded-lg border border-theme-border bg-[var(--semantic-hero-bg)] p-3 text-semantic-hero-accent">首屏强调</span>
          </div>
        )}
      </div>
    </figure>
  )
}
