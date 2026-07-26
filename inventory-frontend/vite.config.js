import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import basicSsl from '@vitejs/plugin-basic-ssl'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
  react(),
  basicSsl(),
  VitePWA({
    registerType: 'autoUpdate',
    includeAssets: ['logo.png'],
    manifest: {
      name: 'PCPE Inventory Scanner',
      short_name: 'PCPE Scanner',
      description: 'Physical Count of Property and Equipment scanner app',
      theme_color: '#3b1f82',
      background_color: '#ffffff',
      display: 'standalone',
      start_url: '/',
      icons: [
        {
          src: '/logo.png',
          sizes: '192x192',
          type: 'image/png'
        },
        {
          src: '/logo.png',
          sizes: '512x512',
          type: 'image/png'
        }
      ]
    }
  })
],
  server: {
    host: true,
    https: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: false,
        secure: false,
      },
      '/PCPE-Inventory-Management-System/uploads': {
        target: 'http://127.0.0.1',
        changeOrigin: false,
        secure: false,
      },
    },
  },
})
