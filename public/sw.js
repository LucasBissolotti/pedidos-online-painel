// Service worker simples: deixa as páginas abrirem sem rede.
// VERSION e PRECACHE são preenchidos no build por scripts/postbuild.mjs.
const VERSION = 'dev';
const PRECACHE = [];
const CACHE = `pedidos-demo-${VERSION}`;
// o escopo já inclui o caminho base do GitHub Pages
const base = new URL(self.registration.scope);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      // 'no-cache' confere cada arquivo com o servidor. Sem isso, logo depois de uma publicação o
      // cache novo receberia as páginas antigas que o navegador ainda guarda (10 min no GitHub Pages).
      .then((cache) =>
        cache.addAll(PRECACHE.map((path) => new Request(new URL(path, base), { cache: 'no-cache' }))),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k.startsWith('pedidos-demo-') && k !== CACHE).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) return;

  // o Next consulta páginas com HEAD antes de navegar
  if (request.method === 'HEAD') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE);
        const hit = await cache.match(url.href, { ignoreSearch: true });
        return hit ? new Response(null, { status: hit.status, headers: hit.headers }) : fetch(request);
      })(),
    );
    return;
  }
  if (request.method !== 'GET') return;

  if (request.mode === 'navigate') {
    // rede primeiro; sem rede, a página guardada (a query string não muda o HTML)
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(CACHE);
        return (await cache.match(request, { ignoreSearch: true })) ?? (await cache.match(base.href));
      }),
    );
    return;
  }

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(request, { ignoreSearch: url.pathname.endsWith('.txt') });
      if (hit) return hit;
      const response = await fetch(request);
      // arquivos com hash no nome nunca mudam: podem ficar guardados
      if (response.ok && url.pathname.includes('/_next/static/')) {
        await cache.put(request, response.clone());
      }
      return response;
    })(),
  );
});
