const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')

// Run the same pure TypeScript used for SSR. No browser, database or compiled Next bundle required.
const previousLoader = require.extensions['.ts']
require.extensions['.ts'] = (mod, name) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(name, 'utf8'), {
    fileName: name,
    compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS }
  })
  mod._compile(outputText, name)
}
const {
  colorThemes, defaultTheme, createCustomTheme, getSettingsTheme, getThemeVariables, resolveTheme,
  resolveBackgroundEffect, setCustomThemePalette, getCustomTheme, DEFAULT_CUSTOM_THEME_PALETTE
} = require('../src/styles/themes')
const { contrastRatio, normalizeColor, mixColors } = require('../src/styles/themeColors')
const { themeHtmlColors } = require('../src/styles/themeHtml')
const { scopeStylesToClass } = require('../src/lib/pageContent/renderers/rawHtml')
const { documentLanguage } = require('../src/i18n/language')
const { createTranslations } = require('../src/i18n/index')
if (previousLoader) require.extensions['.ts'] = previousLoader
else delete require.extensions['.ts']

const choices = ['gradient', 'mesh', 'pattern', 'grid', 'starfield']
const brightCustom = {
  background: '#fff', surface: '#f1f5f9', surfaceAlt: '#fff', companyName: '#fff',
  primary: '#5b9bd5', secondary: '#8b7fc9', accent: '#38bdf8',
  ctaPrimaryBg: '#4a90d9', ctaPrimaryText: '#fff'
}
const samples = [...colorThemes, createCustomTheme(brightCustom), createCustomTheme()]
const verify = (context, ink, base, minimum = 4.5) => {
  const score = contrastRatio(ink, base)
  assert.ok(score >= minimum, `${context}: ${ink} on ${base} scored ${score.toFixed(3)}, expected ${minimum}`)
}

function verifyTheme(theme) {
  const { id, colors, neutral, semantic } = theme
  const variables = getThemeVariables(theme)
  const planes = [colors.background, colors.surface, neutral.surfaceAlt, semantic.heroBg]
  const foregrounds = [...Object.values(colors.text), colors.companyName, colors.primary, colors.accent, colors.secondary, ...Object.values(colors.status)]
  for (const surface of planes) {
    verify(id, colors.text.primary, surface, 7)
    for (const ink of foregrounds) verify(id, ink, surface)
  }
  for (const key of ['primary', 'secondary', 'accent', ...Object.keys(colors.status)]) {
    verify(id, variables['--color-' + key + '-contrast'], variables['--color-' + key])
    assert.match(variables['--color-' + key + '-rgb'], /^\d+, \d+, \d+$/)
  }
  verify(id, colors.companyName, colors.surface)
  verify(id, semantic.ctaPrimaryText, semantic.ctaPrimaryBg)
  verify(id, semantic.tagText, semantic.tagBg)
  verify(id, variables['--semantic-hero-accent-contrast'], semantic.heroAccent)
  for (let i = 0; i <= 20; ++i) {
    const gradient = mixColors(colors.primary, colors.secondary, i / 20)
    verify(id + ' gradient', variables['--color-primary-contrast'], gradient)
    for (const surface of planes) verify(id + ' gradient ink', gradient, surface)
  }
  const scrim = variables['--color-media-scrim'].match(/[\d.]+/g)
  const whitePhoto = mixColors('#fff', 'rgb(' + scrim.slice(0, 3).join(',') + ')', Number(scrim[3]))
  verify(id + ' photo', mixColors(variables['--color-on-media'], '#000', 0.08), whitePhoto)
  for (const type of choices) {
    const effect = resolveBackgroundEffect(theme, type)
    assert.equal(effect.type, type)
    assert.equal(effect.baseColor || effect.backgroundColor, colors.background)
    for (const color of Object.values(effect).flat()) {
      if (typeof color !== 'string' || !color.startsWith('#')) continue
      for (const ink of foregrounds) verify(id + ' ' + type, ink, color)
    }
  }
}

test('sRGB conversion and invalid inputs', () => {
  assert.equal(contrastRatio('#000', '#fff'), 21)
  assert.equal(contrastRatio('rgb(255 255 255)', '#ffffff'), 1)
  assert.equal(normalizeColor(' #AbC ', ''), '#aabbcc')
  for (const value of [null, '#12345', 'url(foo)', 'transparent', 'rgb(0,0,256)']) {
    assert.equal(normalizeColor(value, '#123456'), '#123456')
  }
})

test('maintains theme IDs and each default background', () => {
  assert.equal(colorThemes.length, 10)
  assert.equal(new Set(colorThemes.map(t => t.id)).size, 10)
  assert.deepEqual(new Set(colorThemes.map(t => t.background.type)), new Set(choices))
  assert.equal(getSettingsTheme({ site_theme: 'invalid' }), defaultTheme)
  for (const theme of samples) {
    assert.equal(resolveBackgroundEffect(theme, 'theme-default'), theme.background)
    assert.equal(resolveBackgroundEffect(theme, 'invalid'), theme.background)
  }
})

for (const theme of samples) test(theme.name + ' ' + theme.colors.background + ' keeps all text and controls legible', () => verifyTheme(theme))

test('conflicting custom inputs and extreme live adjustments keep matching foregrounds', () => {
  for (const shade of ['#000', '#fff', '#999', '#777', '#353535']) {
    const input = Object.fromEntries(Object.keys(DEFAULT_CUSTOM_THEME_PALETTE).map(key => [key, shade]))
    const theme = createCustomTheme({ ...input, surface: '#ffffff', surfaceAlt: '#000000' })
    verifyTheme(theme)
    for (const factor of [0.7, 1.3]) {
      verifyTheme(resolveTheme(theme, { accentSaturation: factor, panelBrightness: factor }).theme)
    }
  }
})

test('client-side edits cannot leak into another server request', () => {
  const settings = { site_theme: 'custom', custom_theme: brightCustom }
  const theme = getSettingsTheme(settings)
  const fallback = getSettingsTheme({ site_theme: 'custom' })
  try {
    setCustomThemePalette({ background: '#001122' })
    assert.notEqual(getCustomTheme().colors.background, theme.colors.background)
    assert.equal(getSettingsTheme(settings), theme)
    assert.equal(getSettingsTheme({ site_theme: 'custom' }), fallback)
    assert.equal(theme.colors.background, '#ffffff')
    assert.equal(brightCustom.companyName, '#fff')
  } finally {
    setCustomThemePalette()
  }
})

test('adapts stored styles without changing scripts, text, links, icons or CSS variables', () => {
  const preserved = [
    '<script>const s = \'<p style="color:#fff">\'</script>',
    '<svg><path style="color:#000" /></svg>',
    '<!-- <div style="color:#000"> -->',
    '<a href="#fff" data-content="style=\'color:#fff\'">#fff</a>',
    '<p style="color:var(--ink,#fff);background:url(/white.png);border:1px solid transparent">text</p>'
  ].join('')
  assert.equal(themeHtmlColors(preserved), preserved)
  const original = '<style>.hero{background:#fff;color:black !important;border:1px solid #ddd}</style><p style="color:rgb(255,255,255);background-color:#000">#fff</p>'
  const themed = themeHtmlColors(original)
  assert.match(themed, /background:var\(--color-surface\);color:var\(--color-text-primary\) !important/)
  assert.match(themed, /border:1px solid var\(--color-border\)/)
  assert.match(themed, /background-color:var\(--color-surface-alt\)/)
  assert.equal(themeHtmlColors(themed), themed)
})

test('legacy inline headings shrink on narrow screens and leave small or fluid type unchanged', () => {
  const raw = '<p style="font-size: 48px; color:#222">Title</p><span style="font-size:14px">Body</span>'
  const themed = themeHtmlColors(raw)
  assert.match(themed, /font-size: 1.9375rem;\s*font-size: clamp/)
  assert.match(themed, /font-size: clamp\(1.9375rem, 1rem \+ 5.00cqi, 3rem\)/)
  assert.match(themed, /font-size:14px/)
  assert.equal(themeHtmlColors('<p style="font-size:17px">Text</p>'), '<p style="font-size:1.0625rem">Text</p>')
  assert.equal(themeHtmlColors(themed), themed)
})

test('legacy SVG dimensions have a numeric fallback without rewriting ordinary SVG or script text', () => {
  const size = 'clamp(20px, 1.2vw, 32px)'
  const icon = `<svg width="${size}" height='${size}' style="fill:red"><path d="M0 0"/></svg>`
  const adapted = themeHtmlColors(icon)
  assert.equal(adapted, `<svg width="20" height='20' style="width:${size};height:${size};fill:red"><path d="M0 0"/></svg>`)
  assert.equal(themeHtmlColors(adapted), adapted)
  assert.equal(themeHtmlColors(`<svg width="${size}"></svg>`), `<svg style="width:${size};" width="20"></svg>`)
  const untouched = `<script>const s = ` + JSON.stringify(icon) + `</script><svg data-width="${size}" width="22"></svg>`
  assert.equal(themeHtmlColors(untouched), untouched)
})

test('language tags follow the requested content without changing URL codes', () => {
  assert.equal(documentLanguage(), 'zh-CN')
  assert.equal(documentLanguage('zh'), 'zh-CN')
  assert.equal(documentLanguage('zh_hant'), 'zh-Hant')
  assert.equal(documentLanguage('de-at'), 'de-AT')
  assert.equal(documentLanguage('fr'), 'fr')
  assert.equal(documentLanguage('123_custom'), 'und')
})

test('each render immediately uses its language without sharing active locale between requests', () => {
  const en = createTranslations('en-GB')
  const fr = createTranslations('fr')
  const ja = createTranslations('ja')
  const de = createTranslations('de_AT')
  for (const instance of [en, fr, ja, de]) {
    assert.equal(instance.isInitialized, true)
    assert.ok(instance.t('nav.expandSubmenu', { label: 'ABC' }).includes('ABC'))
    assert.notEqual(instance.t('docs.copy'), '复制')
  }
  assert.equal(en.t('docs.search'), 'Search documentation')
  assert.equal(fr.t('ui.readMore'), 'En savoir plus')
  assert.equal(ja.t('ui.readMore'), '詳しく見る')
  assert.equal(de.t('ui.readMore'), 'Mehr erfahren')
  assert.equal(createTranslations('custom').t('docs.copy'), '复制')
})

test('scoping legacy mobile styles keeps media rules valid', () => {
  const markup = '<style>.x {color:white} /* mobile */ @media (max-width: 768px) { .x {padding:20px} .x h2 {font-size:15px} }</style>'
  const output = scopeStylesToClass(markup, 'slot')
  assert.match(output, /}\s*\/\* mobile \*\/\s*@media \(max-width: 768px\)\s*{\s*\.slot \.x\s*{/)
  assert.match(output, /\.slot \.x h2\s*{font-size:15px}/)
})

test('custom names and gradient text stay visible on mixed surfaces', () => {
  const theme = createCustomTheme({
    ...brightCustom, companyName: '#c00e18', surfaceAlt: '#bfb74b',
    primary: '#85134c', secondary: '#085451', textPrimary: '#fff'
  })
  verifyTheme(theme)
  const title = themeHtmlColors('<h1 style="background:#000;background-clip:text;-webkit-text-fill-color:transparent">Test</h1>')
  assert.ok(title.includes('background:var(--gradient-primary);background-clip:text;-webkit-text-fill-color:transparent'))
})
