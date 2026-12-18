import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const apiProxy = env.VITE_DEV_API_PROXY || 'http://localhost:41421';
  return {
    plugins: [react()],
    resolve: { tsconfigPaths: true },
    server: {
      port: 41422,
      strictPort: true,
      proxy: {
        '/api': apiProxy,
        '/health': apiProxy,
        '/ready': apiProxy,
      },
    },
    preview: { port: 41422, strictPort: true },
    build: { sourcemap: true },
    test: {
      globals: true,
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      include: ['src/**/*.test.{ts,tsx}'],
      css: false,
      coverage: {
        include: ['src/**/*.{ts,tsx}'],
        exclude: ['src/api/generated/**', 'src/test/**', 'src/**/*.test.*'],
      },
    },
  };
});
