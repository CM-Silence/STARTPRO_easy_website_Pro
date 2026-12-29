import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import DOMPurify from 'isomorphic-dompurify'
import { useSettings } from '@/contexts/SettingsContext'
import { getSettingsTheme, getThemeVariables } from '@/styles/themes'
import { themeHtmlColors } from '@/styles/themeHtml'
import { escapeHtml } from '@/lib/pageContent/utils'
import { useLocale } from '@/i18n/LocaleProvider'
import { documentLanguage } from '@/i18n/language'

export function cleanSvg(markup: string): string {
  return DOMPurify.sanitize(markup, { USE_PROFILES: { svg: true, svgFilters: true }, FORBID_TAGS: ['style'] })
}

export function formatLegacyBody(content: string): string {
  return /<[a-z][\w:-]*\b[^>]*>/i.test(content) ? content : content.replace(/\r?\n/g, '<br>')
}

// The child renders the original markup on the server and receives only public
// presentation data after hydration. Theme updates must not restart old scripts.
// Keep the frame bounded, with room for a full legacy page at 200% text size.
const MAX_FRAME_HEIGHT = 64_000
// srcDoc 内联脚本不会经过 Next 转译。即使没有 ResizeObserver 也要报告初始高度和后续变化。
const frameBridge = `<script>(function () {
  var sheets = [];
  var root = document.documentElement;
  var themeNames = [];
  var themeClasses = [];
  function reportHeight() {
    parent.postMessage({pailinkBlockHeight: document.body.offsetHeight}, '*');
  }
  addEventListener('message', function (event) {
    var theme = event.data && event.data.pailinkBlockTheme;
    if (event.source !== parent || !theme) return;
    theme.sheets.forEach(function (href) {
      if (sheets.indexOf(href) !== -1) return;
      sheets.push(href);
      var link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      link.onload = reportHeight;
      document.head.insertBefore(link, document.head.querySelector('style'));
    });
    themeClasses.forEach(function (name) { root.classList.remove(name); });
    themeClasses = theme.classes;
    themeClasses.forEach(function (name) { root.classList.add(name); });
    themeNames.forEach(function (name) { root.style.removeProperty(name); });
    themeNames = Object.keys(theme.variables);
    themeNames.forEach(function (name) { root.style.setProperty(name, theme.variables[name]); });
    reportHeight();
  });
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(reportHeight).observe(document.body);
  } else {
    addEventListener('resize', reportHeight);
    addEventListener('load', reportHeight, true);
    addEventListener('transitionend', reportHeight, true);
    if (typeof MutationObserver === 'function') {
      new MutationObserver(reportHeight).observe(document.body, {
        subtree: true, attributes: true, childList: true, characterData: true
      });
    }
  }
  reportHeight();
})();</script>`

// 旧版自定义区块支持脚本和整段样式。保留其交互，但在独立的浏览器安全源内运行。
function IsolatedPageHtml({ html, className }: { html: string; className: string }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const { locale } = useLocale()
  const language = documentLanguage(locale)
  const [height, setHeight] = useState(160)
  const { settings } = useSettings()
  // 第一个像素即带上主题，外部字体或旧脚本加载慢时也能正确显示。
  // 只保存初始快照，后续切换走消息同步，保留 iframe 内折叠、滚动等交互状态。
  const [initialStyle] = useState(() => Object.entries(getThemeVariables(getSettingsTheme(settings)))
    .map(([name, value]) => name + ':' + value).join(';'))
  const syncTheme = useCallback(() => {
    const root = document.documentElement
    // 从实际预览容器读取计算值，局部主题不能被根节点覆盖。
    const scope = getComputedStyle(frame.current || root)
    const variables: Record<string, string> = {}
    for (const name of Array.from(root.style)) {
      if (name.startsWith('--')) variables[name] = scope.getPropertyValue(name)
    }
    const sheets = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]'), sheet => sheet.href)
    const classes = Array.from(root.classList).filter(name => name.startsWith('theme-'))
    frame.current?.contentWindow?.postMessage({ pailinkBlockTheme: { sheets, classes, variables } }, '*')
  }, [])
  useEffect(() => {
    const resize = (event: MessageEvent) => {
      if (!frame.current || event.source !== frame.current.contentWindow || event.origin !== 'null') return
      const size = event.data?.pailinkBlockHeight
      if (typeof size === 'number' && Number.isFinite(size)) {
        setHeight(Math.max(1, Math.min(MAX_FRAME_HEIGHT, Math.ceil(size))))
      }
    }
    window.addEventListener('message', resize)
    const observer = typeof MutationObserver === 'function' ? new MutationObserver(syncTheme) : undefined
    for (let node = frame.current?.parentElement; node; node = node.parentElement) {
      if (node === document.documentElement || node.style.getPropertyValue('--color-background')) {
        observer?.observe(node, { attributes: true, attributeFilter: ['style'] })
      }
    }
    syncTheme()
    return () => {
      observer?.disconnect()
      window.removeEventListener('message', resize)
    }
  }, [syncTheme])

  const srcDoc = useMemo(() => `<!doctype html><html lang="${language}" style="${escapeHtml(initialStyle)}"><head>
    <meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="object-src 'none'; form-action 'none'">
    <base target="_top"><style>html,body{margin:0;min-height:0;background:transparent;color:var(--color-text-primary);color-scheme:var(--theme-scheme)}body{display:flow-root;overflow-wrap:anywhere}@supports(color-scheme:only light){html,body{color-scheme:only var(--theme-scheme)}img,video,canvas,picture{color-scheme:only light}}</style>
    </head><body><div class="${escapeHtml(className)}">${html}</div>${frameBridge}</body></html>`, [html, className, initialStyle, language])
  return <iframe ref={frame} title="自定义页面内容" sandbox="allow-scripts allow-popups allow-top-navigation-by-user-activation"
    referrerPolicy="no-referrer" srcDoc={srcDoc} onLoad={syncTheme} style={{ display: 'block', width: '100%', border: 0, height }} />
}

export function PageHtml({ html, className = '' }: { html: string; className?: string }) {
  const needsFrame = /<(?:script|style|iframe)\b|\son\w+\s*=/i.test(html)
  const themedHtml = useMemo(() => themeHtmlColors(html), [html])
  const safeHtml = useMemo(() => needsFrame ? '' : DOMPurify.sanitize(themedHtml, {
    ADD_ATTR: ['target'], FORBID_TAGS: ['style']
  }), [themedHtml, needsFrame])
  const classes = `rich-content ${className}`.trim()
  if (needsFrame) return <IsolatedPageHtml html={themedHtml} className={classes} />
  return <div className={classes} dangerouslySetInnerHTML={{ __html: safeHtml }} />
}
