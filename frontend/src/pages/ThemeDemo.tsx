import type { GetServerSideProps } from 'next'
import { getPublicSettings } from '@/lib/publicSettings'
import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, Check, SlidersHorizontal } from 'lucide-react'
import { motion, useReducedMotion } from 'framer-motion'
import ThemeAwareHeader from '@/components/ThemeAwareHeader'
import ThemeSelector, { normalizeDemoOverrides, ThemeAdjustments } from '@/components/ThemeSelector'
import { backgroundOptions } from '@/components/admin/settings/themeOptions'
import BackgroundRenderer from '@/components/theme-backgrounds/BackgroundRenderer'
import { useSettings } from '@/contexts/SettingsContext'
import {
  DEFAULT_THEME_OVERRIDES, getSettingsTheme, getThemeVariables,
  resolveBackgroundEffect, resolveTheme,
  type ThemeBackgroundChoice, type ThemeOverrides
} from '@/styles/themes'

const tabs = [
  { key: 'semantic', label: '配色示例' },
  { key: 'intensity', label: '层次与动效' },
  { key: 'custom', label: '微调参数' }
] as const

type DemoTab = (typeof tabs)[number]['key']

function savePreview(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    // 禁用本地存储时，预览仍可在当前页面使用。
  }
}

export default function ThemeDemo() {
  const { settings } = useSettings()
  const reduceMotion = useReducedMotion()
  const [selectedThemeId, setSelectedThemeId] = useState<string>()
  const [activeTab, setActiveTab] = useState<DemoTab>('semantic')
  const [overrides, setOverrides] = useState(DEFAULT_THEME_OVERRIDES)
  const [selectedBackground, setSelectedBackground] = useState<ThemeBackgroundChoice>()
  const backgroundChoice = selectedBackground || settings?.theme_background || 'theme-default'

  // 只在演示页容器内预览。设置异步加载、切换主题和离开页面都不会改写站点主题。
  const baseTheme = useMemo(
    () => getSettingsTheme({ site_theme: selectedThemeId || settings?.site_theme, custom_theme: settings?.custom_theme }),
    [selectedThemeId, settings?.site_theme, settings?.custom_theme]
  )
  const theme = useMemo(() => resolveTheme(baseTheme, overrides).theme, [baseTheme, overrides])
  const variables = useMemo(() => getThemeVariables(baseTheme, overrides), [baseTheme, overrides])
  const background = useMemo(() => resolveBackgroundEffect(theme, backgroundChoice), [theme, backgroundChoice])
  const backgroundName = backgroundOptions.find(option => option.value === background.type)?.label

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('theme-demo-background')
      const option = backgroundOptions.find(item => item.value === saved)
      if (option) setSelectedBackground(option.value)
      const params = window.localStorage.getItem('theme-demo-overrides')
      if (params) setOverrides(normalizeDemoOverrides(JSON.parse(params)))
    } catch {
      // 清空或损坏的本地缓存不会干扰默认预览。
    }
  }, [])

  const handleBackground = (value: ThemeBackgroundChoice) => {
    setSelectedBackground(value)
    savePreview('theme-demo-background', value)
  }

  const handleOverrides = (value: ThemeOverrides) => {
    setOverrides(value)
    savePreview('theme-demo-overrides', JSON.stringify(value))
  }

  return (
    <div className="relative isolate min-h-screen [color-scheme:var(--theme-scheme)] bg-theme-background text-theme-text" style={variables}>
      <BackgroundRenderer effect={background} />
      <ThemeAwareHeader siteName="主题演示" />
      <main className="relative mx-auto max-w-6xl px-[clamp(12px,4vw,2rem)] pb-16 pt-[clamp(2rem,6vw,6rem)] [overflow-wrap:anywhere]">
        <div className="grid grid-cols-1 items-center gap-8 pb-10 lg:grid-cols-[minmax(0,1fr)_min(22rem,43%)] lg:gap-14 lg:pb-14">
          <section className="min-w-0">
            <p className="mb-5 flex flex-wrap items-center gap-3 text-xs font-medium text-theme-textSecondary">
              <span className="uppercase tracking-[0.2em]">Theme Lab</span>
              <span aria-hidden="true" className="h-px w-8 bg-theme-border" />
              <span>{backgroundName}</span>
            </p>
            <h1 className="text-[clamp(2rem,1rem+5vw,3.75rem)] font-bold leading-tight tracking-tight" aria-live="polite">{theme.name}</h1>
            <p className="mt-5 max-w-lg text-base leading-7 text-theme-textSecondary">{theme.description}</p>
            <div className="mt-7 flex min-w-0 flex-wrap items-center gap-3">
              <ThemeSelector
                selectedThemeId={theme.id}
                overrides={overrides}
                backgroundChoice={backgroundChoice}
                onThemeChange={next => setSelectedThemeId(next.id)}
                onOverridesChange={handleOverrides}
                onBackgroundChange={handleBackground}
              />
              <a
                href="#theme-details"
                onClick={() => setActiveTab('custom')}
                className="inline-flex items-center gap-2 rounded-xl bg-semantic-cta-primary px-4 py-2.5 text-sm font-semibold text-semantic-cta-text shadow-sm transition-shadow hover:shadow-lg"
              >
                <SlidersHorizontal className="h-4 w-4" />
                微调参数
              </a>
            </div>
            <p className="mt-4 text-xs text-theme-textSecondary">调整仅用于本页预览，不会更改站点设置。</p>
          </section>

          <section aria-label="背景效果" className="rounded-2xl border border-semantic-panelBorder bg-semantic-panel p-3 shadow-semantic">
            {backgroundOptions.map(option => {
              const active = option.value === backgroundChoice
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleBackground(option.value)}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-3 text-left ${
                    active ? 'border-theme-accent bg-theme-surfaceAlt' : 'border-transparent hover:bg-theme-surfaceAlt'
                  }`}
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-theme-text">{option.label}</span>
                    <span className="mt-1 block text-xs text-theme-textSecondary">{option.description}</span>
                  </span>
                  {active && <Check className="h-4 w-4 shrink-0 text-theme-accent" />}
                </button>
              )
            })}
          </section>
        </div>

        <section id="theme-details" className="scroll-mt-24 rounded-2xl border border-semantic-panelBorder bg-semantic-panel p-[clamp(10px,3vw,1.75rem)] shadow-semantic">
          <div className="mb-6 flex flex-wrap gap-2 border-b border-theme-divider pb-4">
            {tabs.map(tab => (
              <button
                type="button"
                key={tab.key}
                aria-pressed={activeTab === tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`rounded-full px-3 py-2 text-sm font-semibold sm:px-4 ${
                  activeTab === tab.key
                    ? 'bg-semantic-cta-primary text-semantic-cta-text'
                    : 'text-theme-textSecondary hover:bg-theme-surfaceAlt hover:text-theme-text'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          {activeTab === 'semantic' && (
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,19rem),1fr))] items-stretch gap-5">
              <div className="min-w-0 rounded-xl border border-theme-border bg-[var(--semantic-hero-bg)] p-[clamp(12px,4vw,2rem)]">
                <span className="inline-block max-w-full rounded-full bg-semantic-tagBg px-3 py-1.5 text-xs font-semibold text-semantic-tagText">首屏示例</span>
                <h2 className="mt-6 text-2xl font-bold text-theme-text">让重点一目了然</h2>
                <p className="mt-3 text-sm leading-6 text-theme-textSecondary">标题、正文和辅助说明将随主题切换，按钮与标签也会同步更新底色和文字。</p>
                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <button type="button" onClick={() => setActiveTab('intensity')} className="inline-flex min-w-0 max-w-full items-center gap-2 rounded-lg bg-semantic-cta-primary px-3 py-2 text-sm font-medium text-semantic-cta-text">
                    <span className="min-w-0 text-balance">查看层次</span> <ArrowRight className="h-4 w-4 shrink-0" />
                  </button>
                  <button type="button" onClick={() => setActiveTab('custom')} className="rounded-lg border border-semantic-cta-secondary-border px-4 py-2 text-sm font-medium text-theme-text">
                    调整配色
                  </button>
                </div>
              </div>
              <div className="grid min-w-0 grid-cols-1 gap-3">
                <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,6rem),1fr))] overflow-hidden rounded-xl text-center text-xs font-semibold">
                  <span className="bg-theme-primary px-1 py-5 text-theme-primaryContrast">主色<span className="mt-2 block font-mono">{theme.colors.primary}</span></span>
                  <span className="bg-theme-secondary px-1 py-5 text-theme-secondaryContrast">辅色<span className="mt-2 block font-mono">{theme.colors.secondary}</span></span>
                  <span className="bg-theme-accent px-1 py-5 text-theme-accentContrast">强调<span className="mt-2 block font-mono">{theme.colors.accent}</span></span>
                </div>
                <div className="rounded-xl border border-theme-border bg-theme-surfaceAlt p-5">
                  <h3 className="font-semibold text-theme-text">状态与提示</h3>
                  <p className="mt-2 text-sm text-theme-textMuted">提示信息与当前面板共用主题配色。</p>
                  <div className="mt-5 flex flex-wrap gap-4 text-sm font-medium">
                    <span className="text-theme-success">成功</span>
                    <span className="text-theme-info">提示</span>
                    <span className="text-theme-warning">警告</span>
                    <span className="text-theme-error">错误</span>
                  </div>
                </div>
              </div>
            </div>
          )}
          {activeTab === 'intensity' && (
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] gap-4">
              {[1, 2].map(level => (
                <motion.div
                  key={level}
                  whileHover={reduceMotion ? undefined : { scale: Math.min(1.08, 1 + (theme.intensity.hoverScale - 1) * level) }}
                  className="border border-theme-border bg-theme-surface p-6"
                  style={{
                    borderWidth: theme.intensity.borderWeight,
                    borderRadius: `calc(1rem * var(--theme-radius-scale))`,
                    boxShadow: `0 ${3 * level}px ${12 * level}px rgba(var(--color-text-primary-rgb), ${Math.min(0.25, 0.09 * theme.intensity.shadowStep * level)})`
                  }}
                >
                  <h3 className="text-lg font-semibold text-theme-text">{level === 1 ? '常规面板' : '悬浮面板'}</h3>
                  <p className="mt-2 text-sm text-theme-textSecondary">
                    边框 {theme.intensity.borderWeight.toFixed(1)} px · 阴影强度 {(theme.intensity.shadowStep * level).toFixed(2)}
                  </p>
                </motion.div>
              ))}
            </div>
          )}
          {activeTab === 'custom' && <ThemeAdjustments value={overrides} onChange={handleOverrides} />}
        </section>
      </main>
    </div>
  )
}

export const getServerSideProps: GetServerSideProps = async ({ req }) => {
  const locale = String(req.headers['x-locale'] || 'zh')
  return { props: { initialLocale: locale, initialSettings: await getPublicSettings(locale) } }
}
