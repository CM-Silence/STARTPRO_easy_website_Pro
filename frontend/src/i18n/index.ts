import { createInstance } from 'i18next'
import zh from './locales/zh/common'
import en from './locales/en/common'
import { de, fr, ja } from './locales/public'

const messages = { zh, en, de, fr, ja }
export type Locale = keyof typeof messages
export const LOCALES = Object.keys(messages) as Locale[]
export const defaultLocale: Locale = 'zh'

// UI 语言和 CMS 的语言代码分开。区域变体复用主语言文案，不能改写请求中的原始代码。
// 每个 Provider 独享实例，并发 SSR 或切换路由都不会改变其他页面的语言。
export function createTranslations(locale: string) {
  const key = locale.split(/[-_]/)[0].toLowerCase()
  const lng = Object.prototype.hasOwnProperty.call(messages, key) ? key as Locale : defaultLocale
  const translations = createInstance()
  translations.init({
    initAsync: false,
    lng,
    fallbackLng: defaultLocale,
    ns: ['common'],
    defaultNS: 'common',
    resources: { zh: { common: zh }, [lng]: { common: messages[lng] } },
    interpolation: { escapeValue: false },
  })
  return translations
}
