import type { ThemeComponentStyles } from './themes'

export const componentThemes: ThemeComponentStyles = {
  header: {
    base: {
      backgroundColor: 'var(--semantic-panel-bg, var(--color-surface))',
      color: 'var(--color-text-primary)',
      boxShadow: '0 4px 6px -1px rgba(var(--color-text-muted-rgb), 0.08), 0 2px 4px -1px rgba(var(--color-text-muted-rgb), 0.04)',
      transition: 'all 0.3s ease'
    },
    scrolled: {
      backgroundColor: 'rgba(var(--color-surface-rgb), 0.95)',
      boxShadow: '0 10px 25px rgba(var(--color-text-muted-rgb), 0.12)',
      backdropFilter: 'blur(10px)'
    }
  },
  footer: {
    base: {
      backgroundColor: 'var(--semantic-panel-bg, var(--color-surface))',
      color: 'var(--color-text-primary)',
      borderTop: '1px solid var(--semantic-panel-border, var(--color-divider))'
    }
  },
  button: {
    base: {
      padding: '0.5rem 1.25rem',
      borderRadius: 'calc(0.5rem * var(--theme-radius-scale, 1))',
      transition: 'all 0.2s ease'
    },
    primary: {
      backgroundColor: 'var(--semantic-cta-primary-bg, var(--color-primary))',
      color: 'var(--semantic-cta-primary-text)',
      border: 'none'
    },
    secondary: {
      backgroundColor: 'transparent',
      color: 'var(--color-text-primary)',
      border: '1px solid var(--semantic-cta-secondary-border, var(--color-border))'
    }
  },
  card: {
    base: {
      backgroundColor: 'var(--semantic-panel-bg, var(--color-surface))',
      borderRadius: 'calc(0.75rem * var(--theme-radius-scale, 1))',
      border: '1px solid var(--semantic-panel-border, var(--color-border))',
      boxShadow: '0 10px 20px rgba(var(--color-shadow-rgb), 0.06)'
    }
  }
}

export const getThemeClass = (themeId: string, component?: string, variant?: string): string => {
  if (!component) {
    return `theme-${themeId}`
  }
  if (!variant) {
    return `theme-${themeId}-${component}`
  }
  return `theme-${themeId}-${component}-${variant}`
}
