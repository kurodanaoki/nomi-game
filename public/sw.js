// 裏で動く係。つながるときは必ず新しいファイルを取り、つながらないときは前に取っておいたものを出す
const CACHE = 'nomi-game-files';

self.addEventListener('install', e => {
  // index.html に書かれている部品を調べて、最初にまとめて取っておく
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const page = await fetch('./', { cache: 'no-cache' });
    const html = await page.clone().text();
    await cache.put('./', page);
    const files = [...html.matchAll(/(?:src|href)="([^":#]+)"/g)].map(m => m[1]);
    await Promise.all([...new Set(files)].map(f => cache.add(f).catch(() => {})));
    self.skipWaiting();
  })());
});
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  // 自分のアプリのファイルだけを扱う。ほかのサイトとの通信には手を出さない
  if (e.request.method !== 'GET' || !url.href.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // 前に取ったものがあるときだけ、6秒で見切りを付ける。初めてのときは、遅くても待つ
    const limit = await cache.match(e.request, { ignoreSearch: true }) ? { signal: AbortSignal.timeout(6000) } : {};
    try {
      const fresh = await fetch(e.request, { cache: 'no-cache', ...limit });
      if (fresh.ok) cache.put(e.request, fresh.clone());
      return fresh;
    } catch (error) {
      const kept = await cache.match(e.request, { ignoreSearch: true }) || (e.request.mode === 'navigate' && await cache.match('./'));
      if (kept) return kept;
      throw error;
    }
  })());
});
