import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [svelte(), VitePWA({ registerType: 'prompt', includeAssets: ['icon.svg'], manifest: { name: 'BoardMark', short_name: 'BoardMark', description: 'Offline PCB annotation editor', theme_color: '#202020', background_color: '#202020', display: 'standalone', start_url: './', scope: './', icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }] }, workbox: { navigateFallback: 'index.html' } })],
  base: process.env.GITHUB_ACTIONS ? '/BoardMark/' : '/',
  build: { target: 'es2022' }
});
