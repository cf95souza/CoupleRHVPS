import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import fs from 'fs';

function pwaAndVersionPlugin() {
  return {
    name: 'couplerh-pwa-and-version',
    buildStart() {
      const version = { version: Date.now().toString() };
      if (!fs.existsSync('public')) {
        fs.mkdirSync('public', { recursive: true });
      }
      fs.writeFileSync('public/version.json', JSON.stringify(version, null, 2));

      if (fs.existsSync('public/manifest.json')) {
        fs.copyFileSync('public/manifest.json', 'public/manifest.webmanifest');
      }

      const swContent = `/* coupleRH Enterprise Service Worker (PONTO-03 Offline Resiliente + Network-First HTML) */
const CACHE_NAME = 'couplerh-pwa-${version.version}';
const APP_SHELL = ['/manifest.webmanifest', '/manifest.json', '/pwa-192x192.png', '/pwa-512x512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET') return;

  if (
    url.pathname.startsWith('/api/') ||
    url.pathname === '/health' ||
    url.pathname === '/sw.js' ||
    url.pathname === '/version.json'
  ) {
    return;
  }

  const isNavigation =
    event.request.mode === 'navigate' ||
    event.request.destination === 'document' ||
    url.pathname === '/' ||
    url.pathname === '/index.html';

  if (isNavigation) {
    event.respondWith(
      fetch(event.request, { cache: 'no-store' })
        .then((resp) => {
          if (resp && resp.status === 200 && url.origin === self.location.origin) {
            const copy = resp.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', copy)).catch(() => {});
          }
          return resp;
        })
        .catch(async () => (await caches.match('/index.html')) || Response.error())
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request)
        .then((resp) => {
          const ct = resp.headers.get('content-type') || '';
          const isAssetRoute = url.pathname.startsWith('/assets/');
          const validAssetResp = !isAssetRoute || !ct.includes('text/html');
          if (resp && resp.status === 200 && url.origin === self.location.origin && validAssetResp) {
            const copy = resp.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy)).catch(() => {});
          }
          return resp;
        })
        .catch(() => Response.error());
    })
  );
});
`;
      fs.writeFileSync('public/sw.js', swContent);
    },
  };
}

export default defineConfig({
  plugins: [
    tailwindcss(),
    react(),
    pwaAndVersionPlugin(),
  ],
  server: {
    port: 3000,
    host: '0.0.0.0',
    proxy: {
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
      '/health': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
    },
  },
});
