import type { NavigationItem, News } from '@/types'
import type { TemplateComponent } from '@/types/templates'
import type { EnabledLang } from '@/i18n/LocaleProvider'

// 仅在直接请求 HTML 时补齐无需脚本即可阅读的内容。辅助接口出错不能挡住正文。
async function publicList<T>(path: string): Promise<T[]> {
  const base = process.env.API_BASE_URL || 'http://localhost:3003'
  try {
    const response = await fetch(`${base}/api/${path}`, { signal: AbortSignal.timeout(1500) })
    if (response.ok) {
      const json = await response.json()
      if (json?.success && Array.isArray(json.data)) return json.data
    }
  } catch { /* 客户端仍可从同语言缓存或公开接口恢复 */ }
  return []
}

export async function getPublicLanguages() {
  const languages = await publicList<EnabledLang>('languages')
  return languages.filter(lang => lang.is_enabled === 1)
}

export function getPublicNavigation(locale: string) {
  return publicList<NavigationItem>(`navigation?lang=${encodeURIComponent(locale)}`)
}

export async function getPublicNews(components: TemplateComponent[] | undefined, locale: string) {
  const result: Record<number, News[]> = {}
  if (!Array.isArray(components)) return result
  const requests = new Map<string, Promise<News[]>>()
  const read = (query: string) => {
    if (!requests.has(query)) requests.set(query, publicList<News>(`news/${query}&lang=${encodeURIComponent(locale)}`))
    return requests.get(query)!
  }
  await Promise.all(components.map(async (component, index) => {
    if (!component?.props) return
    const { type, props } = component
    if (type === 'news-index') {
      const limit = Number(props.pageSize) || 10
      const skip = Number(props.skipFirst) || 0
      result[index] = await read(`index?page=1&limit=${limit}&skip=${skip}`)
    } else if (type === 'news-list') {
      const articles: { newsId?: number | string }[] = Array.isArray(props.articles) ? props.articles : []
      if (props.viewMode === 'custom') {
        const ids = articles.map(article => Number(article?.newsId)).filter(id => Number.isInteger(id) && id > 0)
        const items = ids.length ? await read(`batch?ids=${ids.join(',')}`) : []
        const byId = new Map(items.map(item => [item.id, item]))
        result[index] = ids.map(id => byId.get(id)).filter((item): item is News => !!item)
      } else {
        result[index] = await read(`latest?limit=${articles.length || 3}&pinFirst=${props.pinFirst !== false}`)
      }
    }
  }))
  return result
}
