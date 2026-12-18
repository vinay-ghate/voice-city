import { defineConfig } from 'vite';

export default defineConfig({
  base: './',   // relative asset paths, so the app also works under a path such as /voice-city/
  server: { port: 5173, proxy: { '/ws': { target: 'ws://localhost:8080', ws: true }, '/health': 'http://localhost:8080' } },
  build: { chunkSizeWarningLimit: 700, rollupOptions: { output: { manualChunks: { three: ['three'] } } } },
});

