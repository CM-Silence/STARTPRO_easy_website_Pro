import React, { useEffect, useMemo, useState } from 'react'
import { ContentImage } from './ContentImage'
import { useRouter } from 'next/router'
import { Newspaper } from 'lucide-react'
import { TemplateComponent } from '@/types/templates'
import { HoverFX } from '@/components/motion'
import { grabMotionSettings } from '@/styles/motion-presets'
import { newsApi } from '@/utils/api'
import { getCachedData, registerSource, unregisterSource, onCacheChanged } from '@/utils/dataCache'
import { useLocale } from '@/i18n/LocaleProvider'
import { useTranslation } from 'react-i18next'
import type { ApiResponse, News } from '@/types'

const emptyArticles: never[] = []

const NewsMedia: React.FC<{ src?: string | null; icon?: string; sizes: string }> = ({ src, icon, sizes }) => {
  const [failed, setFailed] = useState<string>()

  if (src && failed !== src) {
    return (
      <ContentImage sizes={sizes} src={src} alt="" className="w-full h-full object-cover news-card-image" onError={() => setFailed(src)} />
    )
  }
  return <div className="w-full h-full flex items-center justify-center text-text-muted text-4xl">{icon || '📰'}</div>
}

export const NewsListPreview: React.FC<{ component: TemplateComponent; initialItems?: News[] }> = ({ component, initialItems }) => {
  const { t } = useTranslation('common')
  const { locale, localize } = useLocale()
  const {
    title,
    subtitle,
    articles = emptyArticles,
    widthOption = 'full',
    backgroundColorOption = 'default',
    cardsPerRow = 3,
    viewMode = 'latest',
    pinFirst = true
  } = component.props

  const containerClass = widthOption === 'standard' ? 'max-w-screen-2xl mx-auto' : 'w-full'
  const componentClass =
    backgroundColorOption === 'transparent'
      ? 'px-4 py-8 md:px-6 rounded-2xl news-list-preview'
      : 'bg-color-surface px-4 py-8 md:px-6 rounded-2xl news-list-preview'
  const { hover, hoverDuration } = grabMotionSettings(component.props)
  // 编辑器画布在 /admin 下：未选择的卡片显示占位；公开页则直接隐藏空卡
  // 用 router.pathname（SSR/客户端一致）判定，避免 window 造成的 hydration 不一致
  const router = useRouter()
  const isEditor = router.pathname.startsWith('/admin')

  // 数据驱动：latest 从新闻中心取 N 条；custom 按所选 newsId 取
  const [items, setItems] = useState<(News | null)[]>(initialItems ?? [])
  const [loading, setLoading] = useState(!initialItems)
  const [refreshTick, setRefreshTick] = useState(0)

  // 最新新闻数量：latest 模式按 articles 数量（默认 3）。cacheKey 带上 count 与 pinFirst，
  // 避免页面上多个不同展示数量/排序的实例共享同一条缓存而互相串数据。
  const newsCount = articles && articles.length > 0 ? articles.length : 3
  const newsPinFirst = pinFirst !== false
  const newsCacheKey = `news-latest:${locale}:${newsCount}:${newsPinFirst ? 'p' : 'np'}`

  // 公开页登记「最新新闻」数据源，使全局「刷新」按钮能命中；编辑器画布不缓存不做登记
  useEffect(() => {
    if (isEditor) return
    registerSource({
      key: newsCacheKey,
      entity: 'news',
      lang: locale,
      fetcher: () => newsApi.latest({ limit: newsCount, pinFirst: newsPinFirst, lang: locale })
    })
    return () => unregisterSource(newsCacheKey)
  }, [isEditor, locale, newsCacheKey])

  // 更新事件已经携带最新列表，直接渲染，避免额外查询版本。自选文章仍需按 ID 取数。
  useEffect(() => {
    if (isEditor) return
    return onCacheChanged(newsCacheKey, entry => {
      if (viewMode === 'custom') {
        setRefreshTick(t => t + 1)
        return
      }
      const response = entry.data as ApiResponse<News[]>
      if (response?.success && Array.isArray(response.data)) setItems(response.data)
    })
  }, [isEditor, newsCacheKey, viewMode])

  useEffect(() => {
    let cancelled = false
    const run = async () => {
      setLoading(!initialItems)
      try {
        if (viewMode === 'custom') {
          const ids = (articles || [])
            .map((a: any) => a?.newsId)
            .filter((x: any) => x !== '' && x !== null && x !== undefined)
          if (ids.length === 0) {
            if (!cancelled) setItems(articles.map(() => null))
            return
          }
          const res = (await newsApi.batch(ids, locale)) as any
          if (!cancelled && res.success) {
            const byId = new Map((res.data || []).map((n: any) => [n.id, n]))
            setItems(
              (articles || []).map((a: any) => (a?.newsId ? byId.get(Number(a.newsId)) || null : null))
            )
          } else if (!cancelled) {
            setItems(articles.map(() => null))
          }
        } else {
          const count = newsCount
          // 公开页走条件更新式缓存；后台编辑器画布直接用最新数据（不缓存）
          const res = isEditor
            ? await newsApi.latest({ limit: count, pinFirst: newsPinFirst, lang: locale })
            : await getCachedData({
                key: newsCacheKey,
                entity: 'news',
                lang: locale,
                fetcher: () => newsApi.latest({ limit: count, pinFirst: newsPinFirst, lang: locale })
              })
          if (!cancelled) setItems((res?.success ? res.data : []) || [])
        }
      } catch {
        if (!cancelled) setItems(initialItems ?? [])
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    run()
    return () => {
      cancelled = true
    }
  }, [viewMode, pinFirst, articles, locale, refreshTick, isEditor, initialItems])

  // 实际发布数量可能少于后台配置的栏数。公开页不为未发布的内容预留空列。
  const slots = useMemo(() => isEditor ? items : items.filter(Boolean), [items, isEditor])
  const hasAny = slots.some(Boolean)
  const single = slots.length === 1 && hasAny
  const columns = Number.isFinite(Number(cardsPerRow)) ? Math.floor(Number(cardsPerRow)) : 3
  const parsedPerRow = Math.max(1, Math.min(6, columns, slots.length))

  const cardClass = single ? 'group h-full news-featured' : 'group block h-full'
  const mediaSizes = single
    ? 'auto, (min-width: 768px) min(44vw, 500px), 100vw'
    : `auto, (min-width: 1024px) ${Math.ceil(100 / parsedPerRow)}vw, (min-width: 768px) 50vw, 100vw`

  return (
    <div className={containerClass}>
      <div className={`card-deck ${componentClass}`}>
        {title && (
          <div className="text-center mb-6 md:mb-12 news-list-header">
            <h2 className="text-2xl md:text-3xl font-bold mb-3 md:mb-4 text-text-primary news-list-title">{title}</h2>
            {subtitle && <p className="text-base md:text-lg text-text-secondary w-full news-list-subtitle">{subtitle}</p>}
          </div>
        )}

        {loading ? (
          <div className="text-center text-text-secondary py-12">{t('news.loading')}</div>
        ) : viewMode === 'custom' && !hasAny ? (
          <div className="text-center text-text-secondary py-12">{t('news.noSelection')}</div>
        ) : (
          <div data-card-columns={parsedPerRow} className={`news-list-grid ${single ? 'mx-auto max-w-6xl' : ''}`}>
            {slots.map((news, index) => {
              if (!news) {
                // 公开页：不显示未选择的空卡；编辑器：显示醒目的虚线占位
                if (!isEditor) return null
                return (
                  <div key={index} className="border-2 border-dashed border-theme-border rounded-lg overflow-hidden news-card flex flex-col items-center justify-center min-h-[220px] text-text-muted p-4">
                    <Newspaper className="w-6 h-6 mb-1" />
                    <span className="mt-1 text-sm">未选择新闻</span>
                  </div>
                )
              }
              const rawLink = news.link ? String(news.link) : ''
              const href = rawLink && rawLink.startsWith('/') ? localize(rawLink) : rawLink
              const clickable = !!href
              const cardInner = (
                <>
                  <div className="aspect-video bg-color-background overflow-hidden news-card-image-container">
                    <NewsMedia src={news.image} icon="📰" sizes={mediaSizes} />
                  </div>

                  <div className={`min-w-0 p-4 md:p-6 [overflow-wrap:anywhere] news-card-content ${single ? 'md:self-center lg:p-10' : ''}`}>
                    <div className="text-sm text-text-secondary font-medium mb-2 news-card-date">
                      {news.date ? String(news.date).slice(0, 10) : ''}
                    </div>
                    <h3 className={`text-lg font-semibold text-text-primary mb-3 news-card-title ${single ? 'md:text-xl lg:text-2xl' : ''}`}>
                      {news.title}
                    </h3>
                    <p className={`text-text-secondary text-sm mb-4 news-card-summary ${single ? 'lg:text-base leading-relaxed lg:leading-relaxed line-clamp-4' : 'line-clamp-3'}`}>
                      {news.summary || ''}
                    </p>
                    <span className="inline-flex items-center gap-1 font-medium text-sm">
                        <span className="news-card-readmore-text">{t('news.readMore')}</span>
                        <span className="news-card-readmore-arrow">→</span>
                      </span>
                  </div>
                </>
              )
              return (
                <HoverFX
                  key={index}
                  hover={hover}
                  duration={hoverDuration}
                  className="bg-semantic-panel border border-semantic-panelBorder rounded-2xl overflow-hidden hover:border-theme-primary/50 hover:shadow-lg transition-[box-shadow,border-color] news-card"
                >
                  {clickable ? (
                    <a href={href} className={cardClass}>{cardInner}</a>
                  ) : (
                    <div className={cardClass}>{cardInner}</div>
                  )}
                </HoverFX>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
