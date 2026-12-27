const { componentWidthPercent } = require('./componentWidth')

const escapeHtml = (value) => {
  if (value === null || value === undefined) return ''
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

const wrapSection = (className, inner) => `<section class="${escapeHtml(className)}">${inner}</section>`
const renderHeading = (tag, text) => (text ? `<${tag}>${escapeHtml(text)}</${tag}>` : '')
const renderParagraph = (text) => (text ? `<p>${escapeHtml(text)}</p>` : '')
const renderList = (items) =>
  Array.isArray(items) && items.length > 0
    ? `<ul>${items.map((i) => `<li>${escapeHtml(i)}</li>`).join('')}</ul>`
    : ''

const renderImageText = (component) => {
  const { props = {} } = component
  const { title, description, content, image, imageAlt, align, alignment = 'left' } = props
  const imagePart = image
    ? `<div class="image-text__image"><img src="${escapeHtml(image)}" alt="${escapeHtml(imageAlt || '')}" /></div>`
    : ''
  const textAlign = alignment === 'center' ? 'center' : alignment === 'right' ? 'right' : 'left'
  const textContent = content || description
  const textBlock = `${renderHeading('h2', title)}${renderParagraph(textContent)}`
  return wrapSection(
    `image-text ${align === 'right' ? 'image-right' : 'image-left'}`,
    `<div class="image-text__content" style="text-align:${textAlign}">${textBlock}</div>${imagePart}`
  )
}

const renderImageTextHorizontal = (component) => {
  const { props = {} } = component
  const { title, content, description, image, imageAlt } = props
  return wrapSection(
    'image-text-horizontal',
    `<div class="image-text-horizontal__media">
      ${image ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(imageAlt || '')}" />` : ''}
    </div>
    <div class="image-text-horizontal__content">
      ${renderHeading('h2', title)}
      ${renderParagraph(content || description)}
    </div>`
  )
}

const renderTable = (component) => {
  const { props = {} } = component
  const {
    title,
    columns = [],
    rows = [],
    backgroundColorOption = 'default',
    widthOption = 'full'
  } = props

  const rowKeys =
    Array.isArray(rows) && rows.length > 0
      ? Array.from(new Set(rows.flatMap((row) => Object.keys(row || {}))))
      : []

  const columnsFromProps = Array.isArray(columns) ? columns : []
  const safeColumnsBase = columnsFromProps.length > 0 ? [...columnsFromProps] : []
  const existingKeys = new Set(safeColumnsBase.map(col => col.key).filter(Boolean))

  // 将 rows 中新增的列 key 合并到 columns，避免 columns 未同步时漏渲染
  rowKeys.forEach(key => {
    if (!existingKeys.has(key)) {
      safeColumnsBase.push({ key, label: key, align: 'left' })
    }
  })

  const safeColumns =
    safeColumnsBase.length > 0
      ? safeColumnsBase
      : [
          { key: 'item', label: '名称', align: 'left' },
          { key: 'value', label: '数值', align: 'center' },
          { key: 'status', label: '状态', align: 'right' }
        ]

  const safeRows = Array.isArray(rows) ? rows : []

  const header = safeColumns
    .map(
      (col) =>
        `<th class="table-block__th${col.align ? ` align-${escapeHtml(col.align)}` : ''}">${escapeHtml(col.label || col.key || '')}</th>`
    )
    .join('')

  const body =
    safeRows.length > 0
      ? safeRows
          .map(
            (row) =>
              `<tr>${safeColumns
                .map((col) => {
                  const value = row?.[col.key]
                  return `<td class="table-block__td${col.align ? ` align-${escapeHtml(col.align)}` : ''}">${escapeHtml(
                    value ?? ''
                  )}</td>`
                })
                .join('')}</tr>`
          )
          .join('')
      : `<tr><td class="table-block__td" colspan="${safeColumns.length}"></td></tr>`

  return wrapSection(
    `table-block ${backgroundColorOption === 'transparent' ? 'table-block--transparent' : 'table-block--default'} ${
      widthOption === 'standard' ? 'table-block--standard' : ''
    }`,
    `${title ? `<h3 class="table-block__title">${escapeHtml(title)}</h3>` : ''}<div class="table-block__wrapper"><table class="table-block__table"><thead><tr>${header}</tr></thead><tbody>${body}</tbody></table></div>`
  )
}

// HTML 兜底渲染：用原生 <details>/<summary> 免 JS 实现折叠（与 React 预览视觉不一致属既有体系现状）
const renderAccordion = (component) => {
  const { props = {} } = component
  const { title, subtitle, items = [] } = props
  const rendered = (Array.isArray(items) ? items : [])
    .map((item) => {
      const meta = (Array.isArray(item.meta) ? item.meta : [])
        .map((m) => `<span class="accordion__meta-item">${escapeHtml(m.text || '')}</span>`)
        .join('')
      return `<details class="accordion__item">
      <summary class="accordion__summary">
        <span class="accordion__title">${escapeHtml(item.title || '')}</span>
        <span class="accordion__meta">${meta}</span>
      </summary>
      <div class="accordion__body">${item.content || ''}</div>
    </details>`
    })
    .join('')
  return wrapSection('accordion', `${renderHeading('h2', title)}${renderParagraph(subtitle)}${rendered}`)
}

const renderFeatureGridMulti = (component) => {
  const { props = {} } = component
  const { title, subtitle, features = [] } = props
  const items = features
    .map((f) => {
      const subItems = (f.items || [])
        .map(
          (item) =>
            `<li>${item.icon && !item.icon.trim().startsWith('<svg')
              ? `<img class="feature-grid-multi__icon" src="${escapeHtml(item.icon)}" alt="" />`
              : ''}${escapeHtml(item.text || '')}</li>`
        )
        .join('')
      const icon = f.icon && !f.icon.trim().startsWith('<svg')
        ? `<img class="feature-grid-multi__icon" src="${escapeHtml(f.icon)}" alt="" />`
        : ''
      return `<div class="feature-item feature-grid-multi__card">
      <h3 class="feature-grid-multi__title">${icon}${escapeHtml(f.title || '')}</h3>
      <ul class="feature-grid-multi__list">${subItems}</ul>
    </div>`
    })
    .join('')
  return wrapSection('feature-grid-multi', `${renderHeading('h2', title)}${renderParagraph(subtitle)}<div class="feature-grid__items">${items}</div>`)
}

function renderProductCards({ props = {} }) {
  const cards = Array.isArray(props.cards) ? props.cards : []
  const button = (text, href) => text ? `<a href="${escapeHtml(href || '#')}">${escapeHtml(text)}</a>` : ''
  return wrapSection('product-showcase-card', cards.map(card => `<article>
    ${renderParagraph(card.eyebrow)}${renderHeading('h2', card.title)}${renderParagraph(card.subtitle)}
    ${renderParagraph(card.badgeText)}
    ${button(card.primaryButtonText, card.primaryButtonLink)}${button(card.secondaryButtonText, card.secondaryButtonLink)}
    ${card.image ? `<img src="${escapeHtml(card.image)}" alt="${escapeHtml(card.title || '')}" />` : ''}
  </article>`).join(''))
}

// News entries are loaded at runtime. Static HTML carries the stored section
// heading; the interactive React renderer supplies the current page of results.
function renderNewsIndex({ props = {} }) {
  return wrapSection('news-index', renderHeading('h2', props.title) + renderParagraph(props.subtitle))
}

const shared = {
  'image-text': renderImageText,
  'image-text-horizontal': renderImageTextHorizontal,
  'feature-grid-multi': renderFeatureGridMulti,
  'table': renderTable,
  'accordion': renderAccordion,
  'news-index': renderNewsIndex,
  'product-showcase-card': renderProductCards,
  'service-grid': (c) => {
    const p = c.props || {}
    const items = (p.services || [])
      .map((s) => `<div class="service-card">${renderHeading('h3', s.title)}${renderParagraph(s.description)}</div>`)
      .join('')
    return wrapSection('service-grid', `${renderHeading('h2', p.title)}${renderParagraph(p.subtitle)}<div class="service-grid__items">${items}</div>`)
  }
}

const legacyTypes = {
  'premium-hero': 'hero',
  'premium-feature-grid': 'feature-grid',
  'premium-stats': 'stats-section',
  'premium-testimonials': 'testimonials',
  'premium-showcase': 'text-block',
  'premium-partners': 'team-grid',
  'premium-pricing': 'pricing-cards'
}

function renderComponents(components, renderers) {
  if (!Array.isArray(components)) return ''
  return components.map(component => {
    const type = typeof component?.type === 'string' ? component.type : ''
    const key = Object.hasOwn(legacyTypes, type) ? legacyTypes[type] : type
    const registry = Object.hasOwn(shared, key) ? shared : renderers
    const label = type.replace(/[^a-zA-Z0-9_-]/g, '')
    if (!Object.hasOwn(registry, key)) return `<!-- Unknown component: ${label} -->`
    try {
      const html = registry[key](component)
      if (!html) return `<!-- Empty component: ${label} -->`
      if (component.props?.widthOption === 'standard') return html
      return `<div style="width:${componentWidthPercent(component.props)}%;margin-inline:auto">${html}</div>`
    } catch (error) {
      console.error('Component render failed', label, error)
      return `<!-- Render error: ${label} -->`
    }
  }).join('\n\n')
}

module.exports = { escapeHtml, wrapSection, renderHeading, renderParagraph, renderList, renderComponents }
