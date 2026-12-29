import { getPublicSettings } from '@/lib/publicSettings'
import { getPublicLanguages, getPublicNavigation, getPublicNews } from '@/lib/publicContent'
import { componentWidthPercent } from '@/lib/componentWidth'
import { PageHtml, formatLegacyBody } from '@/components/PageHtml'
import React, { useState, useEffect } from 'react'
import { useRouter } from 'next/router'
import type { GetServerSideProps } from 'next'
import Head from 'next/head'
import Layout from '@/components/Layout'
import { MotionConfig } from 'framer-motion'
import { useSettings } from '@/contexts/SettingsContext'
import { useLocale } from '@/i18n/LocaleProvider'
import { applyLinkPrefix, localeToSuffix, prefixHtmlInternalLinks } from '@/i18n/localizeContent'
import { Share2, Eye } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { pagesApi } from '@/utils/api'
import { formatDateTime } from '@/utils'
import toast from 'react-hot-toast'
import type { NavigationItem, News, PageContent } from '@/types'
import { isPagePublished } from '@/lib/pagePublication'
import { visitorHeaders } from '@/lib/visitorHeaders'
import { ContentImage } from '@/components/PageBuilder/previews/ContentImage'
import { componentPreviews } from '@/components/PageBuilder/previews'
import { Reveal } from '@/components/motion'
import { grabMotionSettings } from '@/styles/motion-presets'
import { TemplateComponent } from '@/types/templates'

interface DynamicPageProps {
  initialPage: PageContent | null
  initialError: string | null
  initialSettings?: any
  initialNavigation?: NavigationItem[]
  initialNews?: Record<number, News[]>
}

export default function DynamicPage({ initialPage, initialError, initialSettings, initialNavigation, initialNews }: DynamicPageProps) {
  const { settings } = useSettings() || {}
  const { t } = useTranslation('common')
  const router = useRouter()
  const { slug } = router.query
  const { locale, suffix } = useLocale()
  const [page, setPage] = useState<PageContent | null>(initialPage)
  const [isLoading, setIsLoading] = useState(!initialPage && !initialError)
  const [error, setError] = useState<string | null>(initialError)

  useEffect(() => {
    setPage(initialPage)
    setError(initialError)
    setIsLoading(!initialPage && !initialError)
  }, [initialPage, initialError])

  useEffect(() => {
    if (slug && typeof slug === 'string' && initialPage?.slug !== slug && page?.slug !== slug) {
      fetchPage(slug)
    }
  }, [slug, page?.slug, initialPage?.slug])

  const fetchPage = async (pageSlug: string) => {
    try {
      setIsLoading(true)
      setError(null)

      const response = await pagesApi.getBySlug(pageSlug, locale)

      if (response.success) {
        if (isPagePublished(response.data.published)) {
          const pageData = { ...response.data }
          if (pageData.template_data && typeof pageData.template_data === 'string') {
            try {
              pageData.template_data = JSON.parse(pageData.template_data)
            } catch (parseError) {
              console.warn('解析 template_data 失败:', parseError)
              pageData.template_data = null
            }
          }
          pageData.template_data = {
            ...(pageData.template_data || {}),
            components: applyLinkPrefix((pageData.template_data as any)?.components, suffix)
          }
          if (pageData.content && typeof pageData.content === 'string') {
            pageData.content = prefixHtmlInternalLinks(pageData.content, suffix)
          }
          setPage(pageData)
        } else {
          setError(t('page.notPublished'))
        }
      } else {
        setError(t('page.notFound'))
      }
    } catch (err) {
      console.error('获取页面失败:', err)
      setError(t('page.error'))
    } finally {
      setIsLoading(false)
    }
  }

  const handleShare = async () => {
    try {
      const url = window.location.href
      const shareData = {
        title: page?.title || '网站页面',
        text: page?.excerpt || page?.title || '',
        url
      }

      if (navigator.share && navigator.canShare && navigator.canShare(shareData)) {
        await navigator.share(shareData)
        toast.success(t('page.shareSuccess'))
      } else {
        await navigator.clipboard.writeText(url)
        toast.success(t('page.linkCopied'))
      }
    } catch (shareError) {
      console.log('分享错误:', shareError)
      try {
        await navigator.clipboard.writeText(window.location.href)
        toast.success(t('page.linkCopied'))
      } catch (clipboardError) {
        console.error('复制失败:', clipboardError)
        toast.error(t('page.shareFail'))
      }
    }
  }

  const renderVisualComponents = (components: TemplateComponent[]) => {
    return components.map((component, index) => {
      const PreviewComponent = componentPreviews[component.type as keyof typeof componentPreviews]

      if (!PreviewComponent) {
        return (
          <div key={component.id || index} className="p-4 border border-theme-error/40 rounded-lg bg-theme-surface">
            <p className="text-theme-error">{t('page.unknownComponent')}: {component.type}</p>
          </div>
        )
      }

      const widthStyle = { width: `${componentWidthPercent(component.props)}%`, marginLeft: 'auto', marginRight: 'auto' }
      const motionCfg = grabMotionSettings(component.props)
      const preview = <PreviewComponent component={component} initialItems={initialNews?.[index]} />

      // 关闭「滚动显现」：区块完全静止显示，预览内部的进场动画一并禁用
      if (!motionCfg.reveal) {
        return (
          <div key={component.id || index} className="page-component mb-6" style={widthStyle}>
            <MotionConfig reducedMotion="always">
              {preview}
            </MotionConfig>
          </div>
        )
      }

      return (
        <Reveal
          key={component.id || index}
          config={component.props?.motion}
          staggerDelay={Math.min(index, 4) * 0.06}
          className="page-component mb-6"
          style={widthStyle}
        >
          {preview}
        </Reveal>
      )
    })
  }

  if (isLoading) {
    return (
      <Layout>
        <div className="min-h-screen flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-theme-accent mx-auto mb-4" />
            <p className="text-theme-textSecondary">{t('page.loading')}</p>
          </div>
        </div>
      </Layout>
    )
  }

  if (error || !page) {
    return (
      <Layout>
        <Head>
          <title>{t('page.notFound')}</title>
        </Head>
        <div className="min-h-screen flex items-center justify-center">
          <div className="text-center py-12">
            <div className="text-6xl mb-4">🔍</div>
            <h1 className="text-2xl font-bold text-theme-text mb-2">
              {t('page.notFound')}
            </h1>
            <p className="text-theme-textSecondary mb-6">
              {error || t('page.notFoundDesc')}
            </p>
            <a
              href={suffix ? `/${suffix}` : '/'}
              className="inline-flex items-center px-6 py-3 bg-semantic-cta-primary text-semantic-cta-text rounded-lg hover:shadow-md transition-shadow"
            >
              {t('page.backHome')}
            </a>
          </div>
        </div>
      </Layout>
    )
  }

  const visualComponents = page.template_data?.components
  const isVisualPage = Array.isArray(visualComponents)
  const pageTitle = page.meta_title || page.title
  const pageDescription = page.meta_description || page.excerpt || settings?.site_description || ''

  return (
    <Layout settings={initialSettings} initialNavigation={initialNavigation} fullWidthContent={isVisualPage}>
      <Head>
        <title key="meta:title">{pageTitle}</title>
        <meta key="meta:description" name="description" content={pageDescription} />
        <meta key="og:title" property="og:title" content={pageTitle} />
        <meta
          key="og:description"
          property="og:description"
          content={pageDescription}
        />
        {page.featured_image && (
          <meta key="og:image" property="og:image" content={page.featured_image} />
        )}
        <meta key="og:type" property="og:type" content="article" />
        <meta
          key="og:url"
          property="og:url"
          content={`${typeof window !== 'undefined' ? window.location.origin : ''}/pages/${page.slug}`}
        />
      </Head>

      <div className="min-h-screen">
        <div className="w-full px-0 py-0">
          <article className="w-full">
            {page.featured_image && (
              <div className={`rounded-2xl overflow-hidden shadow-xl mb-6 ${isVisualPage ? 'w-[90%] mx-auto' : ''}`}>
                <ContentImage
                  loading="eager"
                  fetchPriority="high"
                  sizes="90vw"
                  src={page.featured_image}
                  alt={page.title}
                  className="w-full h-[clamp(180px,46vw,420px)] object-cover"
                />
              </div>
            )}

            {/* 主体内容 */}
            <div className="w-full space-y-8">
              {isVisualPage
                ? renderVisualComponents(visualComponents)
                : (
                  <PageHtml
                    className="prose prose-lg max-w-none"
                    html={formatLegacyBody(page.content || t('page.empty'))}
                  />
                )}
            </div>

            {page.show_updated_date && (
              <div className={`flex items-center justify-end mt-10 pt-4 text-text-secondary ${isVisualPage ? 'w-[90%] mx-auto' : ''}`}>
                <Eye className="w-4 h-4 mr-2" />
                <span className="text-sm">
                  {t('page.updatedAt')} {formatDateTime(page.updated_at)}
                </span>
              </div>
            )}
          </article>
        </div>
      </div>
    </Layout>
  )
}

export const getServerSideProps: GetServerSideProps = async (context) => {
  const slug = context.params?.slug
  if (!slug || Array.isArray(slug)) {
    return { notFound: true }
  }

  const locale = ((context.req.headers['x-locale'] as string) || 'zh').toString()
  const apiBase = process.env.API_BASE_URL || 'http://localhost:3003'
  const url = `${apiBase}/api/pages/slug/${encodeURIComponent(slug)}?lang=${locale}`

  try {
    const direct = !context.req.headers['x-nextjs-data']
    const [response, initialSettings, initialNavigation, initialLanguages] = await Promise.all([
      fetch(url, { headers: visitorHeaders(context.req) }),
      getPublicSettings(locale),
      direct ? getPublicNavigation(locale) : [],
      direct ? getPublicLanguages() : []
    ])
    if (response.status === 404) return { notFound: true }
    const data = await response.json()

    if (!data?.success || !data?.data) {
      return {
        props: {
          initialLocale: locale,
          initialPage: null,
          initialError: data?.message || '页面不存在',
          initialSettings
        }
      }
    }

    const pageData = data.data
    if (!isPagePublished(pageData.published)) return { notFound: true }
    if (pageData.template_data && typeof pageData.template_data === 'string') {
      try {
        pageData.template_data = JSON.parse(pageData.template_data)
      } catch {
        pageData.template_data = null
      }
    }
    const suffixSsr = localeToSuffix(locale)
    if (pageData.template_data) {
      pageData.template_data = {
        ...pageData.template_data,
        components: applyLinkPrefix((pageData.template_data as any)?.components, suffixSsr)
      }
    }
    if (pageData.content && typeof pageData.content === 'string') {
      pageData.content = prefixHtmlInternalLinks(pageData.content, suffixSsr)
    }

    return {
      props: {
        initialLocale: locale,
        initialPage: pageData,
        initialError: null,
        initialNavigation,
        initialLanguages,
        initialNews: direct ? await getPublicNews(pageData.template_data?.components, locale) : {},
        initialSettings
      }
    }
  } catch (error) {
    console.error('SSR 获取页面失败:', error)
    return {
      props: {
        initialLocale: locale,
        initialPage: null,
        initialError: '加载页面时出错',
        initialSettings: null
      }
    }
  }
}
