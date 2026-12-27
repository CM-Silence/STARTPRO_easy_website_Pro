/**
 * 动态更新网站favicon
 */
export const updateFavicon = (faviconUrl: string) => {
  if (typeof window === 'undefined') return

  const managedAttrSelector = "[data-managed='site-favicon']"
  const ensureLink = (rel: string, id?: string) => {
    let link = (id
      ? document.getElementById(id)
      : document.querySelector(`link[rel='${rel}']${managedAttrSelector}`)) as HTMLLinkElement | null

    if (!link) {
      // 若页面已有未标记的 rel 链接，直接复用并打标记，避免重复插入
      link = document.querySelector(`link[rel='${rel}']`) as HTMLLinkElement | null
    }
    if (!link) {
      link = document.createElement('link')
      link.rel = rel
      if (id) link.id = id
      link.setAttribute('data-managed', 'site-favicon')
      document.head.appendChild(link)
    } else {
      if (!link.hasAttribute('data-managed')) link.setAttribute('data-managed', 'site-favicon')
      if (link.rel !== rel) link.rel = rel
    }
    return link
  }

  // 未配置 favicon：不做任何兜底，移除我们注入/管理的 link，让浏览器按默认规则处理
  if (!faviconUrl) {
    document.querySelectorAll(`link${managedAttrSelector}`).forEach((el) => el.parentNode?.removeChild(el))
    return
  }

  let finalFaviconUrl = faviconUrl
  if (!faviconUrl.startsWith('/') && !faviconUrl.startsWith('http')) {
    finalFaviconUrl = `/${faviconUrl}`
  }

  // 创建/更新 favicon 元素（前台页面可能没有任何 <link rel="icon">）
  const faviconElement = ensureLink('icon', 'favicon')
  const shortcutIconElement = ensureLink('shortcut icon')
  const appleTouchIconElement = ensureLink('apple-touch-icon', 'apple-touch-icon')

  // 同一个图标保留稳定地址，让浏览器和图片缓存直接复用首屏已加载的资源。
  for (const element of [faviconElement, shortcutIconElement, appleTouchIconElement]) {
    if (element.getAttribute('href') !== finalFaviconUrl) element.href = finalFaviconUrl
  }
}

/**
 * 动态更新网站标题
 */
export const updateTitle = (title: string) => {
  if (typeof window === 'undefined') return

  document.title = title
}

/**
 * 动态更新Open Graph元信息
 */
export const updateOGMeta = (siteName: string, description: string, logoUrl?: string) => {
  if (typeof window === 'undefined') return

  // 由于Next.js已经配置了uploads代理，直接使用路径即可
  let finalLogoUrl = logoUrl
  if (logoUrl && !logoUrl.startsWith('/') && !logoUrl.startsWith('http')) {
    finalLogoUrl = `/${logoUrl}`
  }

  // 更新 og:title
  const ogTitle = document.querySelector('meta[property="og:title"]') as HTMLMetaElement
  if (ogTitle) {
    ogTitle.content = siteName
  }

  // 更新 og:description
  const ogDescription = document.querySelector('meta[property="og:description"]') as HTMLMetaElement
  if (ogDescription) {
    ogDescription.content = description
  }

  // 更新 og:image
  if (finalLogoUrl) {
    const ogImage = document.querySelector('meta[property="og:image"]') as HTMLMetaElement
    if (ogImage) {
      ogImage.content = finalLogoUrl
    }
  }

  // 更新页面描述
  const descriptionMeta = document.querySelector('meta[name="description"]') as HTMLMetaElement
  if (descriptionMeta) {
    descriptionMeta.content = description
  }
}
