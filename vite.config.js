import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Relative asset paths so the build can be dropped into the old WAR
  // (war/ns.html + war/static) or any static host without rewriting URLs.
  base: './',
});
