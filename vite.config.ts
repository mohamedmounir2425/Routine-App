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
  let supabaseOrigin: string | null = null
  return {
    name: 'routine-space-shell-rewrite',
    configResolved(config) {
      const rawUrl = config.env?.VITE_SUPABASE_URL
      if (typeof rawUrl === 'string' && rawUrl.startsWith('https://')) {
        try {
          supabaseOrigin = new URL(rawUrl).origin
        } catch {
          supabaseOrigin = null
        }
      }
    },
    transformIndexHtml(html) {
      if (!supabaseOrigin || html.includes(supabaseOrigin)) return html
      return html.replace(
        '</head>',
        `    <link rel="preconnect" href="${supabaseOrigin}" crossorigin />\n  </head>`
      )
    },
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
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return;
          if (id.includes('/@xyflow/')) return 'vendor-flow';
          if (id.includes('/recharts/') || id.includes('/d3-')) return 'vendor-charts';
          if (id.includes('/@dnd-kit/')) return 'vendor-dnd';
          if (id.includes('/@phosphor-icons/')) return 'vendor-phosphor';
          if (id.includes('/framer-motion/') || id.includes('/motion-dom/') || id.includes('/motion-utils/')) return 'vendor-motion';
          if (id.includes('/antd/') || id.includes('/@ant-design/') || id.includes('/rc-') || id.includes('/@rc-component/')) return 'vendor-antd';
          if (id.includes('/lucide-react/')) return 'vendor-icons';
          if (id.includes('/dexie') || id.includes('/@supabase/')) return 'vendor-data';
          if (
            id.includes('/node_modules/react/') ||
            id.includes('/node_modules/react-dom/') ||
            id.includes('/node_modules/scheduler/') ||
            id.includes('/node_modules/react-router') ||
            id.includes('/node_modules/clsx/')
          ) {
            return 'vendor-react';
          }
        },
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
      injectRegister: 'script-defer',
      manifest: false,
      includeAssets: [],
      devOptions: {
        enabled: true,
        type: 'classic',
      },
      workbox: {
        importScripts: ['/sw-space-routing.js'],
        maximumFileSizeToCacheInBytes: 2 * 1024 * 1024,
        navigateFallback: '/index.html',
        navigateFallbackAllowlist: [/^(?!\/__).*/],
        navigateFallbackDenylist: [/^\/(worship|health|work|home|plans|today)(\/|$)/],
        globPatterns: [
          'index.html',
          'shells/*.html',
          'manifests/*.webmanifest',
          'sw-space-routing.js',
          'icon.svg',
          'icons/spaces/*.png',
          'assets/{main,vendor-react,vendor-data}-*.{js,css}',
        ],
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin, request }) =>
              sameOrigin &&
              url.pathname.startsWith('/assets/') &&
              (request.destination === 'script' || request.destination === 'style'),
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'app-lazy-chunks',
              expiration: { maxEntries: 140, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: ({ sameOrigin, request }) => sameOrigin && request.destination === 'font',
            handler: 'CacheFirst',
            options: {
              cacheName: 'app-fonts',
              expiration: { maxEntries: 40, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: ({ request }) => request.destination === 'image',
            handler: 'CacheFirst',
            options: {
              cacheName: 'app-images',
              expiration: { maxEntries: 100, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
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
