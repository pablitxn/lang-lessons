import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const brokerPort = Number(process.env.VOICE_BROKER_PORT ?? 8787);
const proxy = { '/api': { target: `http://127.0.0.1:${brokerPort}`, changeOrigin: false } };
const sharedPractice = [
  'app/LessonSession.tsx', 'app/browser-progress.tsx', 'assessment/',
  'features/progress/', 'features/writing/', 'features/verbs/VerbFormSummary.tsx',
  'ui/mobile/', 'ui/dictionary/DictionaryEntryCard.tsx',
];
export default defineConfig({
  build: {
    rolldownOptions: {
      output: {
        // Keep the catalog independent. Group the modules used together on every
        // lesson visit while leaving curricula and photo ledgers language-specific.
        codeSplitting: {
          groups: [
            { name: 'catalog', tags: ['$initial'] },
            // Reading an article or a saved field count must not load the lesson runtime.
            { name: 'language-helpers', test: /\/src\/content\/(authored-tense|french-present)\.ts$/ },
            { name: 'written-storage', test: /\/src\/features\/progress\/(written-snapshot(-store)?|pending-progress-store)\.ts$/ },
            { name: 'practice', test: id => sharedPractice.some(path => id.includes(`/src/${path}`)) },
            { name: 'dictionary-credits', test: '/src/ui/dictionary/dictionary-credits.ts' },
            { name: 'sentences', test: '/src/features/sentences/index.ts' },
            { name: 'verbs', test: '/src/features/verbs/index.ts' },
            { name: 'dictionary-en', test: '/src/features/verbs/dictionary/english.ts' },
            { name: 'dictionary-fr', test: '/src/features/verbs/dictionary/french.ts' },
          ],
        },
      },
    },
  },
  plugins: [react(), {
    name: 'canonical-local-navigation',
    configureServer(server) {
      // Keep local authentication on one origin before the browser loads the app.
      server.middlewares.use((request, response, next) => {
        const isDocument = request.headers['sec-fetch-dest'] === 'document'
          && request.headers['sec-fetch-mode'] === 'navigate';
        if (request.headers.host !== 'localhost:5174'
          || !['GET', 'HEAD'].includes(request.method ?? '')
          || !isDocument
          || !request.url?.startsWith('/')
          || request.url.startsWith('/api')) return next();

        response.statusCode = 307;
        response.setHeader('Cache-Control', 'no-store');
        response.setHeader('Location', `http://127.0.0.1:5174${request.url}`);
        response.end();
      });
    },
  }],
  server: {
    host: '127.0.0.1', port: 5174, strictPort: true, proxy,
    // Vite replaces the default deny list when a project supplies its own.
    fs: { deny: ['.env', '.env.*', '*.{crt,pem,key,p12,pfx,cer,der}', '.npmrc', '.yarnrc.yml', '**/.git/**', '**/accounts.local/**'] },
  },
  preview: { host: '127.0.0.1', port: 4174, strictPort: true, proxy },
});
