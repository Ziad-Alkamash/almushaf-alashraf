// المصحف الأشرف — Service Worker
// نسخة الكاش: غيّرها كل ما عدّلت ملفات التطبيق الأساسية حتى يحدّث المستخدمون نسختهم
const CACHE_VERSION = 'almus-hraf-v1';
const SHELL_CACHE = `${CACHE_VERSION}-shell`;
const DATA_CACHE = `${CACHE_VERSION}-data`;

const SHELL_FILES = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './js/app.js',
  './js/quran-api.js',
  './js/azkar-data.js',
  './js/duas-data.js',
  './js/asbab-data.js',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_FILES)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k.startsWith('almus-hraf-') && k !== SHELL_CACHE && k !== DATA_CACHE)
          .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

// استراتيجية: ملفات التطبيق (shell) -> كاش أولاً
// طلبات بيانات القرآن/التفسير (API خارجي) -> شبكة أولاً، مع نسخة احتياطية من الكاش عند انقطاع الإنترنت
self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);

  if (req.method !== 'GET') return;

  const isExternalApi =
    url.origin.includes('alquran.cloud') ||
    url.origin.includes('quran.com') ||
    url.origin.includes('everyayah.com');

  if (isExternalApi) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const clone = res.clone();
          caches.open(DATA_CACHE).then((cache) => cache.put(req, clone));
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(req).then((cached) => cached || fetch(req))
    );
  }
});
