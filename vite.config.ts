import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const isPages = mode === 'pages' || process.env.VITE_STATIC_DEMO === 'true';
  return {
    base: isPages ? '/katamichi-trip-planner/' : '/',
    define: isPages ? { 'import.meta.env.VITE_STATIC_DEMO': JSON.stringify('true') } : undefined,
    plugins: [react()],
    build: { outDir: isPages ? 'dist/pages' : 'dist/web' },
  };
});
