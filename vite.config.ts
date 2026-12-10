import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { chromiumPdfPlugin } from './scripts/chromium-pdf-vite-plugin.ts';

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), chromiumPdfPlugin()],
  server: {
    hmr: process.env.DISABLE_HMR !== 'true',
  },
});
