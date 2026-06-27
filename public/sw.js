const CACHE_NAME = 'tianyanzai-v6';
const APP_SHELL = [
  '/',
  '/index.html',
  '/style.css',
  '/app.js',
  '/svg.js',
  '/share-cover.svg',
  '/manifest.webmanifest'
];

self.addEventListener('install', (event) => {
  // 逐个容错缓存：某个资源缺失（如字体尚未就绪）不应让整个 SW 安装失败。
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.all(APP_SHELL.map((url) => cache.add(url).catch(() => null)))
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
  );
  self.clients.claim();
});

// 网络优先：始终拿最新代码/数据；离线时回退缓存。
// 这样改了 app.js/index.html/style.css 用户刷新即可拿到新版，不会被旧缓存钉死。
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // 接口数据永远走网络，不进缓存（避免祈福墙/订单等读到陈旧数据）。
  if (url.pathname.startsWith('/api/')) return;

  event.respondWith(
    fetch(req)
      .then((resp) => {
        const copy = resp.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        return resp;
      })
      .catch(() => caches.match(req).then((cached) => cached || caches.match('/index.html')))
  );
});
