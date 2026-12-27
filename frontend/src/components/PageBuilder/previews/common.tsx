import { cleanSvg } from '@/components/PageHtml'
import { normalizeColor } from '@/styles/themeColors'
import React from 'react'

const assetUrlRegex = /\.(png|jpe?g|gif|webp|svg|avif)$/i

export const isAssetUrl = (value?: string) => {
  if (!value || typeof value !== 'string') return false
  const trimmed = value.trim()
  if (!trimmed) return false
  if (trimmed.startsWith('data:')) return true
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('//')) return true
  if (trimmed.startsWith('/uploads/') || trimmed.startsWith('/system-default/')) return true
  if (trimmed.startsWith('/')) return assetUrlRegex.test(trimmed)
  return assetUrlRegex.test(trimmed)
}

export const isInlineSvg = (value?: string) => {
  if (!value || typeof value !== 'string') return false
  return value.trim().startsWith('<svg')
}

export const sanitizeInlineSvg = (value: string, tint = false) => {
  let svg = value
    .replace(/\\n/g, '')
    .replace(/\\"/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/<svg\b[^>]*>/i, root => root
      .replace(/\s(width|height)="[^"]*"/g, ' $1="100%"')
      .replace(/^<svg(?![^>]*\sfill=)/i, '<svg fill="currentColor"'))
  // 素材自带的多色图保留原貌，编辑器指定统一颜色时才覆盖实色填充或描边。
  if (tint) {
    svg = svg.replace(/[\s/](fill|stroke)=(['"])(?!none|url\(|transparent)([^'"]*)\2/gi, ' $1="currentColor"')
  }
  return cleanSvg(svg)
}

export const getIconColorStyle = (props?: Record<string, any>) => {
  const color = normalizeColor(props?.iconColor, '')
  if (props?.iconColorMode === 'custom' && color) {
    return { color: `color-mix(in srgb, var(--color-primary) 85%, ${color})` }
  }
  return undefined
}

export const renderIconVisual = (
  iconValue: any,
  {
    wrapperClassName = 'w-10 h-10 flex items-center justify-center',
    imageClassName = 'w-full h-full object-contain',
    colorStyle
  }: {
    wrapperClassName?: string
    imageClassName?: string
    colorStyle?: React.CSSProperties
  } = {}
) => {
  const useCustomColor = Boolean(colorStyle && colorStyle.color)

  if (typeof iconValue === 'string') {
    if (isAssetUrl(iconValue)) {
      if (useCustomColor) {
        return (
          <div
            className={wrapperClassName}
            style={{
              backgroundColor: colorStyle?.color || 'currentColor',
              WebkitMaskImage: `url(${iconValue})`,
              maskImage: `url(${iconValue})`,
              WebkitMaskRepeat: 'no-repeat',
              maskRepeat: 'no-repeat',
              WebkitMaskPosition: 'center',
              maskPosition: 'center',
              WebkitMaskSize: 'contain',
              maskSize: 'contain'
            }}
          />
        )
      }
      return (
        <img
          src={iconValue}
          alt="图标"
          className={imageClassName}
          onError={(e) => {
            const target = e.target as HTMLImageElement
            target.style.display = 'none'
          }}
        />
      )
    }

    if (isInlineSvg(iconValue)) {
      return (
        <div
          className={wrapperClassName}
          style={colorStyle}
          dangerouslySetInnerHTML={{ __html: sanitizeInlineSvg(iconValue, useCustomColor) }}
        />
      )
    }

    return (
      <span className="text-2xl" style={colorStyle}>
        {iconValue}
      </span>
    )
  }

  return <div className={wrapperClassName} />
}
