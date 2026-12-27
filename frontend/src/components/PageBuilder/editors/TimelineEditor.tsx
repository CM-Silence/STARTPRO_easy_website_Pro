import { sanitizeInlineSvg } from '../previews/common'
import React from 'react'
import { Plus, Trash2, Image as ImageIcon } from 'lucide-react'
import { AssetPickerTarget } from '../hooks/useAssetPicker'

interface TimelineEditorProps {
  events: any[]
  onAdd: () => void
  onChange: (index: number, fieldKey: string, value: any) => void
  onRemove: (index: number) => void
  renderMoveControls?: (index: number) => React.ReactNode
  openAssetPicker: (target: AssetPickerTarget, currentValue?: string) => void
  isAssetUrl: (value?: string) => boolean
  isSvgMarkup: (value?: string) => boolean
}

const TimelineEditor: React.FC<TimelineEditorProps> = ({
  events,
  onAdd,
  onChange,
  onRemove,
  renderMoveControls,
  openAssetPicker,
  isAssetUrl,
  isSvgMarkup
}) => {
  return (
    <div className="mb-6">
      <div className="flex items-center justify-between mb-3">
        <h4 className="font-medium text-theme-text">时间线事件</h4>
        <button
          onClick={onAdd}
          className="flex items-center space-x-1 px-3 py-1 text-sm bg-semantic-cta-primary text-semantic-cta-text rounded-lg hover:shadow-md transition-shadow"
        >
          <Plus className="w-3 h-3" />
          <span>新增事件</span>
        </button>
      </div>

      {events.map((event: any, index: number) => (
        <div key={index} className="p-3 border border-theme-divider rounded-lg space-y-2 mb-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-theme-text">事件 {index + 1}</span>
            {renderMoveControls?.(index)}
            <button onClick={() => onRemove(index)} className="p-1 text-theme-error hover:bg-theme-surfaceAlt">
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={event.date || ''}
              onChange={(e) => onChange(index, 'date', e.target.value)}
              placeholder="年份/日期"
              className="px-2 py-1 text-sm border border-theme-border rounded theme-input"
            />
            <div className="space-y-1">
              {event.icon && (
                <div className="flex items-center space-x-2">
                  {isAssetUrl(event.icon) ? (
                    <div className="flex items-center space-x-2">
                      <div className="w-8 h-8 border border-theme-divider rounded flex items-center justify-center bg-theme-surface">
                        <img
                          src={event.icon}
                          alt="图标预览"
                          className="w-full h-full object-contain"
                          onError={(e) => {
                            const target = e.target as HTMLImageElement
                            target.style.display = 'none'
                          }}
                        />
                      </div>
                      <span className="text-xs text-theme-textSecondary">资源预览</span>
                    </div>
                  ) : isSvgMarkup(event.icon) ? (
                    <div className="flex items-center space-x-2">
                      <div
                        className="w-6 h-6 flex items-center justify-center"
                        dangerouslySetInnerHTML={{
                          __html: sanitizeInlineSvg(event.icon)
                        }}
                      />
                      <span className="text-xs text-theme-textSecondary">SVG 图标</span>
                    </div>
                  ) : null}
                </div>
              )}
              {!isSvgMarkup(event.icon) && (
                <input
                  type="text"
                  value={event.icon || ''}
                  onChange={(e) => onChange(index, 'icon', e.target.value)}
                  placeholder="图标 (emoji / SVG / 资源 URL)"
                  className="w-full px-2 py-1 text-sm border border-theme-border rounded theme-input"
                />
              )}
              <div className="text-xs text-theme-textSecondary">支持 emoji、SVG 或上传图标</div>
              <button
                type="button"
                onClick={() => openAssetPicker({ fieldKey: 'icon', arrayKey: 'events', arrayIndex: index }, event.icon)}
                className="flex items-center space-x-1 px-2 py-1 text-xs rounded border border-theme-divider bg-theme-surfaceAlt text-theme-textSecondary hover:bg-theme-surface transition-colors"
              >
                <ImageIcon className="w-3 h-3" />
                <span>资源库选择</span>
              </button>
            </div>
          </div>
          <input
            type="text"
            value={event.title || ''}
            onChange={(e) => onChange(index, 'title', e.target.value)}
            placeholder="事件标题"
            className="w-full px-2 py-1 text-sm border border-theme-border rounded theme-input"
          />
          <textarea
            value={event.description || ''}
            onChange={(e) => onChange(index, 'description', e.target.value)}
            placeholder="事件描述"
            rows={2}
            className="w-full px-2 py-1 text-sm border border-theme-border rounded theme-input resize-none"
          />
        </div>
      ))}
    </div>
  )
}

export default TimelineEditor
