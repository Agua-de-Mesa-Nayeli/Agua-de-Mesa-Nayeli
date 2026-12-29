/* Permite abrir el sistema sin senal. No guarda datos de la base. */
const V = 'nayely-4';
const ARCH = ['./', 'index.html', 'sistema.html', 'style.css', 'presentacion.css', 'config.js', 'script.js', 'manifest.webmanifest', 'img/fondo-panel.webp', 'img/fondo-celular.webp', 'logo-192.png', 'favicon.ico'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(V).then((c) => Promise.all(ARCH.map((x) => /\.(html|js|css)$/.test(x) ? c.add(x) : c.add(x).catch(() => {})))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('nayely-') && x !== V).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const mio = new URL(e.request.url).origin === location.origin, letra = /fonts\.(googleapis|gstatic)\.com$/.test(new URL(e.request.url).hostname);
  if (e.request.method !== 'GET' || (!mio && !letra)) return;
  // con senal debil espera 4 segundos y abre la copia guardada
  const red = fetch(e.request).then((r) => { if (r.ok) { const k = r.clone(); caches.open(V).then((c) => c.put(e.request, k)); } return r; });
  const copia = () => caches.match(e.request, { ignoreSearch: true });
  const lento = new Promise((ok) => setTimeout(ok, 4000)).then(copia).then((r) => r || red);
  e.respondWith(Promise.race([red, lento]).catch(() => copia().then((r) => r || Response.error())));
});
