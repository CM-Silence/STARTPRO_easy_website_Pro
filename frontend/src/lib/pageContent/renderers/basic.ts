import { marked } from 'marked'
import { resolveBannerHeight } from '@/lib/bannerHeight'
import { escapeHtml, renderHeading, renderParagraph, wrapSection } from '../utils'

export const renderHero = (component: any): string => {
  const { props = {} } = component
  const {
    title,
    subtitle,
    backgroundImage,
    buttonText,
    buttonLink,
    titleColorMode = 'default',
    customTitleColor = '',
    subtitleColorMode = 'default',
    customSubtitleColor = ''
  } = props
  const titleStyle = titleColorMode === 'custom' && customTitleColor ? ` style="color:${escapeHtml(customTitleColor)}"` : ''
  const subtitleStyle =
    subtitleColorMode === 'custom' && customSubtitleColor ? ` style="color:${escapeHtml(customSubtitleColor)}"` : ''
  const button = buttonText
    ? `<a class="hero-button" href="${escapeHtml(buttonLink || '#')}">${escapeHtml(buttonText)}</a>`
    : ''
  const bg = backgroundImage ? ` style="background-image:url('${escapeHtml(backgroundImage)}')"` : ''
  return wrapSection(
    'hero-section',
    `<div class="hero-content"${bg}>
      ${title ? `<h1${titleStyle}>${escapeHtml(title)}</h1>` : ''}
      ${subtitle ? `<p${subtitleStyle}>${escapeHtml(subtitle)}</p>` : ''}
      ${button}
    </div>`
  )
}

export const renderTextBlock = (component: any): string => {
  const { props = {} } = component
  const {
    title,
    content,
    alignment = 'left',
    widthOption = 'full',
    backgroundColorOption = 'default'
  } = props
  const alignClass = alignment ? ` align-${alignment}` : ''
  const rawContent = typeof content === 'string' ? content.trim() : ''
  const looksLikeHtml = /<\/?[a-z][\s\S]*>/i.test(rawContent)
  const htmlContent = rawContent ? (looksLikeHtml ? rawContent : marked.parse(rawContent)) : ''
  const widthClass = widthOption === 'standard' ? 'text-block__inner text-block__inner--standard' : 'text-block__inner'
  const panelClass =
    backgroundColorOption === 'transparent' ? 'text-block__panel text-block__panel--transparent' : 'text-block__panel text-block__panel--default'
  return wrapSection(
    `text-block${alignClass}`,
    `<div class="${widthClass}"><div class="${panelClass}">${renderHeading('h2', title)}${
      htmlContent ? `<div class="text-body prose prose-lg max-w-none">${htmlContent}</div>` : ''
    }</div></div>`
  )
}

export const renderImageBlock = (component: any): string => {
  const { props = {} } = component
  const { src, alt, caption, linkUrl, linkTarget } = props
  const image = src ? `<img src="${escapeHtml(src)}" alt="${escapeHtml(alt || '')}" />` : ''
  const linkedImage =
    image && linkUrl
      ? `<a href="${escapeHtml(linkUrl)}"${
          linkTarget === '_blank' ? ' target="_blank" rel="noopener noreferrer"' : ''
        }>${image}</a>`
      : image
  return wrapSection(
    'image-block',
    `<figure>
      ${linkedImage}
      ${caption ? `<figcaption>${escapeHtml(caption)}</figcaption>` : ''}
    </figure>`
  )
}

export const renderBannerCarousel = (component: any): string => {
  const { props = {} } = component
  const {
    banners = [],
    slides = [],
    titleColorMode = 'default',
    customTitleColor = '',
    subtitleColorMode = 'default',
    customSubtitleColor = ''
  } = props
  const list = Array.isArray(banners) && banners.length > 0 ? banners : slides
  const height = props.imageHeightMode === 'custom' ? resolveBannerHeight(props.bannerHeight) : undefined
  const output = (list || [])
    .map((banner: any) => {
      const image = banner.image || banner.src || ''
      const videoUrl = banner.videoUrl?.trim()
      const mediaStyle = height ? ` style="width:100%;height:${height}px;object-fit:${banner.mediaType === 'video' ? 'contain' : 'cover'}"` : ''
      const media = banner.mediaType === 'video'
        ? videoUrl && `<video src="${escapeHtml(videoUrl)}"${mediaStyle} controls muted playsinline preload="none"></video>`
        : image && `<img src="${escapeHtml(image)}" alt="${escapeHtml(banner.alt || '')}"${mediaStyle} />`
      const resolvedTitleColor =
        banner.titleColor ||
        (titleColorMode === 'custom' && customTitleColor ? customTitleColor : '')
      const resolvedDescColor =
        banner.descriptionColor ||
        (subtitleColorMode === 'custom' && customSubtitleColor ? customSubtitleColor : '')
      const titleStyle = resolvedTitleColor ? ` style="color:${escapeHtml(resolvedTitleColor)}"` : ''
      const descStyle = resolvedDescColor ? ` style="color:${escapeHtml(resolvedDescColor)}"` : ''
      return `<div class="banner-slide">
      ${media || ''}
      ${banner.title ? `<h3${titleStyle}>${escapeHtml(banner.title)}</h3>` : ''}
      ${banner.description ? `<p${descStyle}>${escapeHtml(banner.description)}</p>` : ''}
    </div>`
    })
    .join('')
  return wrapSection('banner-carousel', output || '<div class="banner-slide empty"></div>')
}
