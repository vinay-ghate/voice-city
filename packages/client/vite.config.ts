import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

export default defineConfig({
  base: './',
  // shown in Help, About
  define: { __APP_VERSION__: JSON.stringify(pkg.version), __BUILD_DATE__: JSON.stringify(new Date().toISOString().slice(0, 10)) },   // relative asset paths, so the app also works under a path such as /voice-city/
  server: { port: 5173, proxy: { '/ws': { target: 'ws://localhost:8080', ws: true }, '/health': 'http://localhost:8080' } },
  build: { chunkSizeWarningLimit: 700, rollupOptions: { output: { manualChunks: { three: ['three'] } } } },
});


