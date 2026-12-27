import type { Settings } from '@/types'

/** Read the current site's public settings for the initial document and its first React render. */
export async function getPublicSettings(locale: string): Promise<Settings | null> {
  const base = process.env.API_BASE_URL || 'http://localhost:3003'
  try {
    const response = await fetch(`${base}/api/settings?lang=${encodeURIComponent(locale)}`, {
      signal: AbortSignal.timeout(5000)
    })
    if (!response.ok) return null
    const data = await response.json()
    return data?.success && data.data ? data.data : null
  } catch {
    // The client can still hydrate from its settings cache when the upstream API is unavailable.
    return null
  }
}
