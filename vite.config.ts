import { fileURLToPath, URL } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

const SPACE_SHELL_IDS = ['worship', 'health', 'work', 'home', 'plans', 'today'] as const

function createSpaceShellRewriteMiddleware() {
  return (
    req: { method?: string; url?: string; headers?: Record<string, string | string[] | undefined> },
    _res: unknown,
    next: () => void,
  ) => {
    const rawUrl = req.url ?? '/'
    const method = req.method ?? 'GET'
    if (method !== 'GET' && method !== 'HEAD') {
      next()
      return
    }
    const accept = String(req.headers?.accept ?? '')
    const [pathname] = rawUrl.split('?')
    const isAsset = /\.[a-z0-9]+$/i.test(pathname) && !pathname.endsWith('.html')
    if (isAsset || (accept && !accept.includes('text/html') && !accept.includes('*/*'))) {
      next()
      return
    }
    const firstSegment = pathname.split('/')[1]?.toLowerCase() ?? ''
    if ((SPACE_SHELL_IDS as readonly string[]).includes(firstSegment)) {
      const searchIndex = rawUrl.indexOf('?')
      const search = searchIndex >= 0 ? rawUrl.slice(searchIndex) : ''
      req.url = `/shells/${firstSegment}.html${search}`
    }
    next()
  }
}

function spaceShellDevRewritePlugin(): Plugin {
  return {
    name: 'routine-space-shell-rewrite',
    configureServer(server) {
      server.middlewares.use(createSpaceShellRewriteMiddleware())
    },
    configurePreviewServer(server) {
      server.middlewares.use(createSpaceShellRewriteMiddleware())
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        worship: fileURLToPath(new URL('./shells/worship.html', import.meta.url)),
        health: fileURLToPath(new URL('./shells/health.html', import.meta.url)),
        work: fileURLToPath(new URL('./shells/work.html', import.meta.url)),
        home: fileURLToPath(new URL('./shells/home.html', import.meta.url)),
        plans: fileURLToPath(new URL('./shells/plans.html', import.meta.url)),
        today: fileURLToPath(new URL('./shells/today.html', import.meta.url)),
      },
    },
  },
  server: {
    host: true, // يتيح فتح السيرفر من الموبايل على نفس الشبكة المحلية
    port: 5185, // بورت مخصص للمشروع (متطابق مع سكريبت tunnel) لتجنب التعارض مع مشاريع Vite الأخرى على 5173
    strictPort: false, // لو شغّلت نسختين من المشروع يزود البورت تلقائياً +1 (5185 -> 5186 -> 5187)
    allowedHosts: ['192.168.1.7.nip.io'], // يسمح بالوصول عبر روابط النفق (Tunnels) والشبكة
  },
  preview: {
    host: true,
    port: 4185,
    strictPort: false,
  },
  plugins: [
    spaceShellDevRewritePlugin(),
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: false,
      includeAssets: [
        'icon.svg',
        'icon-192.png',
        'icon-512.png',
        'sw-space-routing.js',
        'manifests/*.webmanifest',
        'icons/spaces/*.png',
      ],
      devOptions: {
        enabled: true,
        type: 'classic',
      },
      workbox: {
        importScripts: ['/sw-space-routing.js'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallback: '/index.html',
        navigateFallbackAllowlist: [/^(?!\/__).*/],
        navigateFallbackDenylist: [/^\/(worship|health|work|home|plans|today)(\/|$)/],
        globPatterns: ['**/*.{js,css,html,ico,png,svg,jpg,woff2,webmanifest}'],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-cache',
              expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'gstatic-fonts-cache',
              expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
})
