import React, { useEffect, useRef } from 'react'
import { FileText } from 'lucide-react'
import { useTranslation } from 'react-i18next'

interface DocContentProps {
  title: string
  summary?: string | null
  html: string
  /** PDF 型文档时传入内联阅读器节点（连同 action 提示放在正文位置） */
  pdfViewer?: React.ReactNode
  onHeadingsChange?: (headings: { id: string; text: string; level: number }[]) => void
  onActiveHeadingChange?: (id: string) => void
}

const slugify = (text: string) =>
  text
    .trim()
    .toLowerCase()
    .replace(/[^\w\u4e00-\u9fa5\- ]+/g, '')
    .replace(/\s+/g, '-')

export const DocContent: React.FC<DocContentProps> = ({
  title,
  summary,
  html,
  pdfViewer,
  onHeadingsChange,
  onActiveHeadingChange
}) => {
  const containerRef = useRef<HTMLDivElement>(null)
  const { t } = useTranslation('common')
  const isPdf = Boolean(pdfViewer)

  const copyText = async (text: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text)
        return true
      }
    } catch (err) {
      // fallback below
    }
    try {
      const textarea = document.createElement('textarea')
      textarea.value = text
      textarea.style.position = 'fixed'
      textarea.style.opacity = '0'
      document.body.appendChild(textarea)
      textarea.select()
      document.execCommand('copy')
      document.body.removeChild(textarea)
      return true
    } catch (err) {
      return false
    }
  }

  useEffect(() => {
    if (isPdf) return
    const root = containerRef.current
    if (!root) return
    // 为所有 <pre> 添加复制按钮
    const pres = Array.from(root.querySelectorAll('pre'))
    const buttons = pres.map((pre) => {
      const codeText = pre.querySelector('code')?.textContent || pre.textContent || ''
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'code-copy-btn'
      btn.innerText = t('docs.copy')
      btn.addEventListener('click', async (e) => {
        e.stopPropagation()
        e.preventDefault()
        const ok = await copyText(codeText.trim())
        btn.innerText = ok ? t('docs.copied') : t('docs.copyFailed')
        setTimeout(() => (btn.innerText = t('docs.copy')), 1200)
      })
      pre.appendChild(btn)
      return btn
    })
    return () => buttons.forEach(btn => btn.remove())
  }, [html, isPdf, t])

  useEffect(() => {
    if (isPdf) return
    const root = containerRef.current
    if (!root) return

    const headingEls = Array.from(root.querySelectorAll<HTMLHeadingElement>('h1, h2'))
    const headings = headingEls.map((el, idx) => {
      let id = el.id
      const text = (el.textContent || '').trim() || `heading-${idx + 1}`
      if (!id) {
        id = slugify(text) || `heading-${idx + 1}`
        el.id = id
      }
      return { id, text, level: Number(el.tagName.replace('H', '')) || 2 }
    })

    onHeadingsChange?.(headings)
    if (!headingEls.length || typeof IntersectionObserver !== 'function') return

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => (a.target as HTMLElement).offsetTop - (b.target as HTMLElement).offsetTop)
        if (visible[0]) {
          onActiveHeadingChange?.((visible[0].target as HTMLElement).id)
        }
      },
      {
        rootMargin: '-20% 0px -60% 0px',
        threshold: [0, 0.25, 0.5, 1]
      }
    )

    headingEls.forEach((el) => observer.observe(el))
    return () => observer.disconnect()
  }, [html, isPdf, onHeadingsChange, onActiveHeadingChange])

  return (
    <div className="doc-main__inner">
      <header className="doc-header">
        <h1 className="doc-title">
          <FileText aria-hidden className="doc-title__icon" />
          {title}
        </h1>
        {summary && <p className="doc-summary">{summary}</p>}
      </header>
      {isPdf ? (
        <div className="doc-html">{pdfViewer}</div>
      ) : (
        <div ref={containerRef} className="doc-html" dangerouslySetInnerHTML={{ __html: html }} />
      )}
    </div>
  )
}
