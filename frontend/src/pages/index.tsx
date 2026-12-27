import { getPublicSettings } from '@/lib/publicSettings'
import type { GetServerSideProps } from 'next'
import BackgroundRenderer from '@/components/theme-backgrounds/BackgroundRenderer'
import { useSettings } from '@/contexts/SettingsContext'
import { getSettingsTheme, resolveBackgroundEffect } from '@/styles/themes'
import { useTranslation } from 'react-i18next'
import { localeToSuffix } from '@/i18n/localizeContent'
import { isPagePublished } from '@/lib/pagePublication'
import { visitorHeaders } from '@/lib/visitorHeaders'

export default function HomePage() {
  const { t } = useTranslation('common')

  const { settings } = useSettings()
  const features = [
    { title: t('home.feature1Title'), description: t('home.feature1Desc') },
    { title: t('home.feature2Title'), description: t('home.feature2Desc') },
    { title: t('home.feature3Title'), description: t('home.feature3Desc') }
  ]

  return (
    <div className="relative isolate min-h-screen overflow-hidden bg-theme-background text-theme-text">
      <BackgroundRenderer effect={resolveBackgroundEffect(getSettingsTheme(settings), settings?.theme_background)} />
      <div className="relative max-w-6xl mx-auto px-6 py-24 lg:py-32">
        <div className="text-center space-y-8">
          <span className="inline-flex items-center gap-2 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.3em] rounded-full border border-semantic-panelBorder/70 bg-semantic-panel/60 text-theme-textSecondary backdrop-blur">
            {t('home.welcome')}
          </span>

          <h1 className="text-4xl md:text-6xl font-bold leading-tight text-theme-text">
            {t('home.subtitle')}
          </h1>

          <p className="text-lg md:text-xl text-theme-textSecondary max-w-3xl mx-auto">
            {t('home.intro')}
          </p>

          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <a
              href="/admin/login"
              className="px-8 py-3 rounded-full font-semibold text-sm tracking-wide shadow-[0_20px_60px_rgba(var(--color-primary-rgb),0.35)] transition-transform hover:-translate-y-0.5"
              style={{
                background: 'var(--semantic-cta-primary-bg)',
                color: 'var(--semantic-cta-primary-text)'
              }}
            >
              {t('home.enterAdmin')}
            </a>
            <a
              href="/admin/pages"
              className="px-8 py-3 rounded-full font-semibold text-sm tracking-wide border border-semantic-cta-secondary-border text-theme-text hover:bg-semantic-mutedBg/70 transition-colors"
            >
              {t('home.goPageManager')}
            </a>
          </div>
        </div>

        <div className="mt-16 grid grid-cols-1 md:grid-cols-3 gap-6">
          {features.map(feature => (
            <div
              key={feature.title}
              className="bg-semantic-panel/90 border border-semantic-panelBorder rounded-2xl p-6 backdrop-blur shadow-[0_25px_80px_rgba(15,23,42,0.12)]"
            >
              <h3 className="text-xl font-semibold text-theme-text mb-3">{feature.title}</h3>
              <p className="text-sm text-theme-textSecondary leading-relaxed">{feature.description}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export const getServerSideProps: GetServerSideProps = async ({ req }) => {
  const locale = String(req.headers['x-locale'] || 'zh')
  const fallback = async () => ({ props: { initialLocale: locale, initialSettings: await getPublicSettings(locale) } })
  const base = process.env.API_BASE_URL || 'http://localhost:3003'
  try {
    const url = `${base}/api/pages/slug/home?lang=${encodeURIComponent(locale)}`
    const signal = AbortSignal.timeout(5000)
    const headers = visitorHeaders(req)
    const response = await fetch(url, { method: 'HEAD', headers, signal })
    if (response.ok) {
      // Older Express servers route HEAD through GET, including for draft pages.
      const published = response.headers.get('x-page-published')
      if (published === null) {
        const detail = await fetch(url, { headers, signal })
        const page = detail.ok ? await detail.json() : null
        if (!page?.success || !isPagePublished(page.data?.published)) return fallback()
      } else if (published !== '1') {
        return fallback()
      }
      const suffix = localeToSuffix(locale)
      return { redirect: { destination: `${suffix ? '/' + suffix : ''}/pages/home`, permanent: false } }
    }
  } catch (error) {
    console.warn('首页暂时无法加载', error)
  }
  return fallback()
}
