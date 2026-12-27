import { getThemeById } from './themes'

const getIntensity = (themeId?: string) => getThemeById(themeId || '').intensity

export const getHoverStyle = (themeId?: string) => {
  const intensity = getIntensity(themeId)
  return {
    transition: 'transform 0.2s ease, box-shadow 0.2s ease',
    transform: `scale(${intensity.hoverScale})`,
    boxShadow: `0 16px calc(32px * ${intensity.shadowStep}) rgba(var(--color-shadow-rgb), ${0.08 * intensity.shadowStep})`
  }
}

export const getShadowStyle = (themeId?: string, level: number = 1) => {
  const intensity = getIntensity(themeId)
  const depth = Math.max(0.2, intensity.shadowStep * level)
  return {
    boxShadow: `0 ${12 * level}px calc(28px * ${depth}) rgba(var(--color-shadow-rgb), ${0.08 * depth})`
  }
}

export const getAccentGlow = (themeId?: string, colorVar = 'var(--semantic-hero-accent)') => {
  const intensity = getIntensity(themeId)
  const glow = intensity.accentGlow
  return {
    boxShadow: `0 0 ${60 * glow}px ${colorVar}`,
    filter: `drop-shadow(0 0 ${20 * glow}px ${colorVar})`
  }
}
