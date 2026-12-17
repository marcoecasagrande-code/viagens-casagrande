// Rede primeiro (sempre a versão mais nova); sem internet, usa a cópia guardada.
const CACHE = "viagens-v10";
self.addEventListener("install", e => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || (u.origin !== location.origin && !/gstatic\.com|googleapis\.com\/css|fonts\.gstatic|cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net/.test(u.host))) return;
  if (/firestore|identitytoolkit|securetoken/.test(u.host) || /\/inbox\//.test(u.pathname)) return;
  const mesmo = u.origin === location.origin;
  const req = mesmo ? new Request(u.href, { cache: "no-cache", credentials: "same-origin" }) : e.request;
  e.respondWith(fetch(req).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; })
    .catch(() => caches.match(e.request).then(r => r || caches.match("./"))));
});
