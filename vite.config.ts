import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages serves the app from /<repo>/
const base = process.env.BASE_PATH ?? '/Jurnal-cafea/';

export default defineConfig({
  base,
  plugins: [
    preact(),
    VitePWA({
      // Versiunea nouă așteaptă până nu ești într-un formular (src/update.ts).
      registerType: 'prompt',
      includeAssets: ['icons/apple-touch-icon.png', 'icons/favicon.svg'],
      manifest: {
        name: 'Jurnal de cafea',
        short_name: 'Cafea',
        description: 'Cafelele tale, râșnițele, metodele de preparare și fiecare extracție.',
        lang: 'ro',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#EEF1EC',
        theme_color: '#EEF1EC',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        globIgnores: ['ocr/**'],
        // Notificările pentru alarmele de întreținere (public/push-sw.js).
        importScripts: ['push-sw.js'],
        navigateFallback: `${base}index.html`,
        runtimeCaching: [
          {
            // OCR engine (~6 MB): downloaded only the first time a photo is read, then kept offline.
            urlPattern: ({ url }) => url.pathname.startsWith(`${base}ocr/`),
            handler: 'CacheFirst',
            options: { cacheName: 'ocr-engine', expiration: { maxEntries: 10 } },
          },
        ],
      },
    }),
  ],
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
});
