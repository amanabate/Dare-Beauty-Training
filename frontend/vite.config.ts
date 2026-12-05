import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

// Laravel API (backend/, `composer dev`). The browser always calls same-origin /api/*.
const API_TARGET = process.env.VITE_API_PROXY_TARGET ?? 'http://localhost:4000';
const apiProxy = {
  '/api': {
    target: API_TARGET,
    // Pass the client IP on, so the API's per-IP rate limits see real users.
    xfwd: true,
  },
};

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // A new version waits until the user agrees to refresh (src/components/pwa/PwaUpdatePrompt.tsx).
      registerType: 'prompt',
      injectRegister: false,
      // Serve the manifest and a service worker on `npm run dev` too. Without them Chrome reports
      // "no manifest" and never offers to install, so the Install App button can only show steps.
      devOptions: {
        enabled: true,
        type: 'module',
        navigateFallbackAllowlist: [/^\/$/],
      },
      includeAssets: ['images/dareLogo.jpeg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: "Dare Women's & Men's Beauty Training Institute",
        short_name: 'Dare Beauty',
        description:
          'Professional beauty vocational training in Hair Dressing, Barbering, Makeup Artistry, Nail Tech, Beauty Therapy, Lash Extensions and Waxing.',
        id: '/',
        lang: 'en',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'any',
        background_color: '#0F0F10',
        theme_color: '#0F0F10',
        categories: ['education'],
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        // Shown in the richer install dialog on desktop (wide) and mobile (narrow).
        screenshots: [
          { src: '/screenshots/home-wide.jpg', sizes: '1280x800', type: 'image/jpeg', form_factor: 'wide', label: 'Dare Beauty Training Institute home page' },
          { src: '/screenshots/admin-wide.jpg', sizes: '1280x800', type: 'image/jpeg', form_factor: 'wide', label: 'Admin dashboard' },
          { src: '/screenshots/home-narrow.jpg', sizes: '1080x1920', type: 'image/jpeg', form_factor: 'narrow', label: 'Home page on a phone' },
          { src: '/screenshots/student-narrow.jpg', sizes: '1080x1920', type: 'image/jpeg', form_factor: 'narrow', label: 'Student portal on a phone' },
        ],
        shortcuts: [
          { name: 'Sign In', url: '/auth/signin', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
        ],
      },
      workbox: {
        // App shell + images are precached so the app opens offline. The 16 MB video is not.
        globPatterns: ['**/*.{js,css,html,png,jpg,jpeg,svg,ico,webmanifest}'],
        // Splash screens and store screenshots are only needed when installing.
        globIgnores: ['splash/**', 'screenshots/**'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        navigateFallback: '/index.html',
        // API calls (auth, chat stream, uploads) always go to the network, never the cache.
        navigateFallbackDenylist: [/^\/api\//],
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.origin === 'https://fonts.googleapis.com',
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'google-fonts-stylesheets' },
          },
          {
            urlPattern: ({ url }) => url.origin === 'https://fonts.gstatic.com',
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-webfonts',
              expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: ({ url }) => url.origin === 'https://images.unsplash.com',
            handler: 'CacheFirst',
            options: {
              cacheName: 'unsplash-images',
              expiration: { maxEntries: 60, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  // Port 3100, not 3000: other local projects (e.g. WKU Fresh Exam Hub) use 3000, and a browser keeps
  // one service worker / installed app per address, so two PWAs on one port take over each other.
  // strictPort: fail loudly instead of drifting onto another app's port.
  server: { port: 3100, strictPort: true, proxy: apiProxy },
  preview: { port: 3100, strictPort: true, proxy: apiProxy },
});
