// 语言表允许自定义 URL 后缀。HTML 使用合法的语言标签，接口仍使用库中的原值。
export function documentLanguage(locale?: string) {
  if (!locale || locale === 'zh') return 'zh-CN'
  try {
    return Intl.getCanonicalLocales(locale.replace(/_/g, '-'))[0] || 'und'
  } catch {
    return 'und'
  }
}
