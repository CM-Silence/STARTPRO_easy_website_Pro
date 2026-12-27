import React, { useState } from 'react'
import { ContentImage } from './ContentImage'
import { TemplateComponent } from '@/types/templates'

export const ImageTextHorizontalPreview: React.FC<{ component: TemplateComponent }> = ({ component }) => {
  const {
    title = '标题',
    description = '这是一段描述文字，用来展示图文组件的内容。',
    image = '',
    imagePosition = 'left',
    imageWidthPercent = 100,
    widthOption = 'full',
    backgroundColorOption = 'default'
  } = component.props || {}

  const [failedImage, setFailedImage] = useState<string>()

  const containerClass = widthOption === 'standard' ? 'max-w-screen-2xl mx-auto' : 'w-full'
  const componentClass =
    backgroundColorOption === 'transparent'
      ? 'image-text-horizontal-preview w-full p-4 md:p-10 rounded-2xl shadow-sm'
      : 'image-text-horizontal-preview bg-color-surface w-full p-4 md:p-10 rounded-2xl shadow-sm'

  const isImageLeft = imagePosition !== 'right'
  const layoutClass = `flex flex-col md:flex-row gap-5 md:gap-10 items-center ${
    isImageLeft ? '' : 'md:flex-row-reverse'
  }`
  const textSpacingClass = isImageLeft ? 'md:pl-8' : 'md:pr-8'

  const normalizedWidthPercent = Math.min(100, Math.max(40, Number(imageWidthPercent) || 100))
  const imageWrapperStyle: React.CSSProperties = {
    width: `${normalizedWidthPercent}%`,
    maxWidth: '100%',
    transition: 'width 200ms ease'
  }

  return (
    <div className={containerClass}>
      <div className={componentClass}>
        <div className={layoutClass}>
          <div className="w-full min-w-0 md:w-1/2 flex justify-center">
            <div style={imageWrapperStyle} className="w-full transition-all duration-200">
              {image ? (
                failedImage !== image ? (
                    <ContentImage
                      src={image}
                      alt={title}
                      sizes="(min-width: 768px) 50vw, 100vw"
                      className="w-full h-auto object-contain rounded-3xl shadow-lg"
                      style={{ aspectRatio: 'auto 16 / 9' }}
                      onError={() => setFailedImage(image)}
                    />
                  ) : (
                    <div className="w-full flex items-center justify-center py-12 text-text-muted">
                      <div className="text-center">
                        <div className="text-4xl mb-2 opacity-40">⚠️</div>
                        <p>图片加载失败，请检查链接</p>
                      </div>
                    </div>
                )
              ) : (
                <div className="w-full flex items-center justify-center py-12 border border-dashed border-theme-border rounded-3xl text-text-muted">
                  <div className="text-center">
                    <div className="text-4xl mb-2 opacity-40">🖼️</div>
                    <p>点击“编辑”上传图片</p>
                    <p className="text-sm mt-2">支持 JPG / PNG / GIF</p>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className={`w-full min-w-0 md:w-1/2 text-left ${textSpacingClass}`}>
            <h2 className="text-2xl md:text-3xl font-bold text-text-primary mb-3 md:mb-4 [overflow-wrap:anywhere]">{title}</h2>
            <p className="text-text-secondary leading-relaxed whitespace-pre-line [overflow-wrap:anywhere]">{description}</p>
          </div>
        </div>
      </div>
    </div>
  )
}
