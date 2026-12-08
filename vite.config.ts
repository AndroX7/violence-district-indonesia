import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: { port: 5173 },
  build: {
    // three.js alone is ~580 kB minified (145 kB gzip); it is split into its own cached chunk.
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        // Keep three.js and React in their own long-cached chunks.
        manualChunks(id) {
          if (id.includes('node_modules/three')) return 'three';
          if (/node_modules\/(react|react-dom|react-router|scheduler)/.test(id)) return 'react';
        },
      },
    },
  },
});
