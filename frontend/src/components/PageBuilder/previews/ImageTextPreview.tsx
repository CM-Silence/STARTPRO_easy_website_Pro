import React, { useState } from 'react'
import { ContentImage } from './ContentImage'
import { TemplateComponent } from '@/types/templates'

export const ImageTextPreview: React.FC<{ component: TemplateComponent }> = ({ component }) => {
  const {
    title = '标题',
    description = '这是一段描述文字，用来展示图文组件的内容。',
    image = '',
    imageWidthPercent = 100,
    alignment = 'left',
    widthOption = 'full',
    backgroundColorOption = 'default'
  } = component.props || {}

  const [failedImage, setFailedImage] = useState<string>()

  const containerClass = widthOption === 'standard' ? 'max-w-screen-2xl mx-auto' : 'w-full'
  const componentClass =
    backgroundColorOption === 'transparent'
      ? 'image-text-preview w-full h-full rounded-lg shadow-sm'
      : 'image-text-preview bg-color-surface w-full h-full rounded-lg shadow-sm'

  const normalizedWidthPercent = Math.min(100, Math.max(40, Number(imageWidthPercent) || 100))
  const imageWrapperStyle: React.CSSProperties = {
    width: `${normalizedWidthPercent}%`,
    maxWidth: '100%',
    transition: 'width 200ms ease'
  }

  const textPaddingClass = widthOption === 'full' ? 'px-4 md:px-6 lg:px-8' : 'px-4 md:px-8'
  const imagePaddingClass = widthOption === 'full' ? 'px-4 md:px-6 lg:px-8 pb-8' : 'px-4 md:px-8 pb-5 md:pb-8'
  const alignClass = alignment === 'center' ? 'text-center' : alignment === 'right' ? 'text-right' : 'text-left'

  return (
    <div className={containerClass}>
      <div className={componentClass}>
        <div className="w-full">
          <div className={`image-text-copy ${textPaddingClass} pt-5 md:pt-8 pb-4 ${alignClass}`}>
            <h2 className="text-2xl md:text-3xl font-bold text-text-primary mb-3 md:mb-4 [overflow-wrap:anywhere]">{title}</h2>
            <p className="text-text-secondary leading-relaxed whitespace-pre-line [overflow-wrap:anywhere]">{description}</p>
          </div>

          <div className={`${imagePaddingClass} flex justify-center`}>
            <div style={imageWrapperStyle} className="w-full transition-all duration-200">
              {image ? (
                failedImage !== image ? (
                    <ContentImage
                      src={image}
                      alt={title}
                      sizes="100vw"
                      className="w-full h-auto object-contain"
                      style={{ aspectRatio: 'auto 16 / 9' }}
                      onError={() => setFailedImage(image)}
                    />
                  ) : (
                    <div className="w-full flex items-center justify-center py-16 text-text-muted">
                      <div className="text-center">
                        <div className="text-4xl mb-2 opacity-40">⚠️</div>
                        <p>图片加载失败，请检查链接</p>
                      </div>
                    </div>
                )
              ) : (
                <div className="w-full flex items-center justify-center py-16 border border-dashed border-theme-border text-text-muted">
                  <div className="text-center">
                    <div className="text-4xl mb-2 opacity-40">🖼️</div>
                    <p>点击“编辑”上传图片</p>
                    <p className="text-sm mt-2">支持 JPG / PNG / GIF</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
