import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// Relative base, so the same build works at a domain root and under github.io/<repo>/.
export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/*.png', 'icons/icon.svg'],
      manifest: {
        name: 'WhatSnake: what snake is that?',
        short_name: 'WhatSnake',
        description: 'Photograph a snake and see what it most likely is. Free, and works offline.',
        lang: 'en-ZA',
        theme_color: '#1F5140',
        background_color: '#F1F5F1',
        display: 'standalone',
        orientation: 'portrait',
        start_url: './',
        scope: './',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // The project page, the sitemap and Google's check file are not part of the app, so the app must not answer for them.
        navigateFallbackDenylist: [/\/about(\/|$)/, /\/sitemap\.xml$/, /\/google[^/]*\.html$/],
        globPatterns: ['**/*.{js,mjs,css,html,woff2,svg,png,json}'],
        // Large files are fetched on first use, then kept for offline use.
        globIgnores: ['about/**', 'google*.html', '**/species/**', '**/*.onnx', '**/*.wasm'],
        maximumFileSizeToCacheInBytes: 5_000_000,
        runtimeCaching: [
          {
            // The model URL carries ?v=<version> from labels.json, so a new model is never mixed with an old cache.
            urlPattern: ({ url }) => /\.(onnx|wasm)$/.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'recognition', expiration: { maxEntries: 8 }, cacheableResponse: { statuses: [200] } },
          },
          {
            urlPattern: ({ url }) => /\/species\//.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'species-photos', expiration: { maxEntries: 300 }, cacheableResponse: { statuses: [200] } },
          },
        ],
      },
    }),
  ],
  worker: { format: 'es' },
  test: { include: ['tests/**/*.test.ts', 'src/**/*.test.ts'], environment: 'node' },
})
