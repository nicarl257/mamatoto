import { defineConfig, transformWithEsbuild } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [
    // Treat .js files containing JSX the same as .jsx (CRA migration compatibility)
    {
      name: 'treat-js-as-jsx',
      enforce: 'pre',
      async transform(code, id) {
        if (id.endsWith('.js') && !id.includes('node_modules')) {
          return transformWithEsbuild(code, id, { loader: 'jsx', jsx: 'automatic' });
        }
      },
    },
    react(),
  ],
  optimizeDeps: {
    esbuildOptions: {
      loader: { '.js': 'jsx' },
    },
  },
  server: {
    port: 3000,
    proxy: {
      '/api': {
        target: 'https://mamatoto-production.up.railway.app',
        changeOrigin: true,
      },
      '/socket.io': {
        target: 'https://mamatoto-production.up.railway.app',
        ws: true,
        changeOrigin: true,
      },
    },
  },
});
