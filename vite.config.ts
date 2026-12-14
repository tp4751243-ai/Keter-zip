import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { chromiumPdfPlugin } from './scripts/chromium-pdf-vite-plugin.ts';
import { keterObfuscatePlugin } from './scripts/protect/obfuscate-plugin.ts';

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), chromiumPdfPlugin(), keterObfuscatePlugin('app')],
  // the layout worker is a separate bundle (inlined into the app chunk):
  // it gets the same production-only protection
  worker: {
    plugins: () => [keterObfuscatePlugin('worker')],
  },
  build: {
    // never emit source maps — the desktop build ships no readable source
    sourcemap: false,
  },
  server: {
    hmr: process.env.DISABLE_HMR !== 'true',
  },
});
