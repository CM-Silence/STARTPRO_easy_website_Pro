import { luminance, rgbChannels } from './themeColors'

// 旧编辑器会把「当时的页面配色」连同内容复制到 style。将这类声明转换为主题角色，
// 让同一段 HTML 在预览、发布页、文档和隔离 iframe 中都能直接响应 CSS 变量变化。
const literal = /#[\da-f]{3,8}\b|\brgba?\([^)]*\)|\b(?:black|white)\b/gi
const property = /(^|[;{])(\s*)(color|background(?:-color|-image)?|border(?:-(?:top|right|bottom|left))?(?:-color)?|box-shadow|text-shadow)(\s*:\s*)([^;{}]+)/gi

function foreground(value: string) {
  const hex = value.toLowerCase().replace(/^white$/, '#fff').replace(/^black$/, '#000')
  const rgb = rgbChannels(hex.replace(/^rgba\((.*),[^,]+\)$/i, 'rgb($1)').replace(/^(#[\da-f]{6})[\da-f]{2}$/i, '$1'))
  if (!rgb) return 'var(--color-text-primary)'
  const channels = rgb.split(',').map(Number)
  const light = luminance('rgb(' + rgb + ')')
  if (light > 0.06 && Math.max(...channels) - Math.min(...channels) > 56) return 'var(--color-accent)'
  if (light < 0.055 || light > 0.78) return 'var(--color-text-primary)'
  return light < 0.2 ? 'var(--color-text-secondary)' : 'var(--color-text-muted)'
}

// 编辑器保存的像素字号按 16px 基准换算。保留桌面比例，同时响应字号放大与组件实际宽度。
function fluidText(css: string) {
  return css.replace(/(^|;)(\s*font-size\s*:\s*)(\d+(?:\.\d+)?)px(?=\s*(?:;|!|$))/gi, (raw, separator, key, value) => {
    const size = Number(value)
    if (size < 16 || size > 120) return raw
    const rem = size / 16
    if (size < 22) return separator + key + `${rem}rem`
    const minimum = Math.min(2, Math.max(1.0625, Math.round(size * 0.65) / 16))
    // 不支持容器单位的浏览器忽略第二条声明，仍保留标题层次。
    const fluid = `clamp(${minimum}rem, 1rem + ${((rem - 1) * 2.5).toFixed(2)}cqi, ${rem}rem)`
    return separator + key + minimum + 'rem;' + key + fluid
  })
}

function themeDeclarations(css: string) {
  const textMask = /background-clip\s*:\s*text\b/i.test(css)
  return css.replace(property, (original, separator, space, name, colon, raw) => {
    const key = name.toLowerCase()
    const value = raw.replace(/\s*!important\s*$/i, '').trim()
    if (/var\(|url\(|['"]/i.test(value) || !value.match(literal)) return original
    const suffix = /!important\s*$/i.test(raw) ? ' !important' : ''
    let result: string
    if (key === 'color') {
      if (textMask || /^rgba\([^)]*,\s*0(?:\.0+)?\)$/i.test(value)) return original
      result = foreground(value)
    } else if (key.startsWith('background')) {
      if (textMask) {
        result = 'var(--gradient-primary)'
      } else if (/radial-gradient/i.test(value)) {
        result = value.replace(literal, 'rgba(var(--color-accent-rgb), 0.08)')
      } else if (/gradient/i.test(value)) {
        result = /(?:^|;)\s*(?:height|width)\s*:\s*[1-9]px\b/i.test(css)
          ? 'var(--gradient-primary)' : 'var(--gradient-hero)'
      } else if (/^rgba\([^)]*,\s*0(?:\.0+)?\)$/i.test(value) || /^#[\da-f]{6}00$/i.test(value)) {
        return original
      } else {
        result = /^(?:white|#fff(?:fff)?|rgba?\(\s*255\s*,\s*255\s*,\s*255\b)/i.test(value)
          ? 'var(--color-surface)' : 'var(--color-surface-alt)'
      }
    } else if (key.startsWith('border')) {
      result = value.replace(literal, 'var(--color-border)')
    } else {
      result = value.replace(literal, 'rgba(var(--color-shadow-rgb), 0.08)')
    }
    return separator + space + name + colon + result + suffix
  })
}

// 一些旧内容将 CSS clamp() 直接写在 SVG 宽高属性里。属性用最小尺寸，弹性尺寸交给 CSS。
function svgDimensions(svg: string) {
  return svg.replace(/^<svg\b(?:[^<>"']|"[^"]*"|'[^']*')*>/i, opening => {
    const sizes: string[] = []
    const tag = opening.replace(
      /\s(width|height)\s*=\s*(["'])(clamp\(\s*(\d+(?:\.\d+)?)px\s*,\s*[\d.]+(?:vw|vh|rem|em|%)\s*,\s*[\d.]+px\s*\))\2|"[^"]*"|'[^']*'/gi,
      (attr, name, quote, value, min) => {
        if (!name) return attr
        sizes.push(name + ':' + value + ';')
        return ` ${name}=${quote}${min}${quote}`
      }
    )
    if (!sizes.length) return tag
    const css = sizes.join('')
    const styled = tag.replace(/(\sstyle\s*=\s*)("[^"]*"|'[^']*')|"[^"]*"|'[^']*'/gi,
      (attr, prefix, quoted) => prefix ? prefix + quoted[0] + css + quoted.slice(1) : attr)
    return styled === tag ? tag.replace(/^<svg/i, `<svg style="${css}"`) : styled
  })
}

/** 适配旧内容的颜色、字号和图标尺寸，调用方仍须执行原有的消毒或隔离。 */
export function themeHtmlColors(html: string) {
  return html.replace(
    /<!--[\s\S]*?-->|<(script|svg|style|textarea)\b[^>]*>[\s\S]*?<\/\1\s*>|<[a-z][\w:-]*(?:[^<>"']|"[^"]*"|'[^']*')*>/gi,
    (tag, type?: string) => {
      if (type?.toLowerCase() === 'svg') return svgDimensions(tag)
      if (type?.toLowerCase() === 'style') {
        return tag.replace(/\{([^{}]*)\}/g, (_, css) => '{' + themeDeclarations(css) + '}')
      }
      if (type || tag.startsWith('<!--')) return tag
      return tag.replace(/(\sstyle\s*=\s*)("[^"]*"|'[^']*')|"[^"]*"|'[^']*'/gi, (match, prefix, quoted) => {
        if (!prefix) return match
        const quote = quoted[0]
        const styles = themeDeclarations(quoted.slice(1, -1))
        return prefix + quote + (/^<(?:h[1-6]|p|span|strong|div)\b/i.test(tag) ? fluidText(styles) : styles) + quote
      })
    }
  )
}
