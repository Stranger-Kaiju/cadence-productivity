import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
const basePath = process.env.VITE_BASE_PATH || '/';
const buildStamp = new Date().toISOString();

function emitVersionJsonPlugin() {
  const payload = JSON.stringify({ version: pkg.version, buildStamp });
  return {
    name: 'cadence-emit-version-json',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: payload,
      });
    },
    configureServer(server) {
      server.middlewares.use(`${basePath}version.json`, (_req, res) => {
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        res.end(payload);
      });
    },
  };
}

export default defineConfig({
  base: basePath,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_STAMP__: JSON.stringify(buildStamp),
  },
  plugins: [
    react(),
    tailwindcss(),
    emitVersionJsonPlugin(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        id: basePath,
        name: 'Cadence — Personal & College Productivity',
        short_name: 'Cadence',
        description:
          'Offline-first habits, rewards, college attendance, assessments, to-dos, and calendar PWA.',
        categories: ['productivity', 'education'],
        theme_color: '#09090b',
        background_color: '#09090b',
        display: 'standalone',
        start_url: basePath,
        scope: basePath,
        icons: [
          {
            src: `${basePath}icons/icon-192.png`,
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: `${basePath}icons/icon-512.png`,
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: `${basePath}icons/icon-maskable-512.png`,
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
        shortcuts: [
          {
            name: 'Today Overview',
            short_name: 'Today',
            url: `${basePath}?tab=overview`,
            icons: [{ src: `${basePath}icons/icon-192.png`, sizes: '192x192' }],
          },
          {
            name: 'College & Tasks',
            short_name: 'College',
            url: `${basePath}?tab=college`,
            icons: [{ src: `${basePath}icons/icon-192.png`, sizes: '192x192' }],
          },
          {
            name: 'Calendar & Streaks',
            short_name: 'Calendar',
            url: `${basePath}?tab=calendar`,
            icons: [{ src: `${basePath}icons/icon-192.png`, sizes: '192x192' }],
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,webmanifest}'],
        cleanupOutdatedCaches: true,
        navigateFallback: `${basePath}index.html`,
        navigateFallbackDenylist: [/\/version\.json$/],
      },
      devOptions: {
        enabled: true,
      },
    }),
  ],
});
