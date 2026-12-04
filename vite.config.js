import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  publicDir: false,
  build: {
    outDir: 'public/pos-app',
    emptyOutDir: true,
    cssCodeSplit: false,
    lib: {
      entry: 'src/pos/main.jsx',
      formats: ['es'],
      fileName: () => 'pos-app.js',
    },
    rollupOptions: {
      output: {
        assetFileNames: assetInfo =>
          assetInfo.name && assetInfo.name.endsWith('.css')
            ? 'pos-app.css'
            : 'assets/[name]-[hash][extname]',
      },
    },
  },
  define: {
    'process.env.NODE_ENV': JSON.stringify('production'),
  },
});
