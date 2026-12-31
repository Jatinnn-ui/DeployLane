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
    react(), tailwindcss(),
    {
      name: 'landing-first-paint',
      transformIndexHtml(html) {
        const read = (name: string) => readFileSync(path.join(__dirname, 'src/features/landing', name), 'utf8');
        const page = read('landing.html').replace('<!-- appliance -->', () => read('ApplianceMotion.svg'));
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
    sourcemap: true,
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
