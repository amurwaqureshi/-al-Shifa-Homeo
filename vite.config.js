import { defineConfig } from 'vite';

// Clean Vite 8 (Rolldown / Oxc) native JSX configuration — zero deprecated esbuild/rollupOptions warnings
export default defineConfig({
  server: {
    port: 5173,
    open: true
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    chunkSizeWarningLimit: 650
  }
});
