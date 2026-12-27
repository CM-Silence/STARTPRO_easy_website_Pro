import { componentWidthPercent, MIN_COMPONENT_WIDTH, MAX_COMPONENT_WIDTH } from '@/lib/componentWidth'
import React from 'react'
import { EditableField } from '@/types/templates'

interface WidthBackgroundEditorProps {
  formData: any
  editableFields?: EditableField[]
  onChange: (key: string, value: any) => void
}

const fallbackWidthOptions = [
  { label: '比例宽度', value: 'full' },
  { label: '标准宽度', value: 'standard' }
]

const fallbackBgOptions = [
  { label: '默认背景', value: 'default' },
  { label: '透明背景', value: 'transparent' }
]

export const WidthBackgroundEditor: React.FC<WidthBackgroundEditorProps> = ({
  formData,
  editableFields,
  onChange
}) => {
  const widthField = editableFields?.find(f => f.key === 'widthOption')
  const bgField = editableFields?.find(f => f.key === 'backgroundColorOption')

  const widthOption = formData.widthOption ?? widthField?.value ?? 'full'
  const percent = componentWidthPercent(formData)
  const shouldRenderBg = formData.hasOwnProperty('backgroundColorOption') || Boolean(bgField)

  const widthOptions = widthField?.options?.length ? widthField.options : fallbackWidthOptions
  const bgOptions = bgField?.options?.length ? bgField.options : fallbackBgOptions

  return (
    <div className="mb-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div className="space-y-2">
        <label className="block text-sm font-medium text-theme-textPrimary">宽度设置</label>
        <select
          aria-label="宽度设置"
          value={widthOption}
          onChange={(e) => onChange('widthOption', e.target.value)}
          className="w-full px-3 py-2 border border-theme-divider bg-theme-surfaceAlt theme-input focus:ring-2 focus:ring-theme-accent focus:border-transparent"
        >
          {widthOptions.map(option => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        {widthOption === 'full' && (
          <label className="block text-sm text-theme-textPrimary">
            组件宽度 {percent}%
            <input
              type="range"
              min={MIN_COMPONENT_WIDTH}
              max={MAX_COMPONENT_WIDTH}
              step={1}
              value={percent}
              aria-valuetext={`${percent}%`}
              onChange={e => onChange('componentWidthPercent', e.target.valueAsNumber)}
              className="block w-full"
            />
          </label>
        )}
      </div>

      {shouldRenderBg && (
        <div className="space-y-2">
          <label className="block text-sm font-medium text-theme-textPrimary">背景设置</label>
          <select
            value={formData.backgroundColorOption ?? bgField?.value ?? 'default'}
            onChange={(e) => onChange('backgroundColorOption', e.target.value)}
            className="w-full px-3 py-2 border border-theme-divider bg-theme-surfaceAlt theme-input focus:ring-2 focus:ring-theme-accent focus:border-transparent"
          >
            {bgOptions.map(option => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  )
}
