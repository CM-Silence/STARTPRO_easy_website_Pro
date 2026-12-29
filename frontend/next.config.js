// Keep the image optimizer, browser API proxy and SSR on the same backend.
const apiBase = (process.env.API_BASE_URL || 'http://127.0.0.1:3003').replace(/\/+$/, '')

/** @type {import('next').NextConfig} */
const nextConfig = {
  // 这些依赖发布的 ESM 仍含可选链、类字段等语法，随官网一起按 browserslist 编译。
  transpilePackages: ['i18next', 'react-i18next', 'lenis'],
  experimental: {
    cpus: 1,
  },
  assetPrefix: process.env.NODE_ENV === 'production' ? '' : '',
  images: {
    remotePatterns: [{ hostname: 'localhost' }, { hostname: '10.1.1.55' }],
    deviceSizes: [480, 640, 750, 828, 1080, 1200, 1280, 1440, 1560, 1920, 2048, 3840],
    minimumCacheTTL: 3600
  },
  async rewrites() {
    return {
      beforeFiles: [{
        source: '/:suffix((?!api|static|uploads|system-default|ck-umd|favicon)[a-z0-9][a-z0-9_-]*)/:path*',
        has: [{ type: 'header', key: 'x-pailink-strip-locale', value: '1' }],
        destination: '/:path*'
      }],
      afterFiles: [
        { source: '/about', destination: '/pages/about' },
        { source: '/services', destination: '/pages/services' },
        { source: '/contact', destination: '/pages/contact' },
        { source: '/api/:path*', destination: `${apiBase}/api/:path*` },
        { source: '/uploads/:path*', destination: `${apiBase}/uploads/:path*` },
        { source: '/system-default/:path*', destination: `${apiBase}/system-default/:path*` }
      ],
      fallback: []
    }
  }
}
module.exports = nextConfig
