// Service worker do StreamFlix: deixa o app instalável e abre a interface rápido.
// Vídeos e API nunca são guardados em cache (vídeos usam Range e são enormes;
// o progresso precisa ser sempre o do servidor).
const CACHE = 'streamflix-shell-v2';
const SHELL = [
  '/',
  '/style.css',
  '/app.js',
  '/manifest.webmanifest',
  '/assets/logo-mark.svg',
  '/assets/icon-192.png',
  '/assets/icon-512.png',
  '/assets/icon-maskable-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const offline = () =>
  new Response(JSON.stringify({ error: 'Sem conexão com o servidor do StreamFlix. O PC está ligado?' }), {
    status: 503,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/media/')) return; // direto da rede

  if (url.pathname.startsWith('/api/')) {
    event.respondWith(fetch(req).catch(offline));
    return;
  }

  if (req.mode === 'navigate') {
    // rede primeiro; sem servidor, abre a interface guardada (que avisa que está offline)
    event.respondWith(fetch(req).catch(() => caches.match('/')));
    return;
  }

  // arquivos da interface: responde do cache e atualiza em segundo plano
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(req);
      const network = fetch(req)
        .then((res) => {
          if (res.ok && res.type === 'basic') cache.put(req, res.clone());
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
