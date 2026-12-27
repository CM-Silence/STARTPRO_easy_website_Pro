// Simple helpers to keep pages routes slimmer and ensure consistent HTML generation

const { escapeHtml, wrapSection, renderHeading, renderParagraph, renderList, renderComponents } = require('./sharedPageRenderers')

// Basic renderers (kept concise; align with frontend list for consistency)
const renderers = {
  'hero': (c) => {
    const p = c.props || {}
    const bg = p.backgroundImage ? ` style="background-image:url('${escapeHtml(p.backgroundImage)}')"` : ''
    const btn = p.buttonText ? `<a class="hero-button" href="${escapeHtml(p.buttonLink || '#')}">${escapeHtml(p.buttonText)}</a>` : ''
    return wrapSection(
      'hero-section',
      `<div class="hero-content"${bg}>${renderHeading('h1', p.title)}${renderParagraph(p.subtitle)}${btn}</div>`
    )
  },
  'text-block': (c) => {
    const p = c.props || {}
    return wrapSection('text-block', `${renderHeading('h2', p.title)}${p.content ? `<div class="text-body">${p.content}</div>` : ''}`)
  },
  'image-block': (c) => {
    const p = c.props || {}
    return wrapSection(
      'image-block',
      `<figure>${p.src ? `<img src="${escapeHtml(p.src)}" alt="${escapeHtml(p.alt || '')}" />` : ''}${
        p.caption ? `<figcaption>${escapeHtml(p.caption)}</figcaption>` : ''
      }</figure>`
    )
  },
  'feature-grid': (c) => {
    const p = c.props || {}
    const items = (p.features || [])
      .map(
        (f) => `<div class="feature-item">${renderHeading('h3', f.title)}${renderParagraph(f.description)}</div>`
      )
      .join('')
    return wrapSection(
      'feature-grid',
      `${renderHeading('h2', p.title)}${renderParagraph(p.subtitle)}<div class="feature-grid__items">${items}</div>`
    )
  },
  'feature-grid-large': (c) => renderers['feature-grid'](c),
  'pricing-cards': (c) => {
    const p = c.props || {}
    const items = (p.plans || [])
      .map(
        (plan) => `<div class="price-card${plan.recommended ? ' price-card--featured' : ''}">
      ${renderHeading('h3', plan.name)}
      <div class="price-card__price">${escapeHtml(plan.price || '0')}${plan.period ? `/${escapeHtml(plan.period)}` : ''}</div>
      ${renderList(plan.features)}
    </div>`
      )
      .join('')
    return wrapSection(
      'pricing-section',
      `${renderHeading('h2', p.title)}${renderParagraph(p.subtitle)}<div class="pricing-grid">${items}</div>`
    )
  },
  'contact-form': (c) => {
    const p = c.props || {}
    const inputs = (p.fields || [])
      .map((field) => {
        const req = field.required ? ' required' : ''
        if (field.type === 'textarea') {
          return `<div class="form-group"><label>${escapeHtml(field.label || field.name || '')}${
            field.required ? ' *' : ''
          }</label><textarea name="${escapeHtml(field.name || '')}"${req}></textarea></div>`
        }
        return `<div class="form-group"><label>${escapeHtml(field.label || field.name || '')}${
          field.required ? ' *' : ''
        }</label><input type="${escapeHtml(field.type || 'text')}" name="${escapeHtml(field.name || '')}"${req} /></div>`
      })
      .join('')
    return wrapSection(
      'contact-form',
      `${renderHeading('h2', p.title)}${renderParagraph(p.subtitle)}<form>${inputs}<button type="submit">提交</button></form>`
    )
  },
  'team-grid': (c) => {
    const p = c.props || {}
    const items = (p.members || [])
      .map(
        (m) => `<div class="team-member">
      ${m.avatar ? `<img src="${escapeHtml(m.avatar)}" alt="${escapeHtml(m.name || '')}" />` : ''}
      ${renderHeading('h3', m.name)}
      ${m.role ? `<p class="team-member__role">${escapeHtml(m.role)}</p>` : ''}
      ${renderParagraph(m.bio)}
    </div>`
      )
      .join('')
    return wrapSection(
      'team-grid',
      `${renderHeading('h2', p.title)}${renderParagraph(p.subtitle)}<div class="team-grid__items">${items}</div>`
    )
  },
  'call-to-action': (c) => {
    const p = c.props || {}
    const titleColorMode = p.titleColorMode || 'default'
    const customTitleColor = p.customTitleColor || ''
    const subtitleColorMode = p.subtitleColorMode || 'default'
    const customSubtitleColor = p.customSubtitleColor || ''
    const buttonColorMode = p.buttonColorMode || 'default'
    const customButtonColor = p.customButtonColor || ''
    const titleColor = titleColorMode === 'custom' && customTitleColor ? customTitleColor : ''
    const subtitleColor = subtitleColorMode === 'custom' && customSubtitleColor ? customSubtitleColor : ''
    const buttonColor = buttonColorMode === 'custom' && customButtonColor ? customButtonColor : ''
    const titleStyle = titleColor ? ` style="color:${escapeHtml(titleColor)}"` : ''
    const subtitleStyle = subtitleColor ? ` style="color:${escapeHtml(subtitleColor)}"` : ''
    const btnStyle = buttonColor ? ` style="color:${escapeHtml(buttonColor)}"` : ''
    const btn = p.buttonText ? `<a class="cta-button" href="${escapeHtml(p.buttonLink || '#')}"${btnStyle}>${escapeHtml(p.buttonText)}</a>` : ''
    const style = p.backgroundColor ? ` style="background-color:${escapeHtml(p.backgroundColor)}"` : ''
    return wrapSection(
      'call-to-action',
      `<div class="cta-content"${style}>${p.title ? `<h2${titleStyle}>${escapeHtml(p.title)}</h2>` : ''}${p.subtitle ? `<p${subtitleStyle}>${escapeHtml(p.subtitle)}</p>` : ''}${btn}</div>`
    )
  },
  'faq-section': (c) => {
    const p = c.props || {}
    const items = (p.faqs || [])
      .map((faq) => `<div class="faq-item">${renderHeading('h3', faq.question)}${renderParagraph(faq.answer)}</div>`)
      .join('')
    return wrapSection('faq-section', `${renderHeading('h2', p.title)}${renderParagraph(p.subtitle)}${items}`)
  },
  'stats-section': (c) => {
    const p = c.props || {}
    const items = (p.stats || [])
      .map(
        (s) => `<div class="stat-item">
      ${renderHeading('h3', s.label)}
      <p class="stat-value">${escapeHtml(s.value || '')}</p>
      ${renderParagraph(s.description)}
    </div>`
      )
      .join('')
    return wrapSection(
      'stats-section',
      `${renderHeading('h2', p.title)}${renderParagraph(p.subtitle)}<div class="stats-grid">${items}</div>`
    )
  },
  'timeline': (c) => {
    const p = c.props || {}
    const items = (p.events || [])
      .map(
        (event) => `<div class="timeline-item">
      ${renderHeading('h3', event.title)}
      ${event.date ? `<p class="timeline-date">${escapeHtml(event.date)}</p>` : ''}
      ${renderParagraph(event.description)}
    </div>`
      )
      .join('')
    return wrapSection('timeline', `${renderHeading('h2', p.title)}${renderParagraph(p.subtitle)}<div class="timeline-items">${items}</div>`)
  },
  'cyber-timeline': (c) => renderers['timeline'](c),
  'cyber-showcase': (c) => {
    const p = c.props || {}
    const cards = (p.items || [])
      .map(
        (item) => `<div class="cyber-showcase__item">
      ${renderHeading('h3', item.title)}
      ${renderParagraph(item.description)}
      ${item.image ? `<img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.title || '')}" />` : ''}
    </div>`
      )
      .join('')
    return wrapSection(
      'cyber-showcase',
      `${renderHeading('h2', p.title)}${renderParagraph(p.subtitle)}<div class="cyber-showcase__grid">${cards}</div>`
    )
  },
  'cyber-super-card': (c) => {
    const p = c.props || {}
    return wrapSection(
      'cyber-super-card',
      `<div class="cyber-super-card__body">${renderHeading('h2', p.title)}${renderParagraph(p.subtitle)}${
        p.content ? `<div class="cyber-super-card__content">${p.content}</div>` : ''
      }${p.image ? `<img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.title || '')}" />` : ''}</div>`
    )
  },
  'testimonials': (c) => {
    const p = c.props || {}
    const items = (p.testimonials || [])
      .map(
        (t) => `<blockquote class="testimonial">${renderParagraph(t.quote)}${t.author ? `<cite>${escapeHtml(t.author)}</cite>` : ''}</blockquote>`
      )
      .join('')
    return wrapSection('testimonials', `${renderHeading('h2', p.title)}${renderParagraph(p.subtitle)}${items}`)
  },
  'news-list': (c) => {
    const p = c.props || {}
    const listItems = Array.isArray(p.items) && p.items.length > 0 ? p.items : (Array.isArray(p.articles) ? p.articles : [])
    const list = listItems
      .map(
        (n) => `<article class="news-item">${
          n.image
            ? `<div class="news-item-image"><img src="${escapeHtml(n.image)}" alt="${escapeHtml(n.title || '')}" loading="lazy" /></div>`
            : ''
        }${renderHeading('h3', n.title)}${
          n.date ? `<p class="news-date">${escapeHtml(n.date)}</p>` : ''
        }${renderParagraph(n.excerpt || n.summary)}</article>`
      )
      .join('')
    return wrapSection('news-list', `${renderHeading('h2', p.title)}${renderParagraph(p.subtitle)}${list}`)
  },
  'logo-wall': (c) => {
    const p = c.props || {}
    const items = (p.logos || []).map((logo) => `<div class="logo-item">${logo ? `<img src="${escapeHtml(logo)}" alt="logo" />` : ''}</div>`).join('')
    return wrapSection('logo-wall', `<div class="logo-wall__items">${items}</div>`)
  },
  'logo-scroll': (c) => {
    const p = c.props || {}
    const items = (p.logos || []).map((logo) => `<div class="logo-scroll__item">${logo ? `<img src="${escapeHtml(logo)}" alt="logo" />` : ''}</div>`).join('')
    return wrapSection('logo-scroll', `<div class="logo-scroll__track">${items}</div>`)
  },
  'banner-carousel': (c) => {
    const p = c.props || {}
    const slides = Array.isArray(p.banners) && p.banners.length ? p.banners : p.slides
    const value = typeof p.bannerHeight === 'string' && p.bannerHeight.trim() ? Number(p.bannerHeight) : p.bannerHeight
    const height = Number.isFinite(value) ? Math.max(120, Math.min(1200, Math.round(value))) : 480
    const items = (Array.isArray(slides) ? slides : []).map((slide) => {
      const videoUrl = slide.videoUrl?.trim()
      const image = slide.image || slide.src
      const mediaStyle = p.imageHeightMode === 'custom'
        ? ` style="width:100%;height:${height}px;object-fit:${slide.mediaType === 'video' ? 'contain' : 'cover'}"`
        : ''
      const media = slide.mediaType === 'video'
        ? videoUrl && `<video src="${escapeHtml(videoUrl)}"${mediaStyle} controls muted playsinline preload="none"></video>`
        : image && `<img src="${escapeHtml(image)}" alt="${escapeHtml(slide.alt || '')}"${mediaStyle} />`
      return `<div class="banner-slide">${media || ''}${renderHeading('h3', slide.title)}${renderParagraph(slide.description)}</div>`
    }).join('')
    return wrapSection('banner-carousel', items)
  },
  'link-block': (c) => {
    const p = c.props || {}
    const items = (p.links || [])
      .map((link) => `<li><a href="${escapeHtml(link.href || '#')}">${escapeHtml(link.label || link.text || '')}</a></li>`)
      .join('')
    return wrapSection('link-block', `${renderHeading('h3', p.title)}<ul class="link-block__list">${items}</ul>`)
  },
  'video-player': (c) => {
    const p = c.props || {}
    return wrapSection(
      'video-player',
      `${renderHeading('h2', p.title)}${renderParagraph(p.description)}<video controls ${
        p.poster ? `poster="${escapeHtml(p.poster)}"` : ''
      }>${p.url ? `<source src="${escapeHtml(p.url)}" />` : ''}</video>`
    )
  },
  'raw-html': (c) => {
    const p = c.props || {}
    const html = p.html || ''
    const baseClass = p.className || 'raw-html-block'
    // 复杂 HTML 保持原样，不做样式作用域，避免破坏全局选择器/脚本
    return wrapSection(`${baseClass} raw-html-section`, html)
  }
}

const parseTemplateData = (raw) => {
  if (!raw) return null
  if (typeof raw === 'object') return raw
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw)
    } catch (err) {
      console.error('parseTemplateData error', err)
      return null
    }
  }
  return null
}

module.exports = {
  generateHtmlFromComponents: components => renderComponents(components, renderers),
  parseTemplateData
}
