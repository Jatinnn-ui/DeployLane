import { renderToStaticMarkup } from 'react-dom/server';
import { ProjectArt } from './src/features/dashboard/ProjectArt';
import { publishPages, renderPages, publicSlugs } from './public-pages';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  // Keep the running dev server's optimized dependencies separate from Vitest.
  cacheDir: process.env.VITEST ? 'node_modules/.vite' : 'node_modules/.vite-app',
  plugins: [
    {
      name: 'demo-project-art',
      resolveId(id) { if (id === 'virtual:demo-art') return '\0demo-art'; },
      load(id) {
        if (id !== '\0demo-art') return;
        const cards = [0, 1, 2].map(index =>
          renderToStaticMarkup(ProjectArt({ index, mark: true })) +
          renderToStaticMarkup(ProjectArt({ index })));
        return 'export default ' + JSON.stringify(cards);
      },
    },
    react(), tailwindcss(),
    {
      name: 'landing-first-paint',
      configureServer(server) {
        server.middlewares.use(async (req, res, next) => {
          const route = req.url?.split('?')[0];
          if (!route || !publicSlugs.includes(route.slice(1))) return next();
          try {
            const input = readFileSync(path.join(__dirname, 'index.html'), 'utf8');
            const html = await server.transformIndexHtml(route, input);
            renderPages(html, (file, content) => {
              if (file === route.slice(1) + '.html') {
                res.setHeader('Content-Type', 'text/html; charset=utf-8');
                res.end(content);
              }
            });
          } catch (err) { next(err); }
        });
      },
      writeBundle({ dir }) {
        if (dir) publishPages(dir);
      },
      transformIndexHtml(html) {
        const read = (name: string) => readFileSync(path.join(__dirname, 'src/features/landing', name), 'utf8');
        // Embed one shared wordmark so the header can paint without an image request.
        const light = readFileSync(path.join(__dirname, 'public/landing/lane/logo-light.svg'), 'utf8');
        const pattern = light.match(/<pattern .*?<\/pattern>/)?.[0];
        if (!pattern) throw Error('Missing light brand texture');
        const brand = readFileSync(path.join(__dirname, 'public/landing/lane/logo-dark.svg'), 'utf8')
          .replace('<svg ', '<symbol id="lane-brand" ').replace('</svg>', '</symbol>')
          .replace('</defs>', pattern + '</defs>')
          .replace('url(#brush-dark)', 'var(--brand-mark, url(#brush-dark))')
          .replace('#FFFFFF', 'var(--brand-name, #FFFFFF)');
        const page = read('landing.html')
          .replace('<!-- brand symbol -->', () => brand)
          .replace('<!-- appliance -->', () => read('ApplianceMotion.svg'));
        return html.replace('<div id="root"></div>', () =>
          '<div id="root"><template id="landing-page"><div class="lane-site" id="top">' +
          page + '</div></template></div><script>' + read('first-paint.js') + '</script>');
      },
    },
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    // Exclude the output directory itself as well as the generated files.
    // Use path segments so Windows project names with parentheses are literal.
    watch: { ignored: [/(?:^|[\\/])dist(?:[\\/]|$)/, /\.tsbuildinfo$/] },
    // Served publicly through the Cloudflare tunnel; allow the production host
    // (and keep `true` so any tunnel hostname is accepted).
    allowedHosts: ['deploylane.online', 'api.deploylane.online', '.deploylane.online'],
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
  test: {
    environment: 'jsdom',
    globals: true,
    // Absolute so it resolves regardless of how the project directory is reached.
    setupFiles: [path.resolve(__dirname, './src/test/setup.ts')],
    css: false,
    // Parallel workers fail to hand-shake on constrained machines ("Timeout waiting for
    // worker to respond"), which reads as a suite failure when nothing is actually broken.
    // Two small suites gain nothing from parallelism, so run them sequentially.
    fileParallelism: false,
  },
});
