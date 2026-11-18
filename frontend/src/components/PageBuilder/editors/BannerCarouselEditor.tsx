import React from 'react'
import { Plus, Trash2, Image as ImageIcon, Clapperboard } from 'lucide-react'
import { AssetPickerTarget } from '../hooks/useAssetPicker'

interface BannerCarouselEditorProps {
  slides: any[]
  settings: {
    autoPlay?: boolean
    showIndicators?: boolean
    showArrows?: boolean
    interval?: number
  }
  onAdd: () => void
  onChange: (index: number, fieldKey: string, value: any) => void
  onRemove: (index: number) => void
  renderMoveControls?: (index: number) => React.ReactNode
  onToggle: (key: 'autoPlay' | 'showIndicators' | 'showArrows', value: boolean) => void
  onIntervalChange: (value: number) => void
  openAssetPicker: (target: AssetPickerTarget, currentValue?: string) => void
}

const BannerCarouselEditor: React.FC<BannerCarouselEditorProps> = ({
  slides,
  settings,
  onAdd,
  onChange,
  onRemove,
  renderMoveControls,
  onToggle,
  onIntervalChange,
  openAssetPicker
}) => {
  const autoPlay = settings.autoPlay !== false
  const showIndicators = settings.showIndicators !== false
  const showArrows = settings.showArrows !== false
  const interval = settings.interval || 5000

  return (
    <div className="mb-6">
      <div className="flex items-center justify-between mb-3">
        <h4 className="font-medium text-gray-900 dark:text-white">幻灯片</h4>
        <button
          onClick={onAdd}
          className="flex items-center space-x-1 px-3 py-1 text-sm bg-tech-accent text-white rounded-lg hover:bg-tech-secondary transition-colors"
        >
          <Plus className="w-3 h-3" />
          <span>新增幻灯片</span>
        </button>
      </div>

      {slides.map((slide, index) => {
        const isVideo = slide.mediaType === 'video'
        const mediaField = isVideo ? 'videoUrl' : 'image'
        const MediaIcon = isVideo ? Clapperboard : ImageIcon

        return (
          <div key={index} className="p-4 border border-gray-200 dark:border-gray-700 rounded-lg space-y-3 mb-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-gray-700 dark:text-gray-300">幻灯片 {index + 1}</span>
              {renderMoveControls?.(index)}
              <button onClick={() => onRemove(index)} className="p-1 text-red-500 hover:text-red-700">
                <Trash2 className="w-3 h-3" />
              </button>
            </div>

            <label className="block space-y-2 text-xs font-medium text-gray-700 dark:text-gray-300">
              <span>媒体类型</span>
              <select
                value={isVideo ? 'video' : 'image'}
                onChange={(e) => onChange(index, 'mediaType', e.target.value)}
                className="w-full px-2 py-1 text-sm rounded theme-input"
              >
                <option value="image">图片</option>
                <option value="video">视频</option>
              </select>
            </label>

            <div className="space-y-2">
              <label className="block space-y-2 text-xs font-medium text-gray-700 dark:text-gray-300">
                <span>{isVideo ? '视频地址' : '图片地址'}</span>
                <input
                  type="url"
                  value={slide[mediaField] || ''}
                  onChange={(e) => onChange(index, mediaField, e.target.value)}
                  placeholder={isVideo ? 'MP4 或 WebM 视频 URL' : '图片 URL'}
                  className="w-full px-2 py-1 text-sm rounded theme-input"
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => openAssetPicker({ fieldKey: mediaField, arrayKey: 'slides', arrayIndex: index }, slide[mediaField])}
                  className="flex items-center space-x-1 px-3 py-1 text-sm rounded-lg border border-theme-divider bg-theme-surfaceAlt text-theme-textSecondary hover:bg-theme-surface transition-colors"
                >
                  <MediaIcon className="w-4 h-4" />
                  <span>{isVideo ? '选择视频' : '选择图片'}</span>
                </button>
              </div>
            </div>

            {/* 文案 */}
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                value={slide.title || ''}
                onChange={(e) => onChange(index, 'title', e.target.value)}
                placeholder="标题"
                className="w-full px-2 py-1 text-sm rounded theme-input"
              />
              <input
                type="text"
                value={slide.description || ''}
                onChange={(e) => onChange(index, 'description', e.target.value)}
                placeholder="副标题/描述"
                className="w-full px-2 py-1 text-sm rounded theme-input"
              />
            </div>

            {/* 按钮 */}
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                value={slide.buttonText || ''}
                onChange={(e) => onChange(index, 'buttonText', e.target.value)}
                placeholder="按钮文字"
                className="w-full px-2 py-1 text-sm rounded theme-input"
              />
              <input
                type="url"
                value={slide.buttonLink || ''}
                onChange={(e) => onChange(index, 'buttonLink', e.target.value)}
                placeholder="按钮链接"
                className="w-full px-2 py-1 text-sm rounded theme-input"
              />
            </div>

            {/* 覆盖层位置 */}
            <div className="space-y-2">
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300">覆盖层位置</label>
              <select
                value={slide.overlayPosition || 'center'}
                onChange={(e) => onChange(index, 'overlayPosition', e.target.value)}
                className="w-full px-2 py-1 text-sm rounded theme-input"
              >
                <option value="top-left">左上角</option>
                <option value="top-center">顶部居中</option>
                <option value="top-right">右上角</option>
                <option value="center-left">左侧居中</option>
                <option value="center">居中</option>
                <option value="center-right">右侧居中</option>
                <option value="bottom-left">左下角</option>
                <option value="bottom-center">底部居中</option>
                <option value="bottom-right">右下角</option>
              </select>
            </div>

            {/* 控件亮暗色 */}
            <div className="space-y-2">
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300">控件亮暗色</label>
              <select
                value={slide.overlayTheme || 'light'}
                onChange={(e) => onChange(index, 'overlayTheme', e.target.value)}
                className="w-full px-2 py-1 text-sm rounded theme-input"
              >
                <option value="light">亮色（深色箭头/圆点）</option>
                <option value="dark">暗色（白色箭头/圆点）</option>
              </select>
            </div>

            {/* 文字颜色（标题/描述各占一行） */}
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-gray-700 dark:text-gray-300">标题颜色</label>
                <div className="flex items-center space-x-2">
                  <input
                    type="color"
                    value={slide.titleColor || '#ffffff'}
                    onChange={(e) => onChange(index, 'titleColor', e.target.value)}
                    className="h-8 w-12 rounded border border-gray-300 dark:border-gray-600 bg-transparent cursor-pointer"
                  />
                  <input
                    type="text"
                    key={`tc-${index}-${slide.titleColor || 'none'}`}
                    defaultValue={slide.titleColor || ''}
                    onBlur={(e) => onChange(index, 'titleColor', e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') onChange(index, 'titleColor', (e.target as HTMLInputElement).value) }}
                    placeholder="默认"
                    className="flex-1 min-w-0 px-2 py-1 text-sm rounded theme-input"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-gray-700 dark:text-gray-300">描述颜色</label>
                <div className="flex items-center space-x-2">
                  <input
                    type="color"
                    value={slide.descriptionColor || '#ffffff'}
                    onChange={(e) => onChange(index, 'descriptionColor', e.target.value)}
                    className="h-8 w-12 rounded border border-gray-300 dark:border-gray-600 bg-transparent cursor-pointer"
                  />
                  <input
                    type="text"
                    key={`dc-${index}-${slide.descriptionColor || 'none'}`}
                    defaultValue={slide.descriptionColor || ''}
                    onBlur={(e) => onChange(index, 'descriptionColor', e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') onChange(index, 'descriptionColor', (e.target as HTMLInputElement).value) }}
                    placeholder="默认"
                    className="flex-1 min-w-0 px-2 py-1 text-sm rounded theme-input"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-gray-700 dark:text-gray-300">按钮文字颜色</label>
                <div className="flex items-center space-x-2">
                  <input
                    type="color"
                    value={slide.buttonTextColor || '#ffffff'}
                    onChange={(e) => onChange(index, 'buttonTextColor', e.target.value)}
                    className="h-8 w-12 rounded border border-gray-300 dark:border-gray-600 bg-transparent cursor-pointer"
                  />
                  <input
                    type="text"
                    key={`bc-${index}-${slide.buttonTextColor || 'none'}`}
                    defaultValue={slide.buttonTextColor || ''}
                    onBlur={(e) => onChange(index, 'buttonTextColor', e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') onChange(index, 'buttonTextColor', (e.target as HTMLInputElement).value) }}
                    placeholder="默认"
                    className="flex-1 min-w-0 px-2 py-1 text-sm rounded theme-input"
                  />
                </div>
              </div>
            </div>
          </div>
        )
      })}

      {/* 轮播设置 */}
      <div className="mt-6 pt-6 border-t border-gray-200 dark:border-gray-700">
        <h4 className="font-medium text-gray-900 dark:text-white mb-3">轮播设置</h4>
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-gray-700 dark:text-gray-300">自动轮播</span>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={autoPlay}
                onChange={(e) => onToggle('autoPlay', e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-tech-accent/30 dark:peer-focus:ring-tech-accent/50 rounded-full peer dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-tech-accent"></div>
            </label>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-gray-700 dark:text-gray-300">显示指示器</span>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={showIndicators}
                onChange={(e) => onToggle('showIndicators', e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-tech-accent/30 dark:peer-focus:ring-tech-accent/50 rounded-full peer dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-tech-accent"></div>
            </label>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-gray-700 dark:text-gray-300">显示箭头</span>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={showArrows}
                onChange={(e) => onToggle('showArrows', e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-tech-accent/30 dark:peer-focus:ring-tech-accent/50 rounded-full peer dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-tech-accent"></div>
            </label>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">切换间隔 (毫秒)</label>
            <div className="flex items-center space-x-3">
              <span className="text-xs text-gray-500 dark:text-gray-400 min-w-[40px]">1s</span>
              <input
                type="range"
                min="1000"
                max="20000"
                step="500"
                value={interval}
                onChange={(e) => onIntervalChange(parseInt(e.target.value))}
                className="flex-1 h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer dark:bg-gray-700"
              />
              <span className="text-xs text-gray-500 dark:text-gray-400 min-w-[40px]">20s</span>
            </div>
            <div className="text-center mt-1">
              <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                {interval / 1000}秒
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default BannerCarouselEditor
