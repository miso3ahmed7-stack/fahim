import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// scripts/dev.mjs passes the ports and the address. Nothing else from .env reaches this file.
const api = `http://127.0.0.1:${process.env.API_PORT ?? 4000}`;

// `fs.allow` matters once the phone link is on: the Wi-Fi can fetch the app's own code and nothing else in the project.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: { assetsInlineLimit: 0 }, // the page's security rules refuse fonts written inside the CSS
  server: { host: process.env.WEB_HOST ?? '127.0.0.1', port: Number(process.env.WEB_PORT ?? 5173), strictPort: true, fs: { allow: ['src', 'index.html', '../../packages', '../../node_modules'] }, proxy: { '/api': api } },
});
