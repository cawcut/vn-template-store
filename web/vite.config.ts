import react from '@vitejs/plugin-react'
import { i18nMessages } from './build/i18nMessages'
import { emojiData } from './build/emojiData'
import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'
import { withStoreIcon, withStoreTitle } from '../src/showcase-build'

// In dev the Vite server serves the pages and forwards API and file requests
// to the Fastify server (npm run dev at the repo root, port 3000).
// Use IPv4 explicitly: another local app may bind IPv6 localhost:3000.
const backend = 'http://127.0.0.1:3000'

export default defineConfig(({ command }) => ({
  base: command === 'build' ? './' : '/',
  define: {
    __DEV_SHARE_LINK_OVERRIDE__: JSON.stringify(
      process.env.DEV_SHARE_LINK_OVERRIDE || ''
    ),
    __DEV_SHARE_PUBLIC_URL__: JSON.stringify(
      process.env.DEV_SHARE_PUBLIC_URL || ''
    ),
  },
  plugins: [
    i18nMessages(),
    emojiData(),
    react(),
    {
      name: 'store-icon-html',
      apply: 'serve',
      async transformIndexHtml(html) {
        try {
          const response = await fetch(`${backend}/api/public/store`, {
            signal: AbortSignal.timeout(2000),
          })
          if (!response.ok) return html
          const store = (await response.json()) as {
            logo?: string
            store_name?: string
          }
          return withStoreTitle(
            withStoreIcon(html, store.logo),
            store.store_name
          )
        } catch {
          return html
        }
      },
    },
  ],
  // Keep the interactive dev server independent of programmatic test servers.
  // Rewriting a running server's dependency cache can load two React runtimes.
  cacheDir: fileURLToPath(
    new URL('./node_modules/.vite/development', import.meta.url)
  ),
  resolve: {
    dedupe: ['react', 'react-dom'],
  },
  // Prebundle the lazy preview and plugins to avoid an optimizer update
  // when the first image preview is opened.
  optimizeDeps: {
    include: [
      'react-easy-crop',
      'yet-another-react-lightbox',
      'yet-another-react-lightbox/plugins/zoom',
      'yet-another-react-lightbox/plugins/fullscreen',
      'yet-another-react-lightbox/plugins/rotate',
    ],
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('/node_modules/')) return
          if (id.includes('/react-aria/') || id.includes('/react-stately/'))
            return 'aria-runtime'
          if (/\/(react|react-dom|scheduler)\//.test(id)) return 'react-runtime'
          if (
            id.includes('/react-aria-components/') ||
            id.includes('/@react-aria/') ||
            id.includes('/@react-stately/') ||
            id.includes('/@react-types/')
          )
            return 'react-aria'
          if (id.includes('/@tanstack/')) return 'query'
          if (id.includes('/styled-components/') || id.includes('/stylis/'))
            return 'styled-components'
          if (
            id.includes('/@formatjs/') ||
            id.includes('/intl-messageformat/') ||
            id.includes('/use-intl/')
          )
            return 'intl'
        },
      },
    },
  },
  server: {
    port: 8888,
    strictPort: true,
    proxy: {
      '/vnflow': backend,
      '/api': backend,
      '/showcase-data': backend,
      '/files': backend,
      '/upload': backend,
      '/healthz': backend,
    },
  },
}))
