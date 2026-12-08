import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import pkg from './package.json' with { type: 'json' }

// Publica la versión para que la app instalada pueda decir a qué versión se actualizará (pantalla 14).
const versionFile = () => ({
  name: 'orbita-version-file',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version: pkg.version }) })
  },
})

// Precarga las fuentes que usa la primera pantalla (latín): el navegador las pide junto con el CSS,
// en vez de descubrirlas después de aplicar los estilos.
const preloadFonts = () => ({
  name: 'orbita-preload-fonts',
  transformIndexHtml: {
    order: 'post',
    handler(html, { bundle }) {
      const names = Object.keys(bundle || {}).filter((f) => /red-hat-(display|text)-latin-wght-normal.*\.woff2$/.test(f))
      return names.map((f) => ({ tag: 'link', attrs: { rel: 'preload', as: 'font', type: 'font/woff2', crossorigin: '', href: `/${f}` }, injectTo: 'head' }))
    },
  },
})

// En desarrollo, Vite (puerto 5173) reenvía /api al backend (puerto 3001): para el navegador es el mismo origen.
const api = { '/api': { target: 'http://localhost:3001', changeOrigin: false } }

// https://vite.dev/config/
export default defineConfig({
  server: { proxy: api },
  preview: { proxy: api },
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  plugins: [
    react(),
    versionFile(),
    preloadFonts(),
    VitePWA({
      // «prompt»: la app avisa cuando hay una versión nueva (pantalla 14) y el usuario decide cuándo actualizar.
      registerType: 'prompt',
      includeAssets: ['favicon.png', 'apple-touch-icon.png'],
      manifest: {
        id: '/',
        name: 'Órbita Kids',
        short_name: 'Órbita Kids',
        description:
          'Panel para docentes y direcciones de primaria: avance de sumas, actividades y administración de la escuela, aun sin conexión.',
        lang: 'es-MX',
        dir: 'ltr',
        start_url: '/app?source=pwa',
        scope: '/',
        display: 'standalone',
        display_override: ['window-controls-overlay', 'standalone'],
        orientation: 'any',
        background_color: '#0b0d24',
        theme_color: '#0b0d24',
        categories: ['education', 'productivity'],
        icons: [
          { src: '/pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        // Capturas para la ventana de instalación (Chrome y Edge las muestran en «Instalar»).
        screenshots: [
          { src: '/screenshots/panel-docente.png', sizes: '1280x720', type: 'image/png', form_factor: 'wide', label: 'Panel del docente: grupos, resultados y estudiantes que necesitan apoyo' },
          { src: '/screenshots/portada-escritorio.png', sizes: '1280x720', type: 'image/png', form_factor: 'wide', label: 'Portada de Órbita Kids' },
          { src: '/screenshots/acceso-movil.png', sizes: '540x960', type: 'image/png', form_factor: 'narrow', label: 'Acceso desde el teléfono' },
        ],
        shortcuts: [
          { name: 'Crear actividad', url: '/docente/actividades/nueva', icons: [{ src: '/pwa-192.png', sizes: '192x192' }] },
          { name: 'Mis grupos', url: '/docente/grupos', icons: [{ src: '/pwa-192.png', sizes: '192x192' }] },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // Los íconos de instalación se piden aparte (StaleWhileRevalidate); las fuentes sí se precargan para abrir sin red.
        globIgnores: ['**/pwa-*.png', '**/screenshots/**'],
        navigateFallback: '/index.html',
        // La API nunca se responde desde la caché del service worker: sus datos viven cifrados en IndexedDB.
        navigateFallbackDenylist: [/^\/api\//],
        cleanupOutdatedCaches: true,
        // sw-extras.js (carpeta public/): notificaciones push y Background Sync.
        importScripts: ['/sw-extras.js'],
        runtimeCaching: [
          {
            urlPattern: ({ sameOrigin, url }) => sameOrigin && url.pathname === '/version.json',
            handler: 'NetworkFirst',
            options: { cacheName: 'orbita-version', cacheableResponse: { statuses: [200] } },
          },
          {
            urlPattern: ({ sameOrigin, url }) => sameOrigin && /^\/pwa-.*\.png$/.test(url.pathname),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'orbita-icons', cacheableResponse: { statuses: [200] } },
          },
          {
            urlPattern: ({ sameOrigin, url, request }) =>
              sameOrigin && url.pathname.startsWith('/assets/') && request.destination === 'font',
            handler: 'CacheFirst',
            options: { cacheName: 'orbita-fonts', expiration: { maxEntries: 32, maxAgeSeconds: 2592000 } },
          },
        ],
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
})
