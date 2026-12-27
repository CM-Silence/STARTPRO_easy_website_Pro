export const MIN_BANNER_HEIGHT = 120
export const MAX_BANNER_HEIGHT = 1200
export const DEFAULT_BANNER_HEIGHT = 480

export function resolveBannerHeight(value: unknown): number {
  const height = typeof value === 'string' && value.trim() ? Number(value) : value
  if (typeof height !== 'number' || !Number.isFinite(height)) return DEFAULT_BANNER_HEIGHT
  return Math.max(MIN_BANNER_HEIGHT, Math.min(MAX_BANNER_HEIGHT, Math.round(height)))
}
