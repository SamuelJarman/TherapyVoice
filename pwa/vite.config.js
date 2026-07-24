import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// PNG icons are rendered from public/app-icon.svg (base64-embedding them as
// data URIs breaks vite-plugin-pwa's glob handling, so they ship as files).
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'app-icon.svg', 'pwa-192.png', 'pwa-512.png'],
      manifest: {
        name: 'GottNotes',
        short_name: 'GottNotes',
        description: 'Voice-to-therapy-note assistant',
        theme_color: '#25513E',
        background_color: '#F6F2EA',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        icons: [
          {
            src: 'pwa-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'pwa-512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: 'pwa-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
    }),
  ],
})
