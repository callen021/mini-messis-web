/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

// BASE_PATH is set by the GitHub Pages deploy workflow (e.g. "/mini-messis-web/").
// Locally and on hosts that serve from the domain root it is "/".
const base = process.env.BASE_PATH ?? '/';

export default defineConfig({
  base,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['apple-touch-icon.png', 'favicon.png', 'icon.svg'],
      manifest: {
        name: "Mini-Messi's",
        short_name: "Mini-Messi's",
        description: 'Lineups, playing time, games and skills for youth-sports teams.',
        theme_color: '#0b7a4b',
        background_color: '#f2f2f7',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '.',
        scope: '.',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,woff2}'],
        // Field artwork is large and per sport; cache it on first use rather than precaching it all.
        // Library games are whole pages of their own (D124): fetched when opened, never precached,
        // and never answered with the app shell.
        // The 512px badge art opens one at a time in a badge's detail; the 128px set is precached.
        globIgnores: ['**/fields/**', '**/games/**', '**/badges/*.png'],
        navigateFallbackDenylist: [/\/games\//],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.includes('/games/'),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'library-games', expiration: { maxEntries: 8 } },
          },
          {
            urlPattern: ({ url }) => url.pathname.includes('/fields/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'field-images',
              expiration: { maxEntries: 16, maxAgeSeconds: 60 * 60 * 24 * 90 },
            },
          },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    // Listen on the LAN so the dev build can be opened on a phone; Vite prints the Network URL.
    host: true,
  },
  preview: {
    host: true,
  },
  build: {
    target: 'es2022',
    sourcemap: false,
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    css: false,
    coverage: {
      provider: 'v8',
      include: ['src/sports/**', 'src/lib/**'],
      exclude: ['src/lib/database.types.ts'],
      reporter: ['text', 'html'],
    },
  },
});
