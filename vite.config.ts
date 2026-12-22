import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import groqChatHandler from './api/groq/chat';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  if (env.GROQ_API_KEY) process.env.GROQ_API_KEY = env.GROQ_API_KEY;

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
        }
      }
    },
    plugins: [
      react(),
      {
        name: 'groq-chat-dev-api',
        configureServer(server) {
          server.middlewares.use('/api/groq/chat', (request, response, next) => {
            void (async () => {
              const headers = new Headers();
              for (const [name, value] of Object.entries(request.headers)) {
                if (typeof value === 'string') headers.set(name, value);
                else if (Array.isArray(value)) headers.set(name, value.join(', '));
              }

              const chunks: Buffer[] = [];
              for await (const chunk of request) {
                chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
              }
              const body = request.method === 'GET' || request.method === 'HEAD'
                ? undefined
                : Buffer.concat(chunks).toString('utf8');
              const apiRequest = new Request('http://localhost/api/groq/chat', {
                method: request.method,
                headers,
                body,
              });
              const apiResponse = await groqChatHandler(apiRequest);
              response.statusCode = apiResponse.status;
              apiResponse.headers.forEach((value, name) => response.setHeader(name, value));
              response.end(await apiResponse.text());
            })().catch(next);
          });
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      }
    }
  };
});
