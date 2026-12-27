import React, { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { motion } from 'framer-motion'
import { Save, ArrowLeft, Sparkles, Palette } from 'lucide-react'
import Link from 'next/link'
import ThemePreview from '@/components/admin/settings/ThemePreview'
import { normalizeColor } from '@/styles/themeColors'
import AdminLayout from '@/components/AdminLayout'
import { ThemeAwareInput } from '@/components/ThemeAwareFormControls'
import { settingsApi } from '@/utils/api'
import { useSettings } from '@/contexts/SettingsContext'
import toast from 'react-hot-toast'
import {
  DEFAULT_CUSTOM_THEME_PALETTE,
  createCustomTheme,
  CUSTOM_THEME_ID,
  type CustomThemePalette
} from '@/styles/themes'

type ColorKey = Exclude<keyof CustomThemePalette, 'name' | 'description'>

const colorFields: Array<{
  key: ColorKey
  label: string
  helper: string
}> = [
  { key: 'primary', label: '主色', helper: '用于重点文字、按钮与高亮元素。' },
  { key: 'secondary', label: '次色', helper: '与主色搭配，形成层次。' },
  { key: 'accent', label: '强调色', helper: '用于 CTA、重点指引与点缀。' },
  { key: 'background', label: '背景色', helper: '页面整体背景色。' },
  { key: 'surface', label: '面板色', helper: '卡片/面板/模块背景色。' },
  { key: 'surfaceAlt', label: '弱面板色', helper: '用于次级模块与输入底色。' },
  { key: 'border', label: '边框色', helper: '控制卡片与表单的边线清晰度。' },
  { key: 'divider', label: '分割线', helper: '模块之间的分隔线颜色。' },
  { key: 'textPrimary', label: '主文字', helper: '标题与正文主色。' },
  { key: 'textSecondary', label: '次文字', helper: '辅助说明与次要信息。' },
  { key: 'textMuted', label: '弱文字', helper: '提示/弱化信息。' },
  { key: 'ctaPrimaryBg', label: 'CTA 背景', helper: '主行动按钮背景色。' },
  { key: 'ctaPrimaryText', label: 'CTA 文字', helper: '主行动按钮文字色。' },
  { key: 'heroBg', label: 'Hero 背景', helper: '首屏或大视觉区背景色。' },
  { key: 'heroAccent', label: 'Hero 强调', helper: '首屏点缀与高亮。' },
  { key: 'companyName', label: '品牌文字', helper: '导航栏的公司名称。' }
]

const buildPayload = (data: CustomThemePalette): CustomThemePalette => {
  const palette = {
    ...DEFAULT_CUSTOM_THEME_PALETTE,
    name: data.name?.trim() || DEFAULT_CUSTOM_THEME_PALETTE.name,
    description: data.description?.trim() || DEFAULT_CUSTOM_THEME_PALETTE.description
  }
  for (const { key } of colorFields) {
    palette[key] = normalizeColor(data[key], DEFAULT_CUSTOM_THEME_PALETTE[key] || palette.textPrimary)
  }
  return palette
}

export default function CustomThemePage() {
  const { settings, refreshSettings } = useSettings()
  const [isSaving, setIsSaving] = useState(false)
  const {
    register,
    handleSubmit,
    watch,
    reset,
    setValue,
    formState: { isDirty, errors }
  } = useForm<CustomThemePalette>({
    defaultValues: DEFAULT_CUSTOM_THEME_PALETTE,
    mode: 'onChange'
  })

  useEffect(() => {
    const preset = { ...DEFAULT_CUSTOM_THEME_PALETTE, ...(settings?.custom_theme || {}) }
    reset(preset)
  }, [settings?.custom_theme, reset])

  const watchedPalette = watch()
  const previewTheme = useMemo(() => createCustomTheme(watchedPalette), [watchedPalette])

  const { colors, neutral, semantic } = previewTheme
  const actualColors: Record<ColorKey, string> = {
    primary: colors.primary,
    secondary: colors.secondary,
    accent: colors.accent,
    background: colors.background,
    surface: colors.surface,
    surfaceAlt: neutral.surfaceAlt,
    border: neutral.border,
    divider: neutral.divider,
    textPrimary: colors.text.primary,
    textSecondary: colors.text.secondary,
    textMuted: colors.text.muted,
    ctaPrimaryBg: semantic.ctaPrimaryBg,
    ctaPrimaryText: semantic.ctaPrimaryText,
    heroBg: semantic.heroBg,
    heroAccent: semantic.heroAccent,
    companyName: colors.companyName || colors.text.primary
  }

  const handleSave = async (payload: CustomThemePalette, activate: boolean) => {
    try {
      setIsSaving(true)
      const finalPayload = buildPayload(payload)
      const updatePayload: Record<string, any> = {
        custom_theme: finalPayload
      }
      if (activate) {
        updatePayload.site_theme = CUSTOM_THEME_ID
      }
      const response = await settingsApi.update(updatePayload)
      if (!response.success) {
        toast.error(response.message || '保存失败')
        return
      }
      toast.success(activate ? '自定义主题已保存并启用' : '自定义主题已保存')
      await refreshSettings()
      reset(finalPayload)
    } catch (error) {
      console.error('保存自定义主题失败:', error)
      toast.error('保存失败，请稍后重试')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <AdminLayout title="自定义主题" description="配置品牌专属配色，生成可选主题方案">
      <div className="space-y-4">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-semantic-panel border border-semantic-panelBorder rounded-2xl p-4 shadow-xl space-y-4"
        >
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-theme-accent/10 text-theme-accent flex items-center justify-center">
                <Palette className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-theme-text">自定义主题配色</h1>
                <p className="text-sm text-theme-textSecondary">
                  编辑核心颜色，系统会自动生成语义色阶与图表配色。
                </p>
              </div>
            </div>
            <Link
              href="/admin/settings"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-theme-divider text-theme-textSecondary hover:text-theme-text hover:bg-theme-surfaceAlt transition-colors text-sm"
            >
              <ArrowLeft className="w-4 h-4" />
              返回系统设置
            </Link>
          </div>

          <ThemePreview
            theme={previewTheme}
            background={settings?.theme_background}
            title={settings?.company_name || settings?.site_name}
            description={settings?.site_description}
            showDetails
          />
          <p className="text-sm text-theme-textSecondary">
            可输入 #RGB、#RRGGBB 或 rgb(0, 0, 0)。当文字和背景太接近时，主题会自动调整显示色并保留输入值。
          </p>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))] gap-3">
            {colorFields.map(({ key, label, helper }) => {
              const value = normalizeColor(watchedPalette[key], '')
              const displayColor = actualColors[key]
              const adjusted = value && displayColor.toLowerCase() !== value
              return (
                <div key={key} className="min-w-0 rounded-xl border border-semantic-panelBorder bg-theme-surfaceAlt p-3">
                  <label htmlFor={key} className="mb-2 block text-sm font-semibold text-theme-text">{label}</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      aria-label={`选择${label}`}
                      value={value || displayColor}
                      onChange={event => setValue(key, event.target.value, { shouldDirty: true, shouldValidate: true })}
                      className="h-10 w-10 shrink-0 cursor-pointer rounded border border-theme-border bg-transparent"
                    />
                    <ThemeAwareInput
                      id={key}
                      type="text"
                      className="min-w-0 px-2 font-mono text-sm"
                      {...register(key, {
                        validate: input => !input?.trim() || !!normalizeColor(input, '') || '请输入有效的颜色值'
                      })}
                      aria-invalid={!!errors[key]}
                      placeholder={DEFAULT_CUSTOM_THEME_PALETTE[key]}
                    />
                  </div>
                  <p className="mt-2 text-xs text-theme-textSecondary">{helper}</p>
                  {errors[key] ? (
                    <p role="alert" className="mt-1 text-xs text-theme-error">{errors[key]?.message}</p>
                  ) : adjusted ? (
                    <p className="mt-1 text-xs text-theme-text">
                      实际显示 <span className="font-mono uppercase">{displayColor}</span>
                    </p>
                  ) : null}
                </div>
              )
            })}
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-wrap items-center justify-end gap-3"
        >
          <button
            type="button"
            onClick={() => reset({ ...DEFAULT_CUSTOM_THEME_PALETTE, ...settings?.custom_theme })}
            className="px-5 py-2 rounded-lg border border-theme-divider text-theme-textSecondary hover:text-theme-text hover:bg-theme-surfaceAlt transition-colors"
            disabled={!isDirty || isSaving}
          >
            重置
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={handleSubmit(data => handleSave(data, false))}
            className="inline-flex items-center px-6 py-2 bg-theme-surfaceAlt text-theme-text rounded-lg border border-theme-divider hover:bg-theme-surface transition-colors disabled:cursor-not-allowed disabled:bg-theme-surfaceAlt disabled:text-theme-textMuted"
          >
            <Save className="w-4 h-4 mr-2" />
            {isSaving ? '保存中...' : '仅保存配置'}
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={handleSubmit(data => handleSave(data, true))}
            className="inline-flex items-center px-6 py-2 bg-semantic-cta-primary text-semantic-cta-text rounded-lg hover:shadow-md transition-shadow disabled:cursor-not-allowed disabled:bg-theme-surfaceAlt disabled:text-theme-textMuted"
          >
            <Sparkles className="w-4 h-4 mr-2" />
            {isSaving ? '保存中...' : '保存并启用'}
          </button>
        </motion.div>
      </div>
    </AdminLayout>
  )
}
