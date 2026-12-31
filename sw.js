// Primero la copia guardada: abre al instante, también sin cobertura, y todos los archivos son de la misma versión.
// C es la huella de FILES: si cambia alguno, npm test falla y dice el valor nuevo.
const C = 'macros-4d7190d1', FILES = ['./', 'index.html', 'style.css', 'app.js', 'logic.js', 'foods.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
// ?v= y reload evitan guardar copias viejas del navegador o de GitHub. Si falla uno, no se instala nada y sigue la versión anterior.
const get = f => fetch(f + '?v=' + C, { cache: 'reload' }).then(r => { if (!r.ok) throw new Error(f); return r; });
self.addEventListener('install', e => e.waitUntil(Promise.all(FILES.map(get)).then(rs => caches.open(C).then(c => Promise.all(rs.map((r, i) => c.put(FILES[i], r)))))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('macros-') && x !== C).map(x => caches.delete(x))))));
self.addEventListener('message', e => { if (e.data === 'actualizar') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(C).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
