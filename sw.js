/* Fa aprire l'app anche senza rete. I file dell'app si prendono sempre dalla rete, se risponde:
   così ogni aggiornamento arriva subito. Video e copertine di YouTube non passano da qui. */
const CASSETTO = 'vogatore-1';
const BASE = ['app.html', 'app.webmanifest', 'icone/icona-192.png', 'icone/icona-512.png', 'icone/icona-tonda-512.png', 'anteprime/campagna.jpg', 'anteprime/spagna.jpg', 'anteprime/campagna-grande.jpg', 'anteprime/spagna-grande.jpg'];
/* Non cambiano mai a parità di indirizzo: libreria 3D e caratteri */
const FISSI = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CASSETTO).then(c => c.addAll(BASE))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(kk => Promise.all(kk.filter(k => k.startsWith('vogatore-') && k !== CASSETTO).map(k => caches.delete(k)))).then(() => self.clients.claim())));

async function conserva(req, res, mio) {
  if (!res.ok && res.type !== 'opaque') return;
  const c = await caches.open(CASSETTO); if (mio) await c.delete(req, { ignoreSearch: true }); await c.put(req, res);
}
async function primaRete(e) {
  const rete = fetch(e.request).then(r => { e.waitUntil(conserva(e.request, r.clone(), true).catch(() => {})); return r; });
  const lento = new Promise(ok => setTimeout(ok, 5000));
  const r = await Promise.race([rete.catch(() => null), lento]); if (r) return r;
  return await caches.match(e.request, { ignoreSearch: true }) || rete;
}
async function primaCassetto(e) {
  const c = await caches.match(e.request); if (c) return c;
  const r = await fetch(e.request); e.waitUntil(conserva(e.request, r.clone()).catch(() => {})); return r;
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET') return;
  if (u.origin === location.origin) e.respondWith(primaRete(e));
  else if (FISSI.includes(u.hostname)) e.respondWith(primaCassetto(e));
});
