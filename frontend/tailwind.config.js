/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/lib/pageContent/**/*.{js,ts,jsx,tsx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        // DEFAULT 映射到主题 CSS 变量，使 bg-primary / from-primary / border-accent 等工具类生效
        primary: {
          DEFAULT: 'var(--color-primary)',
          50: '#eff6ff',
          100: '#dbeafe',
          200: '#bfdbfe',
          300: '#93c5fd',
          400: '#60a5fa',
          500: '#3b82f6',
          600: '#2563eb',
          700: '#1d4ed8',
          800: '#1e40af',
          900: '#1e3a8a',
        },
        secondary: {
          DEFAULT: 'var(--color-secondary)',
        },
        accent: {
          DEFAULT: 'var(--color-accent)',
        },
        tech: {
          dark: 'var(--color-surface)', darker: 'var(--color-background)', light: 'var(--color-surface-alt)',
          primary: 'var(--color-primary)', secondary: 'var(--color-secondary)', accent: 'var(--color-accent)',
          neon: 'var(--color-accent)', purple: 'var(--color-secondary)',
        },
        nav: {
          dark: 'var(--color-surface)', blue: 'var(--color-primary)', green: 'var(--color-accent)',
        },
        // 映射CSS变量到Tailwind颜色
        color: {
          primary: 'var(--color-primary)',
          secondary: 'var(--color-secondary)',
          accent: 'var(--color-accent)',
          background: 'var(--color-background)',
          surface: 'var(--color-surface)',
          surfaceAlt: 'var(--color-surface-alt)',
          border: 'var(--color-border)',
        },
        // 主题动态色板（themes.ts 运行时注入 --color-*-rgb 通道值；<alpha-value> 支持 bg-theme-x/60 等透明度写法）
        theme: {
          primary: 'rgba(var(--color-primary-rgb), <alpha-value>)',
          shadow: 'rgba(var(--color-shadow-rgb), <alpha-value>)',
          primaryContrast: 'rgba(var(--color-primary-contrast-rgb), <alpha-value>)',
          secondaryContrast: 'rgba(var(--color-secondary-contrast-rgb), <alpha-value>)',
          accentContrast: 'rgba(var(--color-accent-contrast-rgb), <alpha-value>)',
          success: 'rgba(var(--color-success-rgb), <alpha-value>)',
          successContrast: 'rgba(var(--color-success-contrast-rgb), <alpha-value>)',
          warning: 'rgba(var(--color-warning-rgb), <alpha-value>)',
          warningContrast: 'rgba(var(--color-warning-contrast-rgb), <alpha-value>)',
          error: 'rgba(var(--color-error-rgb), <alpha-value>)',
          errorContrast: 'rgba(var(--color-error-contrast-rgb), <alpha-value>)',
          info: 'rgba(var(--color-info-rgb), <alpha-value>)',
          infoContrast: 'rgba(var(--color-info-contrast-rgb), <alpha-value>)',
          secondary: 'rgba(var(--color-secondary-rgb), <alpha-value>)',
          accent: 'rgba(var(--color-accent-rgb), <alpha-value>)',
          background: 'rgba(var(--color-background-rgb), <alpha-value>)',
          surface: 'rgba(var(--color-surface-rgb), <alpha-value>)',
          surfaceAlt: 'rgba(var(--color-surface-alt-rgb), <alpha-value>)',
          text: 'rgba(var(--color-text-primary-rgb), <alpha-value>)',
          textPrimary: 'rgba(var(--color-text-primary-rgb), <alpha-value>)',
          textSecondary: 'rgba(var(--color-text-secondary-rgb), <alpha-value>)',
          textMuted: 'rgba(var(--color-text-muted-rgb), <alpha-value>)',
          divider: 'rgba(var(--color-divider-rgb), <alpha-value>)',
          border: 'rgba(var(--color-border-rgb), <alpha-value>)',
        },
        semantic: {
          cta: {
            primary: 'rgba(var(--semantic-cta-primary-bg-rgb), <alpha-value>)',
            text: 'rgba(var(--semantic-cta-primary-text-rgb), <alpha-value>)',
            secondary: { border: 'var(--semantic-cta-secondary-border)' },
          },
          hero: { accent: 'rgba(var(--semantic-hero-accent-rgb), <alpha-value>)' },
          mutedBg: 'rgba(var(--semantic-muted-bg-rgb), <alpha-value>)',
          panel: 'rgba(var(--semantic-panel-bg-rgb), <alpha-value>)',
          panelBorder: 'rgba(var(--semantic-panel-border-rgb), <alpha-value>)',
          tagBg: 'var(--semantic-tag-bg)',
          tagText: 'var(--semantic-tag-text)',
          dividerStrong: 'var(--semantic-divider-strong)',
        },
        text: {
          primary: 'var(--color-text-primary)',
          secondary: 'var(--color-text-secondary)',
          muted: 'var(--color-text-muted)',
        }
      },
      boxShadow: {
        semantic: '0 2px 8px rgb(0 0 0 / 0.12)',
      },
      backgroundImage: {
        'gradient-radial': 'radial-gradient(var(--tw-gradient-stops))',
        'gradient-conic':
          'conic-gradient(from 180deg at 50% 50%, var(--tw-gradient-stops))',
        'tech-gradient': 'var(--gradient-primary)',
        'hero-gradient': 'var(--gradient-hero)',
        'tech-futuristic-gradient': 'var(--gradient-hero)',
        'tech-accent-gradient': 'var(--gradient-secondary)',
      },
      animation: {
        'float': 'float 6s ease-in-out infinite',
        'glow': 'glow 2s ease-in-out infinite alternate',
        'slide-up': 'slideUp 0.5s ease-out',
        'fade-in': 'fadeIn 0.6s ease-out',
        'pulse-slow': 'pulse 4s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'border-glow': 'borderGlow 2s linear infinite',
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-20px)' },
        },
        glow: {
          'from': { boxShadow: '0 0 20px var(--color-accent)' },
          'to': { boxShadow: '0 0 30px var(--color-accent), 0 0 40px var(--color-accent)' },
        },
        borderGlow: {
          '0%, 100%': { boxShadow: '0 0 5px var(--color-accent), 0 0 10px var(--color-accent)' },
          '50%': { boxShadow: '0 0 10px var(--color-accent), 0 0 20px var(--color-accent), 0 0 30px var(--color-accent)' },
        },
        slideUp: {
          'from': { transform: 'translateY(100%)', opacity: '0' },
          'to': { transform: 'translateY(0)', opacity: '1' },
        },
        fadeIn: {
          'from': { opacity: '0' },
          'to': { opacity: '1' },
        }
      }
    },
  },
  plugins: [],
}
