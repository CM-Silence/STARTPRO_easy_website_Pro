import React, { useState } from 'react'
import { ContentImage } from './ContentImage'
import { TemplateComponent } from '@/types/templates'

export const ImageBlockPreview: React.FC<{ component: TemplateComponent }> = ({ component }) => {
  const {
    src,
    alt,
    caption,
    linkUrl,
    linkTarget = '_self',
    widthOption = 'full',
    backgroundColorOption = 'default'
  } = component.props || {}

  const containerClass = widthOption === 'standard' ? 'max-w-screen-2xl mx-auto' : 'w-full'
  const componentClass =
    backgroundColorOption === 'transparent'
      ? 'image-block-preview w-full h-full'
      : 'image-block-preview bg-color-surface w-full h-full'

  const [failedImage, setFailedImage] = useState<string>()
  const imageElement = (
    <ContentImage
      src={src}
      alt={alt || '图片'}
      className="image-block-image w-full h-full object-cover"
      style={{ aspectRatio: 'auto 16 / 9' }}
      onError={() => setFailedImage(src)}
    />
  )

  const wrappedImage = linkUrl ? (
    <a
      href={linkUrl}
      target={linkTarget}
      rel={linkTarget === '_blank' ? 'noopener noreferrer' : undefined}
      className="block"
    >
      {imageElement}
    </a>
  ) : (
    imageElement
  )

  return (
    <div className={containerClass}>
      <div className={componentClass}>
        <div className="relative w-full h-full">
          {src ? (
            <div className="relative w-full h-full">
              {failedImage !== src ? wrappedImage : (
                <div className="w-full h-full flex items-center justify-center">
                  <div className="text-center">
                    <div className="text-4xl mb-2 opacity-40">⚠️</div>
                    <p className="text-text-primary">图片加载失败</p>
                    <p className="text-sm text-text-secondary mt-1">请检查图片地址</p>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <div className="text-center">
                <div className="text-6xl mb-4 opacity-40">🖼️</div>
                <p className="text-text-muted font-medium">点击添加图片</p>
                <p className="text-sm text-text-muted mt-2">支持 JPG, PNG, GIF 格式</p>
              </div>
            </div>
          )}
          {caption && src && failedImage !== src && (
            <div className="mt-4 text-center">
              <p className="text-text-muted italic">{caption}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
