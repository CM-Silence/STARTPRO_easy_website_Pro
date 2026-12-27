import React from 'react'
import Link from 'next/link'
import { ChevronDown, Palette } from 'lucide-react'
import { colorThemes, CUSTOM_THEME_ID } from '@/styles/themes'
import { ThemeAwareSelect } from '@/components/ThemeAwareFormControls'

interface ThemeColorFieldProps {
  selectProps: React.SelectHTMLAttributes<HTMLSelectElement>
  customThemeConfigured?: boolean
  customThemeHref?: string
}

const ThemeColorField: React.FC<ThemeColorFieldProps> = ({
  selectProps,
  customThemeConfigured = false,
  customThemeHref = '/admin/theme-custom'
}) => {
  const customLabel = customThemeConfigured ? '自定义主题' : '自定义主题（未配置）'

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor="site-theme" className="text-sm font-medium text-theme-text">站点主题</label>
        <Link
          href={customThemeHref}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-theme-accent hover:underline underline-offset-4"
        >
          <Palette className="w-3.5 h-3.5" />
          配置自定义主题
        </Link>
      </div>
      <div className="relative">
        <ThemeAwareSelect id="site-theme" {...selectProps} className="pr-10">
          {colorThemes.map(theme => (
            <option key={theme.id} value={theme.id}>{theme.name}</option>
          ))}
          <option value={CUSTOM_THEME_ID}>{customLabel}</option>
        </ThemeAwareSelect>
        <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-theme-textSecondary" />
      </div>
    </div>
  )
}

export default ThemeColorField
