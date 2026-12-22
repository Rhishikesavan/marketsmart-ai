import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  return {
    server: {
      port: 3000,
      host: '0.0.0.0',
      proxy: {
        '/api/data-gov': {
          target: 'https://api.data.gov.in',
          changeOrigin: true,
          rewrite: (path) => {
            const targetUrl = new URL(path.replace(/^\/api\/data-gov/, '/resource'), 'https://api.data.gov.in');
            if (env.DATAGOV_API_KEY) {
              targetUrl.searchParams.set('api-key', env.DATAGOV_API_KEY);
            }
            return `${targetUrl.pathname}${targetUrl.search}`;
          }
        },
        '/api/groq': {
          target: 'https://api.groq.com',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/groq/, '/openai/v1'),
          headers: {
            Authorization: `Bearer ${env.GROQ_API_KEY || ''}`
          }
        }
      }
    },
    plugins: [react()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      }
    }
  };
});
