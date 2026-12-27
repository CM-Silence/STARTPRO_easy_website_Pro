import { Html, Head, Main, NextScript } from 'next/document'

import type { DocumentProps } from 'next/document'
import { documentLanguage } from '@/i18n/language'
import { getSettingsTheme, getThemeVariables } from '@/styles/themes'

export default function Document({ __NEXT_DATA__ }: DocumentProps) {
  const page = __NEXT_DATA__.props.pageProps
  const theme = getSettingsTheme(page?.initialSettings ?? page?.settings)
  return (
    <Html lang={documentLanguage(page?.initialLocale)} className={`theme-${theme.id}`} style={getThemeVariables(theme)}>
      <Head>
        {/* Global assets / preconnect */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      </Head>
      <body className="antialiased">
        <Main />
        <NextScript />
      </body>
    </Html>
  )
}
