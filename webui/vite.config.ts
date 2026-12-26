import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    minify: 'esbuild',
    assetsInlineLimit: 8192,
  },
  server: {
    proxy: {
      '/clash-api': {
        target: process.env.ROUTER_API || 'http://192.168.1.1:9090',
        changeOrigin: true,
        ws: true,
        rewrite: (path) => path.replace(/^\/clash-api/, ''),
      },
    },
  },
});
