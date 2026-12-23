import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
export default defineConfig({
  plugins: [react(), tailwind(), VitePWA({ registerType: 'autoUpdate', includeAssets: ['icon-192.png'], manifest: {
    name: 'VANO Trading Academy', short_name: 'VANO', lang: 'es', display: 'standalone', background_color: '#0b0e14', theme_color: '#0b0e14',
    icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }] } })],
})
