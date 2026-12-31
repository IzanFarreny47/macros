import * as L from './logic.js';
import { BASIC } from './foods.js';

const KEY = 'macros.v1', MEALS = ['Desayuno', 'Comida', 'Merienda', 'Cena'], WD = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const K = n => Math.round(n).toLocaleString('es-ES', { useGrouping: 'always' });
const F = (n, d = 1) => Number(n).toLocaleString('es-ES', { maximumFractionDigits: d });
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const today = () => L.iso(new Date());
const plain = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const isFirst = () => broken || !localStorage.getItem(KEY);
let st, tab = 'hoy', date = today(), lastToday = today(), wdate = today(), meal = 0, results = [], pick = null, broken = false, setup = false, mdate = today(), mview = 'dia';
try { const raw = localStorage.getItem(KEY); st = raw ? L.clean(JSON.parse(raw)) : L.defaultState(); setup = !raw; }
catch { st = L.defaultState(); broken = setup = true; }

function save() {
  T.querySelector('button')?.remove(); // tras otro cambio ya no se puede deshacer el anterior
  // Si los datos guardados no se pudieron leer, se aparta una copia antes de escribir encima.
  try {
    if (broken) { const raw = localStorage.getItem(KEY); if (raw) localStorage.setItem(KEY + '.roto', raw); broken = false; }
    localStorage.setItem(KEY, JSON.stringify(st)); return true;
  } catch { toast('No se ha podido guardar. Haz una copia de seguridad.', { err: true }); return false; }
}
// El aviso va dentro del diálogo abierto: un diálogo modal tapa todo lo que queda fuera.
const T = $('toast'); let tt, lock = 0;
const place = () => { const d = [...document.querySelectorAll('dialog[open]')].pop(), to = d || document.body; if (T.parentNode !== to) to.append(T); T.classList.toggle('top', !!d); };
const hush = () => { clearTimeout(tt); T.classList.remove('on'); };
function toast(m, { undo, err, ms } = {}) {
  if (err) lock = Date.now() + 500; else if (Date.now() < lock) return; // un «Añadido» no pisa un error de guardado
  hush(); place(); T.textContent = '';
  tt = setTimeout(() => {
    place(); T.textContent = m; T.classList.add('on'); tt = setTimeout(hush, ms || (undo || err ? 10000 : Math.min(9000, Math.max(4000, m.length * 80))));
    if (undo) { const b = document.createElement('button'); b.textContent = 'Deshacer'; b.onclick = () => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); st = undo; if (save()) toast('Deshecho'); render(); }; T.append(b); }
  }, 100);
}
// Hace un cambio y deja 10 segundos para deshacerlo.
function undoable(m, change) { const undo = isFirst() ? null : structuredClone(st); change(); const done = save(); if (done) toast(m, { undo }); else if (undo) st = undo; render(); return done; }
const open = id => { const d = $(id); if (!d.open) d.showModal(); d.setAttribute('aria-label', d.querySelector('h2')?.textContent || 'Confirmar'); place(); };
document.querySelectorAll('dialog').forEach(d => d.addEventListener('close', place));
// Error junto al campo que hay que corregir.
const unfail = () => { $('err')?.remove(); document.querySelectorAll('[aria-invalid]').forEach(e => { e.removeAttribute('aria-invalid'); e.removeAttribute('aria-describedby'); }); };
function fail(id, m) {
  unfail(); const e = $(id), s = document.createElement('p'); s.id = 'err'; s.className = 'err'; s.setAttribute('role', 'alert'); s.textContent = m;
  (e.closest('.two') || e.closest('label')).after(s); e.setAttribute('aria-invalid', 'true'); e.setAttribute('aria-describedby', 'err'); e.addEventListener('input', unfail, { once: true });
  e.focus(); s.scrollIntoView({ block: 'nearest' });
}
const head = (t, id) => `<div class="dh"><h2>${t}</h2><button data-close="${id}">Cerrar</button></div>`;
function ask(text, yes, label = 'Borrar', no = 'Cancelar') {
  $('ask').onclick = null;
  $('ask').innerHTML = `<div class="dc" style="padding-top:20px"><p>${esc(text)}</p><div class="row"><button class="g" data-close="ask">${no}</button><button class="g main" id="yes">${label}</button></div></div>`;
  $('yes').onclick = () => { $('ask').close(); yes(); }; open('ask');
}

// ---------- Hoy ----------
const dayName = d => { const n = L.diffDays(today(), d); return n === 0 ? 'Hoy' : n === -1 ? 'Ayer' : n === 1 ? 'Mañana' : L.fmtDate(d, { weekday: 'short', day: 'numeric', month: 'short' }); };
function viewHoy() {
  const p = L.phaseAt(st.plan, date), items = st.days[date] || [], t = L.total(items), left = p.k - t.k;
  const m = (n, v, g) => `<div><b>${F(v, 0)} / ${g}</b><div class="bar"><i style="width:${Math.min(100, v / (g || 1) * 100)}%"></i></div>${n} (g)</div>`;
  const gym = !st.gym.length ? '' : st.gym.includes(L.weekday(date)) ? 'Día de gym' : 'Día sin gym', over = Math.round(left) < 0;
  const due = st.menu ? pending(date) : [], canLog = date <= today();
  return `<h1 class="vh">Hoy</h1><header class="c${p.i % 4}"><div class="pad"><div class="row"><button data-act="prev" aria-label="Día anterior">‹</button><button class="day" data-act="today">${dayName(date)}</button><button data-act="next" aria-label="Día siguiente">›</button></div>
  <div class="num big">${over ? '+' : ''}${K(Math.abs(left))}</div><div class="cap">${over ? 'kcal por encima de tu objetivo' : 'kcal te quedan'}, llevas ${K(t.k)} de ${K(p.k)}</div>
  <div class="bar" style="margin-top:10px"><i style="width:${Math.min(100, t.k / p.k * 100)}%"></i></div>
  <div class="mac">${m('Proteína', t.p, p.p)}${m('Hidratos', t.c, p.c)}${m('Grasa', t.f, p.f)}</div>
  <p style="margin-top:14px;font-size:.9375rem">${p.state === 'before' ? `Puedes ir probando: el plan empieza el ${L.fmtDate(p.a, { day: 'numeric', month: 'long' })}.` : esc(p.n) + (gym ? ', ' + gym.toLowerCase() : '')}</p></div></header>
  <div class="pad">${backupDue() ? '<button class="warn wide" data-act="export">Llevas más de dos semanas sin copia de seguridad. Toca para guardarla.</button>' : ''}${sendNote()}${firstSteps()}
  ${canLog && st.menu && untouched(date).length > 1 ? `<button class="main wide" data-act="menuadd" data-date="${date}">Apuntar ${items.length ? 'el resto del menú' : 'todo el menú del día'}</button>` : ''}${MEALS.map((n, i) => {
    const e = items.filter(x => x.m === i), todo = due.filter(x => x.m === i), y = (st.days[L.addDays(date, -1)] || []).some(x => x.m === i);
    return `<section class="meal"${i ? '' : ' style="border:0;padding-top:0"'}><div class="row"><h2>${n}</h2>${e.length ? `<span class="soft">${K(L.total(e).k)} kcal</span>` : ''}<button data-act="add" data-m="${i}" aria-label="Apuntar en ${n}">+</button></div>
    ${e.map(x => `<button class="item" data-act="edit" data-id="${esc(x.id)}"><span>${esc(x.n)}<small>${x.g ? F(x.g) + ' g, ' : ''}P ${F(x.p, 0)}, H ${F(x.c, 0)}, G ${F(x.f, 0)}</small></span><b>${K(x.k)}</b></button>`).join('')}
    ${todo.length ? `<p>Toca: ${esc(todo.map(x => x.n).join(' y '))}</p>${canLog ? `<button class="link" data-act="menuadd" data-date="${date}" data-m="${i}">Apuntar el menú</button>` : ''}` : ''}
    ${e.length ? `<button class="link" data-act="savemeal" data-m="${i}">Guardar como comida</button>` : `${y ? `<button class="link" data-act="copy" data-m="${i}">Repetir lo de ${date === today() ? 'ayer' : 'el día anterior'}</button>` : ''}`}</section>`;
  }).join('')}</div>`;
}
// Aviso para volver a mandar las calorías a quien cocina.
function sendNote(first = false) {
  const s = L.needsSend(st); if (!s || s === 'nunca' && !first) return '';
  return `<section class="steps"><p>${s === 'cambio' ? '<b>Tu plan ha cambiado.</b> Manda otra vez tus calorías a quien cocina.' : '¿Cocina otra persona? Mándale tus calorías.'}</p><div class="row"><button class="g main" data-act="shareme">Mandar mis calorías</button><button class="link" data-act="nosend">No avisar</button></div></section>`;
}
// Lista de los primeros días: se va sola al completarla, o al ocultarla.
let inst = null;
const steps = () => [['Instalar la app en el móvil', matchMedia('(display-mode: standalone)').matches, inst ? 'install' : '', 'Instalar', 'En Chrome: ⋮ > Añadir a pantalla de inicio'],
  ['Cargar el menú semanal, si tenéis', !!st.menu, 'paste', 'Cargar'], ['Apuntar tu primera comida', !!Object.keys(st.days).length, 'add', 'Apuntar']];
function firstSteps() {
  const s = steps(); if (st.tips || Object.keys(st.days).length > 2 || s.every(x => x[1])) return '';
  return `<section class="steps"><div class="row"><h2 class="g">Primeros pasos</h2><button class="link" data-act="hidetips">Ocultar</button></div>${s.map(([n, done, act, label, help]) => `<div class="row"><span class="g"><span class="${done ? 'done' : ''}">${n}</span>${done ? '<span class="vh">, hecho</span>' : !act ? `<br><span class="soft">${help}</span>` : ''}</span>${done || !act ? '' : `<button class="main" data-act="${act}">${label}</button>`}</div>`).join('')}</section>`;
}
const backupDue = () => { const d = Object.keys(st.days).concat(Object.keys(st.weights)).sort()[0]; return d && L.diffDays(st.backup || d, today()) > 14; };
const addEntries = a => {
  const old = st.days[date]; st.days[date] = [...(old || []), ...a.map(e => ({ ...e, id: uid() }))]; if (save()) return true;
  old ? st.days[date] = old : delete st.days[date]; return false; // si no se guarda, reintentar no debe duplicarlo
};

// ---------- Añadir ----------
const known = () => { const own = Object.values(st.foods).sort((a, b) => (b.u || '').localeCompare(a.u || '')); const ids = new Set(own.map(f => f.id)); return [...own, ...BASIC.filter(f => !ids.has(f.id))]; };
const foodRow = (f, src) => `<button class="item" data-act="pick" data-src="${src}" data-id="${esc(f.id)}"><span>${esc(f.n)}<small>${f.b ? esc(f.b) + ', ' : ''}${f.missing ? 'ficha incompleta' : `P ${F(f.p)}, H ${F(f.c)}, G ${F(f.f)} por 100 g`}</small></span><b>${f.missing ? '' : K(f.k)}</b></button>`;
function openAdd(m) {
  const h = new Date().getHours(); meal = m ?? (h < 12 ? 0 : h < 17 ? 1 : h < 20 ? 2 : 3); results = [];
  $('add').innerHTML = `${head('Apuntar comida' + (date === today() ? '' : ', ' + dayName(date).toLowerCase()), 'add')}<div class="dc"><label>Para<select id="meal">${MEALS.map((n, i) => `<option value="${i}"${i === meal ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
  <div class="row"><button class="g main" data-act="scan">Escanear código</button><button class="g" data-act="new">Crear a mano</button></div>
  <form id="sf" class="row"><input id="q" type="search" enterkeyhint="search" autocomplete="off" placeholder="Buscar alimento" aria-label="Buscar alimento"><button>Buscar</button></form><p id="note" class="soft" role="status"></p><div id="list"></div></div>`;
  $('meal').onchange = e => { meal = +e.target.value; };
  $('q').oninput = () => { results = []; list(); };
  $('sf').onsubmit = e => { e.preventDefault(); $('q').blur(); search($('q').value.trim()); };
  list(); open('add');
}
function list(note = '') {
  const q = plain($('q').value.trim()), words = q.split(/\s+/), hit = f => words.every(w => plain(f.n + ' ' + (f.b || '')).includes(w));
  const local = q ? known().filter(hit).slice(0, 15) : known().slice(0, 25), meals = st.meals.filter(m => !q || plain(m.n).includes(q));
  $('list').innerHTML = (meals.length ? `<h2>Mis comidas</h2>${meals.map(m => `<div class="row"><button class="item g" data-act="usemeal" data-id="${esc(m.id)}"><span>${esc(m.n)}<small>${m.items.length} alimentos</small></span><b>${K(L.total(m.items).k)}</b></button><button data-act="delmeal" data-id="${esc(m.id)}" aria-label="Borrar ${esc(m.n)}">×</button></div>`).join('')}` : '')
    + (local.length ? `<h2 style="margin-top:14px">${q ? 'Míos y básicos' : 'Recientes y básicos'}</h2>${local.map(f => foodRow(f, 'known')).join('')}` : '')
    + (results.length ? `<h2 style="margin-top:14px">Open Food Facts</h2>${results.map(f => foodRow(f, 'off')).join('')}` : '');
  $('note').textContent = note || (results.length ? 'Datos de Open Food Facts (ODbL), hechos por usuarios: compáralos con la etiqueta.' : q ? 'Pulsa Buscar para mirar también en productos de supermercado. Lo que escribas se enviará a Open Food Facts.' : '');
}
async function getJSON(url) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 12000);
  try { const r = await fetch(url, { signal: c.signal }); if (r.status === 404) return null; if (!r.ok) throw new Error(r.status); return await r.json(); } finally { clearTimeout(t); }
}
const FIELDS = 'code,product_name,product_name_es,brands,serving_quantity,nutriments';
async function search(q) {
  if (q.length < 2) return; list('Buscando…');
  try {
    const j = await getJSON(`https://search.openfoodfacts.org/search?q=${encodeURIComponent(q)}&page_size=25&langs=es&fields=${FIELDS}`);
    if (!$('add').open || $('q').value.trim() !== q) return;
    results = (j?.hits || []).filter(p => p.code).map(L.fromOFF).sort((a, b) => a.missing - b.missing);
    list(results.length ? '' : 'No hay resultados. Prueba con menos palabras o créalo a mano.');
  } catch { if ($('add').open && $('q').value.trim() === q) list(navigator.onLine ? 'La búsqueda no responde. Prueba en un minuto o créalo a mano.' : 'Sin conexión: solo puedes usar tus alimentos y los básicos.'); }
}
let asked = 0;
async function lookup(code) {
  const own = st.foods[code]; if (own) return openQty(own);
  toast('Buscando producto…', { ms: 13000 });
  const me = ++asked, closed = () => { if (me === asked) hush(); return me !== asked || !$('add').open || $('qty').open || $('form').open; }; // si ya estás en otra cosa, no se abre nada
  try {
    const j = await getJSON(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${FIELDS}`);
    if (closed()) return; if (!j?.product || j.status === 0) return openForm({ id: code }, 'Este producto no está en la base de datos. Copia los datos de la etiqueta.');
    const f = { ...L.fromOFF(j.product), id: code };
    f.missing ? openForm(f, 'A este producto le faltan datos. Complétalos con la etiqueta.') : openQty(f);
  } catch { if (!closed()) openForm({ id: code }, (navigator.onLine ? 'Open Food Facts no responde.' : 'No hay conexión.') + ' Puedes copiar los datos de la etiqueta.'); }
}

// ---------- Cantidad ----------
function openQty(f, entry = null) {
  pick = { f, entry }; const g0 = entry?.g || L.lastGrams(st.days, f.id) || f.s || 100, unit = f.s ? `1 ${f.sn || 'ración'} (${F(f.s)} g)` : '';
  $('qty').innerHTML = `${head(esc(f.n), 'qty')}<form class="dc" id="qf">${L.suspicious(f) ? '<p class="warn">Las kcal no cuadran con los macros. Compáralo con la etiqueta.</p>' : ''}
  <label>Gramos (o ml)<input id="g" inputmode="decimal" autocomplete="off" value="${F(g0)}" style="font-size:1.375rem"></label>
  <div class="chips">${unit ? `<button type="button" data-g="${f.s}">${esc(unit)}</button><button type="button" data-g="${f.s * 2}">2</button><button type="button" data-g="${f.s * 3}">3</button>` : ''}<button type="button" data-g="100">100 g</button><button type="button" data-g="150">150 g</button><button type="button" data-g="200">200 g</button></div>
  <div class="sum" id="sum"></div>
  <div class="row">${entry ? '<button type="button" class="link" id="del">Borrar</button>' : '<button type="button" id="fix">Corregir datos</button>'}<button class="g main">${entry ? 'Guardar' : 'Apuntar en ' + MEALS[meal].toLowerCase()}</button></div></form>`;
  const g = () => L.parseES($('g').value), show = () => { const x = L.portion(f, g() || 0); $('sum').innerHTML = [['kcal', K(x.k)], ['Proteína', F(x.p)], ['Hidratos', F(x.c)], ['Grasa', F(x.f)]].map(([a, b]) => `<div><b>${b}</b>${a}</div>`).join(''); };
  $('g').oninput = show; $('g').onfocus = e => e.target.select(); show();
  $('qf').onclick = e => { const b = e.target.closest('[data-g]'); if (b) { unfail(); $('g').value = F(b.dataset.g).replace('.', ''); show(); } };
  if ($('fix')) $('fix').onclick = () => { $('qty').close(); openForm(f); };
  if ($('del')) $('del').onclick = () => { $('qty').close(); removeEntry(entry.id); };
  $('qf').onsubmit = e => {
    e.preventDefault(); const n = g(); if (!(n > 0 && n <= 5000)) return fail('g', 'Escribe los gramos, entre 1 y 5.000.');
    const x = L.portion(f, n);
    if (entry) { Object.assign(entry, x, { g: n }); save(); }
    else { const { missing, sn, ...keep } = f; if (!addEntries([{ n: f.n, g: n, m: meal, ...x, per: keep }])) return; st.foods[f.id] = { ...keep, u: today() }; if (save()) toast('Apuntado'); $('add').close(); $('scan').close(); }
    $('qty').close(); render();
  };
  open('qty'); if (entry) $('g').focus();
}
const removeEntry = id => undoable('Borrado', () => { st.days[date] = st.days[date].filter(e => e.id !== id); if (!st.days[date].length) delete st.days[date]; });

// ---------- Crear a mano ----------
function openForm(f = {}, why = '') {
  const v = k => f[k] || f[k] === 0 && !f.missing ? F(f[k]).replace('.', '') : '', code = /^\d{6,14}$/.test(f.id || '');
  $('form').innerHTML = `${head(f.n ? 'Corregir alimento' : 'Crear alimento', 'form')}<form class="dc" id="ff">${why ? `<p class="warn">${why}</p>` : ''}${code ? `<p class="soft">Código ${esc(f.id)}. Se guardará para la próxima vez.</p>` : ''}
  <label>Nombre<input id="fn" maxlength="90" required value="${esc(f.n || '')}"></label>
  ${f.id ? '' : '<label>Los valores son<select id="fb"><option value="100">Por 100 g</option><option value="1">Del plato entero (comer fuera)</option></select></label>'}
  <div class="two">${[['k', 'Kcal'], ['p', 'Proteína (g)'], ['c', 'Hidratos (g)'], ['f', 'Grasa (g)']].map(([k, n]) => `<label>${n}<input id="f${k}_" inputmode="decimal" required value="${v(k)}"></label>`).join('')}</div>
  <button class="main">Continuar</button></form>`;
  $('ff').onsubmit = e => {
    e.preventDefault(); const x = Object.fromEntries(['k', 'p', 'c', 'f'].map(k => [k, L.parseES($(`f${k}_`).value)])), whole = $('fb')?.value === '1', n = $('fn').value.trim();
    if (!n) return fail('fn', 'Ponle un nombre.');
    const bad = Object.keys(x).find(k => !(x[k] >= 0)); if (bad) return fail(`f${bad}_`, 'Escribe solo un número, por ejemplo 12,5.');
    if (x.k > (whole ? 6000 : 902)) return fail('fk_', whole ? 'Un plato no puede pasar de 6.000 kcal.' : '100 g no pueden pasar de 900 kcal. Mira si es el valor en kJ o el del envase entero.');
    if (!whole && x.p + x.c + x.f > 101) return fail('fp_', `Entre los tres suman ${F(x.p + x.c + x.f)} g, y no pueden pasar de 100 g.`);
    $('form').close();
    if (whole) { if (addEntries([{ n, g: 0, m: meal, ...x, k: Math.round(x.k), per: null }])) toast('Apuntado'); $('add').close(); return render(); }
    openQty({ id: f.id || 'm' + uid(), n, b: f.b || '', s: f.s || 0, sn: f.sn, ...x });
  };
  open('form');
}

// ---------- Escáner ----------
let stream = null, scanning = 0;
const stopCam = () => { scanning++; stream?.getTracks().forEach(t => t.stop()); stream = null; };
async function openScan() {
  $('scan').innerHTML = `${head('Escanear código', 'scan')}<div class="dc"><video id="cam" playsinline muted></video><p id="sm" class="soft">Abriendo cámara…</p><button id="torch" hidden>Linterna</button><form id="cf" class="row"><input id="code" inputmode="numeric" autocomplete="off" placeholder="O escribe el número" aria-label="Número del código"><button>Buscar</button></form></div>`;
  $('cf').onsubmit = e => { e.preventDefault(); const c = $('code').value.replace(/\D/g, ''); if (c.length < 8 || c.length > 14) return toast('El código tiene entre 8 y 14 números'); $('scan').close(); lookup(c); };
  open('scan'); const me = ++scanning, say = t => { if ($('sm')) $('sm').textContent = t; };
  if (!('BarcodeDetector' in window)) return say('Este navegador no lee códigos. Usa Chrome en Android o escribe el número.');
  try {
    const all = await BarcodeDetector.getSupportedFormats(), formats = ['ean_13', 'ean_8', 'upc_a', 'upc_e'].filter(f => all.includes(f));
    if (!formats.length) return say('Este móvil no lee códigos de barras. Escribe el número.');
    const det = new BarcodeDetector({ formats });
    const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } } });
    if (me !== scanning) return s.getTracks().forEach(t => t.stop());
    stream = s; const cam = $('cam'); cam.srcObject = s; await cam.play(); say('Apunta al código de barras.');
    const track = s.getVideoTracks()[0]; if (track.getCapabilities?.().torch) { let on = false; $('torch').hidden = false; $('torch').onclick = () => track.applyConstraints({ advanced: [{ torch: on = !on }] }).catch(() => {}); }
    let last = '';
    while (me === scanning) {
      const r = await det.detect(cam).catch(() => []), c = r[0]?.rawValue || '';
      if (me !== scanning) return;
      if (c && c === last) { navigator.vibrate?.(60); $('scan').close(); return lookup(c.replace(/\D/g, '')); } // dos lecturas iguales
      last = c || last; await new Promise(k => setTimeout(k, 150));
    }
  } catch (e) { if (me === scanning) say(e.name === 'NotAllowedError' ? 'Sin permiso de cámara. Actívalo en los ajustes del sitio o escribe el número.' : 'No se ha podido abrir la cámara. Escribe el número.'); }
}
$('scan').addEventListener('close', stopCam);

// ---------- Peso ----------
function viewPeso() {
  const t = today(), a = L.advice(st, t), e = L.expenditure(st, t), m = L.weekMean(st.weights, t), list = Object.keys(st.weights).sort().reverse().slice(0, 14), p = L.phaseAt(st.plan, t);
  return `<h1 class="vh">Peso</h1><header class="c${p.i % 4}"><div class="pad"><div class="num big">${m ? F(m) : '–'}</div><div class="cap">kg de media en los últimos 7 días</div></div></header><div class="pad stack">
  <form id="wf" class="stack"><div class="two"><label>Día<input id="wd" type="date" max="${t}" value="${wdate}"></label><label>Peso (kg)<input id="wk" inputmode="decimal" autocomplete="off" value="${st.weights[wdate] ? F(st.weights[wdate]) : ''}"></label></div><button class="main">Guardar peso</button></form>
  <div><h2>Qué hacer</h2><p style="margin-top:6px">${esc(a.t)}</p>${a.d ? `<button class="main" style="margin-top:10px" data-act="adjust" data-d="${a.d}">${a.d > 0 ? 'Añadir' : 'Quitar'} ${Math.abs(a.d)} kcal</button>` : ''}
  <p class="soft" style="margin-top:8px">${e ? `Tu gasto real estimado es de unas ${K(e)} kcal al día.` : 'Tu gasto real se calculará con unas 3 semanas de pesos y comidas.'}</p></div>
  ${weekBox()}<div><h2>Peso y plan</h2><svg id="chart" role="img" aria-label="Peso apuntado frente al plan"></svg></div>
  <div><h2>Últimos pesos</h2>${list.map(d => `<div class="row"><span class="g">${L.fmtDate(d, { weekday: 'short', day: 'numeric', month: 'short' })}</span><b>${F(st.weights[d])} kg</b><button class="link" data-act="delw" data-id="${d}" aria-label="Borrar el peso del ${d}">Borrar</button></div>`).join('') || '<p class="soft">Todavía no hay ninguno. Pésate 3-4 mañanas por semana, en ayunas.</p>'}</div></div>`;
}
function weekBox() {
  const { n, low, food: f, weight: w } = L.weekSummary(st, today()); if (!n && !low && !w) return '';
  const box = (v, t, g) => `<div><b>${v}</b>${t}${g ? `<br><span class="soft">de ${g}</span>` : ''}</div>`;
  return `<div><h2>Resumen de la semana</h2>${f ? `<div class="sum" style="margin-top:8px">${box(K(f.k), 'kcal al día', f.goal && K(f.goal.k))}${box(f.p + ' g', 'proteína', f.goal && f.goal.p + ' g')}${box(n, n > 6 ? 'días' : 'días completos', '7')}</div>` : `<p style="margin-top:6px">Con 4 días completos de los últimos 7 verás aquí tu media. Llevas ${n}.</p>`}
  <p class="soft" style="margin-top:6px">Media de los 7 días anteriores a hoy.${low ? ' Los días apuntados a medias (menos de tres cuartos de tu objetivo) no cuentan.' : ''}${f?.changed ? ' Tu objetivo cambió en estos días.' : ''}</p>
  ${w ? `<p style="margin-top:8px">Peso medio: <b>${F(w.now)} kg</b>${w.prev !== null ? `, y la semana anterior ${F(w.prev)} kg` : ''}.${w.plan !== null ? ` El plan marca ${F(w.plan)} kg.` : ''}</p>` : ''}</div>`;
}
function chart() {
  const v = $('chart'); if (!v) return; const w = v.clientWidth, H = 270, s = L.spans(st.plan), keys = Object.keys(st.weights).sort(), A = keys[0] < s[0].a ? keys[0] : s[0].a, B = s.at(-1).b, n = L.diffDays(A, B) + 1;
  const vals = [...s.flatMap(p => [p.from, p.to]), ...Object.values(st.weights)], lo = Math.floor(Math.min(...vals) - .5), hi = Math.ceil(Math.max(...vals) + .5), l = 30, x = d => l + (w - l - 8) * L.diffDays(A, d) / n, y = k => 10 + (H - 36) * (hi - k) / (hi - lo), step = hi - lo > 14 ? 4 : 2;
  let o = ''; for (let k = Math.ceil(lo / step) * step; k <= hi; k += step) o += `<line x1="${l}" x2="${w - 8}" y1="${y(k)}" y2="${y(k)}" stroke="var(--line)"/><text x="0" y="${y(k) + 5}" font-size="14" fill="var(--soft)">${k}</text>`;
  s.forEach((p, i) => { o += `<line x1="${x(p.a)}" y1="${y(p.from)}" x2="${x(p.b)}" y2="${y(p.to)}" stroke="var(--p${i % 4})" stroke-width="5" stroke-linecap="round"/>`; });
  let lastX = -99; for (let d = A.slice(0, 7) + '-01'; d <= B; d = L.addDays(d, 32).slice(0, 7) + '-01') { const q = Math.max(l, x(d)); if (q - lastX > 44 && q < w - 28) { o += `<text x="${q}" y="${H - 5}" font-size="14" fill="var(--soft)">${L.fmtDate(d, { month: 'short' })}</text>`; lastX = q; } }
  o += keys.filter(d => d <= B).map(d => `<circle cx="${x(d)}" cy="${y(st.weights[d])}" r="3.5" fill="var(--ink)" stroke="var(--bg)"/>`).join(''); v.innerHTML = o;
}

// ---------- Menú semanal ----------
const menuFor = (d, plan = st.plan) => L.menuDay(st.menu, plan, d), who = () => [{ n: 'Yo', plan: st.plan }, ...st.family];
const qty = (g, u) => u ? `${F(g / u)} ud (${F(g, 0)} g)` : g >= 1000 ? `${F(g / 1000, 2)} kg` : `${F(g, 0)} g`;
const gaps = d => L.missing(menuFor(d).dishes, st.days[d] || []);
const pending = d => { const r = menuFor(d).dishes, g = gaps(d); return r.filter((x, i) => g[i].length === x.items.length); }; // platos sin empezar
const untouched = d => pending(d).filter(x => !(st.days[d] || []).some(e => e.m === x.m)); // y sin nada apuntado en esa comida: si has comido otra cosa, no se suma dos veces
const shopFrom = () => st.shop.from && L.diffDays(st.shop.from, today()) < 7 ? st.shop.from : today();
// Las dos dicen si ha salido bien; cancelar cuenta como que no.
const share = text => navigator.share ? navigator.share({ text }).then(() => true, () => false) : copy(text, 'Copiado. Pégalo en WhatsApp.');
const copy = (text, ok) => navigator.clipboard.writeText(text).then(() => { toast(ok); return true; }, () => { toast('No se ha podido copiar'); return false; });
function viewMenu() {
  const top = `<div class="pad stack" style="padding-top:calc(20px + env(safe-area-inset-top))"><h1>${st.menu ? esc(st.menu.n) : 'Menú semanal'}</h1>`;
  if (!st.menu) return `${top}<p>Carga un menú y la app calcula cuánto te toca de cada cosa según tu plan. Si coméis varios lo mismo, también lo que hay que cocinar y comprar.</p>
    <p>¿Te lo han mandado por WhatsApp? Mantén pulsado el mensaje, cópialo y pégalo aquí.</p><button class="main" data-act="paste">Cargar un menú</button><button data-act="shareme">Mandar mis calorías a quien cocina</button>
    <details><summary>Voy a crear el menú yo</summary><div class="stack"><p>Copia las instrucciones y pégalas en el chat donde tienes el menú. Te lo dará en el formato que lee la app.</p><button data-act="prompt">Copiar instrucciones para el chat</button></div></details>
    <p class="soft">¿Tienes una copia de seguridad? También puedes cargarla aquí.</p></div>`;
  const tabs = `<div class="wd">${[['dia', 'Mi día'], ['cocinar', 'Cocinar'], ['compra', 'Compra']].map(([k, n]) => `<button data-act="mview" data-v="${k}" aria-pressed="${mview === k}">${n}</button>`).join('')}</div>`;
  const nav = `<div class="row"><button data-act="mprev" aria-label="Día anterior">‹</button><button class="g" data-act="mtoday" style="flex:1">${dayName(mdate)}${Math.abs(L.diffDays(today(), mdate)) < 2 ? ', ' + L.fmtDate(mdate, { weekday: 'long' }) : ''}</button><button data-act="mnext" aria-label="Día siguiente">›</button></div>`;
  return top + tabs + (mview === 'compra' ? viewShop() : nav + (mview === 'cocinar' ? viewCook() : viewMine())) + (mview === 'dia' ? '' : viewPeople())
    + `<details><summary>Opciones del menú</summary><div class="chips"><button data-act="sharemenu">Compartir menú</button><button data-act="paste">Cargar otro menú</button><button data-act="prompt">Copiar instrucciones para el chat</button><button class="link" data-act="delmenu">Quitar menú</button></div><p class="soft" style="margin-top:10px">Código del menú: ${L.menuCode(st.menu)}. Si es igual en todos los móviles, tenéis el mismo menú.</p></details></div>`;
}
function viewMine() {
  const r = menuFor(mdate), miss = gaps(mdate), canLog = mdate <= today();
  return `${sendNote(true)}<p class="total"><b>${K(r.total.k)} kcal</b><br>Tu objetivo son ${K(r.goal.k)}. Proteína ${F(r.total.p, 0)} de ${r.goal.p} g.</p>
  ${r.fit.ok ? '' : `<p class="warn">Este menú no llega a encajar con tu plan: la media sale a ${K(r.fit.avg.k)} kcal y ${F(r.fit.avg.p, 0)} g de proteína, y tu plan pide ${K(r.goal.k)} y ${r.goal.p}.</p>`}
  ${canLog && untouched(mdate).length > 1 ? `<button class="main" data-act="menuadd" data-date="${mdate}">${st.days[mdate] ? 'Apuntar el resto del día' : 'Apuntar el día entero'}</button>` : ''}
  <div>${r.dishes.map((x, i) => `<section class="meal"><div class="row"><h2>${MEALS[x.m]}</h2><span class="soft">${K(x.total.k)} kcal, P ${F(x.total.p, 0)}</span></div><p class="dish">${esc(x.n)}</p>
  ${x.items.map(it => `<div class="ing"><span>${esc(it.food.n)}</span><b>${qty(it.g, it.u)}</b></div>`).join('')}${x.note ? `<p class="soft">${esc(x.note)}</p>` : ''}
  ${!canLog ? '' : !miss[i].length ? '<p class="soft">Ya está apuntado.</p>' : `<button style="margin-top:8px" data-act="menuadd" data-date="${mdate}" data-m="${x.m}" data-i="${i}">${miss[i].length < x.items.length ? 'Apuntar lo que falta' : 'Apuntar'}</button>`}</section>`).join('')}</div><p class="soft">Las cantidades cuadran en la media de la semana, así que cada día varía un poco.</p>`;
}
function viewCook() {
  const all = who().map(p => ({ n: p.n, r: menuFor(mdate, p.plan) }));
  return `<div>${all[0].r.dishes.map((x, i) => `<section class="meal"><h2>${MEALS[x.m]}</h2><p class="dish">${esc(x.n)}</p>${x.items.map((it, j) => { const g = all.map(p => p.r.dishes[i].items[j].g); return `<div class="ing"><span>${esc(it.food.n)}${all.length > 1 ? `<small>${all.map((p, k) => `${esc(p.n)} ${it.u ? F(g[k] / it.u) : F(g[k], 0)}`).join(', ')}</small>` : ''}</span><b>${qty(g.reduce((a, b) => a + b, 0), it.u)}</b></div>`; }).join('')}${x.note ? `<p class="soft">${esc(x.note)}</p>` : ''}</section>`).join('')}</div><p class="soft">A la derecha, el total. Pesos en crudo.</p>`;
}
const shopList = () => L.shopping(st.menu, who().map(p => p.plan), shopFrom());
function viewShop() {
  const from = shopFrom(), list = shopList(), ok = new Set(st.shop.from === from ? st.shop.ok : []);
  return `<label>Compra para 7 días desde el<input id="sd" type="date" value="${from}"></label><p class="soft">${who().length === 1 ? 'Solo para ti: añade abajo a los demás para sumar lo suyo.' : `Para ${esc(['ti', ...st.family.map(p => p.n)].join(', ').replace(/, ([^,]*)$/, ' y $1'))}.`} Pesos en crudo y sin contar sal, especias ni salsas.</p>
  <div>${list.map(o => `<label class="ing buy"><input type="checkbox" data-buy="${esc(o.food.id)}"${ok.has(o.food.id) ? ' checked' : ''}><span>${esc(o.food.n)}</span><b>${qty(o.g, o.u)}</b></label>`).join('')}</div>
  <button class="main" data-act="shareshop">Compartir lista</button>`;
}
function viewPeople() {
  return `<div class="stack"><h2>Quién come</h2>${who().map((p, i) => { const g = L.phaseAt(p.plan, today()); return `<div class="row"><span class="g">${esc(p.n)}<br><span class="soft">${K(g.k)} kcal, P ${g.p}, H ${g.c}, G ${g.f}${p.f ? `<br>Datos del ${L.fmtDate(p.f, { day: 'numeric', month: 'long' })}` : ''}</span></span>${i ? `<button class="link" data-act="delperson" data-i="${i - 1}" aria-label="Quitar a ${esc(p.n)}">Quitar</button>` : ''}</div>${g.state === 'after' ? `<p class="warn">${i ? `El plan de ${esc(p.n)}` : 'Tu plan'} acabó el ${L.fmtDate(L.spans(p.plan).at(-1).b, { day: 'numeric', month: 'long' })}: se usan las calorías de su última fase. ${i ? 'Pídele que haga uno nuevo y te mande sus calorías.' : 'Haz uno nuevo en Plan.'}</p>` : ''}`; }).join('')}
  <div class="row"><button class="g" data-act="person">Añadir persona</button><button class="g" data-act="shareme">Compartir mis calorías</button></div></div>`;
}
function openPaste(title, help) {
  $('form').innerHTML = `${head(title, 'form')}<form class="dc" id="pp"><p>${help}</p><label>Texto<textarea id="pt" rows="6" autocomplete="off" spellcheck="false"></textarea></label><button class="main">Cargar</button><button type="button" id="pb">Abrir un archivo</button><input id="pfile" type="file" accept=".json,.txt,application/json,text/plain" hidden><p class="warn" id="perr" hidden></p></form>`;
  const wrong = m => { $('perr').textContent = m; $('perr').hidden = false; };
  const read = text => { try { const r = L.readShared(text, known()); $('form').close(); receive(r); } catch (e) { wrong(e.message); } };
  $('pp').onsubmit = e => { e.preventDefault(); read($('pt').value); }; $('pb').onclick = () => $('pfile').click();
  $('pfile').onchange = async e => { const f = e.target.files[0]; if (f) read(await f.text()); }; open('form');
}
function gotMenu({ menu, empty }) {
  const go = () => { undoable(empty.length ? 'Menú cargado, pero hay días sin platos' : 'Menú cargado', () => { st.menu = menu; st.shop = { from: '', ok: [] }; tab = 'menu'; mview = 'dia'; mdate = today(); }); scrollTo(0, 0); };
  st.menu ? ask(`«${menu.n}» sustituirá al menú que tienes ahora. Lo que ya has apuntado no cambia.`, go, 'Sustituir') : go();
}
function addPerson(p, sure) {
  const i = st.family.findIndex(x => plain(x.n) === plain(p.n)), old = st.family[i]; if (i < 0 && st.family.length >= 8) return toast('Ya hay demasiadas personas');
  if (!sure && old?.f && old.f > (p.f || '')) return ask(`Estas calorías de ${p.n} parecen más antiguas que las que tienes, del ${L.fmtDate(old.f, { day: 'numeric', month: 'long' })}. ¿Cambiarlas igualmente?`, () => addPerson(p, true), 'Cambiar');
  // Cambian las cantidades, así que la compra se vuelve a marcar desde cero.
  undoable(i < 0 ? `Calorías de ${p.n} añadidas` : `Calorías de ${p.n} actualizadas`, () => { i < 0 ? st.family.push(p) : st.family[i] = p; st.shop = { ...st.shop, ok: [] }; });
}
function openPerson() {
  const I = [['k', 'Kcal al día'], ['p', 'Proteína (g)'], ['c', 'Hidratos (g)'], ['f', 'Grasa (g)']];
  $('form').innerHTML = `${head('Añadir persona', 'form')}<div class="dc"><p>Lo mejor es que use la app en su móvil, pulse <b>Compartir mis calorías</b> en Menú y te lo mande. Así también cambiará sola de fase.</p><button class="main" id="pg">Pegar sus calorías</button><h2>O escribirlo a mano</h2>
  <form id="hf" class="stack"><label>Nombre<input id="hn" maxlength="20" required autocomplete="off"></label><div class="two">${I.map(([k, n]) => `<label>${n}<input id="hv${k}" inputmode="numeric" required autocomplete="off"></label>`).join('')}</div><button>Añadir</button></form></div>`;
  $('pg').onclick = () => openPaste('Cargar sus calorías', 'Pega el mensaje que te ha mandado.');
  $('hf').onsubmit = e => {
    e.preventDefault(); const n = $('hn').value.trim(), x = Object.fromEntries(I.map(([k]) => [k, Math.round(kcal($('hv' + k).value))]));
    if (!n) return fail('hn', 'Pon su nombre.');
    const bad = Object.keys(x).find(k => !(x[k] > 0)); if (bad) return fail('hv' + bad, 'Escribe un número mayor que 0.');
    if (x.k < 1200 || x.k > 6000) return fail('hvk', 'Tienen que ser entre 1.200 y 6.000 kcal.');
    const e4 = 4 * x.p + 4 * x.c + 9 * x.f; if (Math.abs(e4 - x.k) > x.k * .1) return fail('hvp', `Esos macros suman ${K(e4)} kcal, no ${K(x.k)}.`);
    $('form').close(); addPerson({ n, f: today(), plan: { start: today(), phases: [{ w: 52, ...x }] } });
  };
  open('form');
}
function shareMe() {
  $('form').innerHTML = `${head('Compartir mis calorías', 'form')}<form class="dc" id="mf"><p>Quien lo reciba podrá calcular tu parte del menú. Lleva tu nombre, tus kcal y macros y las fechas de tus fases, sin tu peso ni lo que comes.</p><label>Tu nombre<input id="mn" maxlength="20" required autocomplete="off" value="${esc(st.name)}"></label><button class="main">Compartir</button></form>`;
  $('mf').onsubmit = e => { e.preventDefault(); const n = $('mn').value.trim(); if (!n) return; st.name = n; save(); $('form').close(); render(); const mark = L.planMark(st.plan);
    share('Mis calorías de Macros. Copia este mensaje entero y pégalo en la app: Menú > Cocinar > Añadir persona.\n' + L.sharePerson(n, st.plan, today())).then(ok => { if (ok) { st.sent = mark; save(); render(); } }); }; open('form');
}
// Con i, lo que falte de ese plato; sin i, los platos sin empezar de esa comida, o de todas las comidas vacías del día.
function addMenuMeal(d, m, i) {
  const r = menuFor(d).dishes, miss = gaps(d), free = new Set(untouched(d).map(x => x.m)), list = r.map((x, j) => ({ m: x.m, items: miss[j], none: miss[j].length === x.items.length })).filter((x, j) => i === undefined ? x.none && (m === undefined ? free.has(x.m) : x.m === m) : j === i);
  const own = x => ({ id: x.id, n: x.n, b: x.b, k: x.k, p: x.p, c: x.c, f: x.f, s: x.s });
  undoable('Apuntado', () => (st.days[d] ??= []).push(...list.flatMap(x => x.items.map(it => ({ id: uid(), n: it.food.n, g: it.g, m: x.m, k: it.k, p: it.p, c: it.c, f: it.f, per: own(it.food) })))));
}

// ---------- Cuestionario inicial ----------
const FILE = '<input id="file" type="file" accept=".json,.txt,application/json,text/plain" hidden>';
const BAD = () => localStorage.getItem(KEY + '.roto') || (broken ? localStorage.getItem(KEY) : '');
function viewStart() {
  const x = st.profile || {}, t = today(), w = L.weekMean(st.weights, t) || x.w, v = n => n ? F(n) : '', first = isFirst();
  const start = !first && st.plan.start > t ? st.plan.start : t, real = L.expenditure(st, t);
  const sel = (id, label, opts, cur) => `<label id="l${id}">${label}<select id="${id}" required><option value="">Elige</option>${opts.map(([k, n]) => `<option value="${k}"${k === String(cur) ? ' selected' : ''}>${n}</option>`).join('')}</select></label>`;
  const day = (id, label, val, req) => `<label>${label}<input id="${id}" type="date" min="${t}" value="${val}"${req ? ' required' : ''}></label>`;
  const inp = (id, label, val, mode = 'decimal') => `<label id="l${id}">${label}<input id="${id}" inputmode="${mode}" autocomplete="off" required value="${val}"></label>`;
  return `<div class="pad stack" style="padding-top:calc(20px + env(safe-area-inset-top))"><h1>${first ? 'Tu plan' : 'Plan nuevo'}</h1>
  <p>${first ? 'Con estos datos te propongo unas calorías y un plan. Luego puedes cambiarlo todo.' : 'Sustituirá las fases que tienes ahora. Tus comidas y pesos no se tocan.'}</p>
  ${broken ? '<p class="warn">No se han podido leer los datos guardados en este móvil. Si tienes una copia de seguridad, recupérala con el botón del final. Si no, empieza de nuevo: los datos dañados se apartan, no se borran.</p>' : ''}
  <form id="uf" class="stack"><h2>Sobre ti</h2><div class="two">${sel('us', 'Sexo (para la fórmula)', [['m', 'Mujer'], ['h', 'Hombre']], x.sex)}${inp('ua', 'Edad', v(x.age), 'numeric')}${inp('uh', 'Altura (cm)', v(x.h))}${inp('uw', 'Peso (kg)', v(w))}</div>
  ${sel('ut', 'Movimiento diario, sin contar el ejercicio', [['0', 'Poco: sentado casi todo el día'], ['1', 'Algo: 5.000-8.000 pasos'], ['2', 'Bastante: de pie o más de 8.000 pasos'], ['3', 'Mucho: trabajo físico']], x.move)}
  <h2>Ejercicio</h2><div class="two">${sel('ud', 'Días de ejercicio por semana', [0, 1, 2, 3, 4, 5, 6, 7].map(n => [String(n), n || 'Ninguno']), x.days)}${inp('ur', 'Horas cada día (1,5 = hora y media)', v(x.hours))}</div>
  ${sel('ui', 'Tipo de ejercicio', [['0', 'Suave: caminar, yoga'], ['1', 'Medio: pesas, bici tranquila'], ['2', 'Intenso: correr, fútbol, HIIT']], x.days ? x.effort : '')}
  <h2>Objetivo</h2>${sel('ug', 'Qué quieres conseguir', [['perder', 'Perder peso'], ['mantener', 'Mantener y controlar lo que como'], ['ganar', 'Ganar peso']], x.goal)}
  ${inp('uo', 'Peso objetivo (kg)', x.goal === 'mantener' ? '' : v(x.target))}
  <div class="two">${day('u1', 'Empieza el', start, true)}${day('u2', 'Acaba el (opcional)', x.end > start ? x.end : '')}</div>
  <p class="soft">Si no pones fecha final, te propongo una a buen ritmo.</p>
  <label>Kcal para mantenerte, si las sabes (opcional)<input id="um" inputmode="numeric" autocomplete="off" value="${real || x.maint || ''}"></label>
  <p class="soft">${real ? 'Es tu gasto real, calculado con tus pesos y comidas. Es más fiable que la fórmula.' : 'Si lo dejas vacío, se estima con lo de arriba.'}</p>
  <p class="soft">Son estimaciones para adultos, no una valoración médica. No uses este cálculo si estás embarazada, das el pecho o has tenido un trastorno alimentario. Si tomas medicación o tienes diabetes, problemas de tiroides o de riñón, pregunta antes a tu médico.</p>
  <button class="main">Ver mi plan</button></form>
  ${broken ? '<button data-act="rescue">Descargar los datos dañados</button>' : ''}${first ? '<button data-act="import">Recuperar mi copia de seguridad</button>' + FILE : '<button data-act="cancelsetup">Cancelar</button>'}
  <p class="soft">Tu peso y tus comidas se quedan en este móvil. Los productos que buscas o escaneas se consultan en Open Food Facts.</p></div>`;
}
const kcal = s => s.trim() ? L.parseES(s) : 0;
// Campo del cuestionario al que se refiere cada error de logic.js.
const WHERE = [[/adultos/, 'ua'], [/horas/, 'ur'], [/mantenerte/, 'um'], [/conviene/, 'ug'], [/objetivo/, 'uo'], [/final|durar|Como mucho/, 'u2'], [/inicio/, 'u1']];
function bindStart() {
  const show = (id, yes) => { $('l' + id).hidden = !yes; $(id).required = yes; };
  const sync = () => { show('uo', $('ug').value !== 'mantener'); const some = $('ud').value !== '0'; show('ur', some); show('ui', some); };
  $('ug').onchange = $('ud').onchange = sync; sync();
  $('uf').onsubmit = e => {
    e.preventDefault(); const n = id => L.parseES($(id).value), g = $('ug').value, w = Math.round(n('uw') * 10) / 10, days = Number($('ud').value);
    const x = { sex: $('us').value, age: Math.floor(n('ua')), h: n('uh'), w, goal: g, target: g === 'mantener' ? w : Math.round(n('uo') * 10) / 10, end: $('u2').value,
      move: Number($('ut').value), days, hours: days ? n('ur') : 0, effort: days ? Number($('ui').value) : 0, maint: Math.round(kcal($('um').value)) };
    const start = $('u1').value, bad = L.checkProfile(x) || L.checkDates(start, x.end, today()); if (bad) {
      const odd = [['ua', 18, 100], ['uh', 120, 230], ['uw', 40, 250], ['uo', 40, 250], ['ur', .1, 6]].find(([id, lo, hi]) => !$('l' + id).hidden && !(n(id) >= lo && n(id) <= hi));
      return odd && !/adultos/.test(bad) ? fail(odd[0], `Revisa este dato: tiene que ser un número entre ${F(odd[1])} y ${F(odd[2])}.`) : fail(WHERE.find(([re]) => re.test(bad))?.[1] || 'ut', bad);
    }
    propose(x, start);
  };
}
// Enseña los ritmos posibles y lo realista que es cada uno.
function propose(x, start) {
  const r = L.review(x, start, x.end), D = d => L.fmtDate(d, { day: 'numeric', month: 'short', year: 'numeric' }), kg = n => F(n) + ' kg', up = x.goal === 'ganar', h = L.training(x), opts = [];
  const use = o => { $('ask').close(); const first = isFirst(); undoable(first ? 'Plan listo' : 'Plan cambiado', () => { st.profile = { ...x, target: o.target, end: o.end }; st.plan = o.plan; setup = false; tab = first ? 'hoy' : 'plan'; date = today(); }); scrollTo(0, 0); };
  const burn = `<p>Tu gasto ${x.maint ? 'es de' : 'estimado es de'} unas ${K(Math.round(L.burn(x) / 10) * 10)} kcal al día${!x.maint && h ? `, contando ${F(h)} h de ejercicio por semana` : ''}.</p>`;
  const card = (name, o) => `<button class="opt${o.best ? ' best' : ''}" data-opt="${opts.push(o) - 1}"${o.plan ? '' : ' disabled'}><span class="row"><b class="g">${name}${o.best ? ' (recomendado)' : ''}</b><span>${o.label} <i aria-hidden="true">${'●'.repeat(o.score) + '○'.repeat(3 - o.score)}</i></span></span>
    <span>${up ? '+' : '−'}${K(o.delta)} kcal al día, ${F(o.rate, 2)} kg por semana</span><span>${o.plan ? `Empiezas con <strong>${K(o.plan.phases[0].k)} kcal</strong> y llegas a` : 'Para llegar a'} ${kg(o.target)} el <strong>${D(o.end)}</strong></span><small>${o.why}</small></button>`;
  const page = (title, body) => { $('ask').innerHTML = `<div class="dc" style="padding-top:20px"><h2>${title}</h2>${burn}${body}<button class="link" data-close="ask">Cambiar los datos</button></div>`; };
  const same = text => page('Tu plan', `<p>${text}</p><button class="main" data-opt="${opts.push(r) - 1}">Usar este plan</button>`);
  if (r.kind === 'mantener') same(`Para mantenerte en ${kg(x.w)}, unas ${K(r.plan.phases[0].k)} kcal al día.`);
  else if (r.kind === 'margen') same(`No hay margen para recortar: tu mínimo es de ${K(L.limits(x).min)} kcal y comer menos no sería sano. Te propongo mantener el peso con ${K(r.plan.phases[0].k)} kcal y moverte más.`);
  else {
    const what = up ? 'superávit' : 'déficit';
    page(`Elige tu ${what}`, (r.mine ? card('Tu fecha', r.mine) : '') + (r.reach ? card(r.mine ? 'Tu fecha, otro peso' : 'Por partes', r.reach) : '') + r.list.map(o => card(o.name, o)).join('')
      + `<label>Probar otro ${what} (kcal al día)<input id="od" inputmode="numeric" autocomplete="off" placeholder="Por ejemplo, ${up ? 200 : 350}"></label><div id="oc"></div><p class="soft">La valoración es orientativa: compara el ritmo con tu peso, tu gasto y tu mínimo de ${K(L.limits(x).min)} kcal.</p>`);
    const base = opts.length;
    $('od').oninput = () => { const d = kcal($('od').value); opts.length = base; if (!(d >= 50 && d <= 2000)) return $('oc').innerHTML = ''; const o = L.byDelta(x, start, d); $('oc').innerHTML = o ? card('El tuyo', o) : '<p class="warn">Con tan poca diferencia tardarías más de año y medio.</p>'; };
  }
  $('ask').onclick = e => { const b = e.target.closest('[data-opt]'); if (b) use(opts[+b.dataset.opt]); };
  open('ask'); $('ask').scrollTop = 0;
}

// ---------- Plan ----------
function viewPlan() {
  const s = L.spans(st.plan), now = L.phaseAt(st.plan, today()), D = d => L.fmtDate(d, { day: 'numeric', month: 'short' });
  return `<div class="pad stack" style="padding-top:calc(20px + env(safe-area-inset-top))"><h1>Plan</h1><div>${s.map((p, i) => `<section class="ph c${i % 4}${now.i === i ? ' now' : ''}"><div class="row"><div class="g"><h2>${esc(p.n)}${now.i === i && now.state === 'on' ? ' (ahora)' : ''}</h2>${D(p.a)} – ${D(p.b)}, ${p.from === p.to ? 'mantener' : F(p.from) + ' → ' + F(p.to) + ' kg'}<br>${K(p.k)} kcal: P ${p.p}, H ${p.c}, G ${p.f}</div><button data-act="phase" data-i="${i}" aria-label="Editar ${esc(p.n)}">Editar</button></div></section>`).join('')}
  <div class="row">${s.length < 12 ? '<button class="g" data-act="addphase">Añadir fase</button>' : ''}<button class="g link" data-act="setup">Calcular plan nuevo</button></div>
  <p class="soft" style="margin-top:8px">Tu mínimo es de ${K(L.limits(st.profile).min)} kcal: la app no te deja bajar de ahí.</p></div>
  <label>Primer día del plan<input id="ps" type="date" value="${st.plan.start}"></label>
  <div><p class="soft" style="margin-bottom:6px">Días de gym</p><div class="wd">${WD.map((x, i) => `<button data-act="gym" data-i="${i}" aria-pressed="${st.gym.includes(i)}" aria-label="${x}">${x === 'Miércoles' ? 'X' : x[0]}</button>`).join('')}</div></div>
  <div class="stack"><h2>Copia de seguridad</h2><p class="soft">Todo está solo en este móvil. Si borras los datos de Chrome, se pierde. ${st.backup ? 'Última copia: ' + D(st.backup) + '.' : 'Aún no has hecho ninguna.'} La copia lleva tu edad, altura, peso, comidas y lo de quienes comen contigo: no la mandes a grupos.</p><div class="row"><button class="g main" data-act="export">Guardar copia de seguridad</button><button class="g" data-act="import">Recuperar copia</button></div>${BAD() ? '<button class="link" data-act="rescue">Descargar los datos dañados que se apartaron</button>' : ''}${FILE}</div>
  <p class="soft">Estimaciones, no una valoración médica. Si te mareas, estás agotado o la comida te agobia, para y consúltalo. Productos: Open Food Facts, licencia ODbL.</p></div>`;
}
function openPhase(i) {
  const p = st.plan.phases[i], I = [['w', 'Semanas'], ['k', 'Kcal'], ['p', 'Proteína (g)'], ['c', 'Hidratos (g)'], ['f', 'Grasa (g)'], ['from', 'Peso inicial (kg)'], ['to', 'Peso final (kg)']];
  $('form').innerHTML = `${head(esc(p.n), 'form')}<form class="dc" id="pf"><label>Nombre<input id="xn" maxlength="20" required value="${esc(p.n)}"></label><div class="two">${I.map(([k, n]) => `<label>${n}<input id="x${k}" inputmode="decimal" required value="${String(p[k]).replace('.', ',')}"></label>`).join('')}</div><p class="soft" id="pe"></p><p class="warn" id="pw" hidden></p><div class="row">${st.plan.phases.length > 1 ? '<button type="button" class="link" id="pd">Borrar fase</button>' : ''}<button class="g main">Guardar</button></div></form>`;
  if ($('pd')) $('pd').onclick = () => ask(`¿Borrar la fase «${p.n}»? Las siguientes se adelantan.`, () => { $('form').close(); undoable('Fase borrada', () => { st.plan.phases.splice(i, 1); }); });
  const get = () => Object.fromEntries(I.map(([k]) => [k, L.parseES($('x' + k).value)])), chk = () => { const x = get(), e = 4 * x.p + 4 * x.c + 9 * x.f; const w = L.phaseWarn(x); $('pe').textContent = e ? `Los macros suman ${K(e)} kcal${Math.abs(e - x.k) > x.k * .1 ? `, y arriba pone ${K(x.k)}: no cuadran` : ''}.` : ''; $('pw').textContent = w; $('pw').hidden = !w; };
  $('pf').oninput = chk; chk();
  $('pf').onsubmit = e => {
    e.preventDefault(); const x = get(), min = L.limits(st.profile).min, n = $('xn').value.trim(); x.w = Math.round(x.w);
    if (!n) return fail('xn', 'Ponle un nombre a la fase.');
    const lim = { w: [1, 52], k: [0, 6000], p: [0, 1000], c: [0, 1500], f: [0, 600], from: [40, 250], to: [40, 250] }, bad = Object.keys(lim).find(k => !(x[k] >= lim[k][0] && x[k] <= lim[k][1]));
    if (bad) return fail('x' + bad, `Tiene que ser un número entre ${K(lim[bad][0])} y ${K(lim[bad][1])}.`);
    if (x.k < min) return fail('xk', `El mínimo es ${K(min)} kcal: es más o menos lo que gastas en reposo.`);
    Object.assign(p, x, { n }); save(); $('form').close(); render();
  };
  open('form');
}
// Va en .txt porque Chrome no deja compartir archivos .json.
const textFile = (text, name) => new File([text], `macros-${name}-${today()}.txt`, { type: 'text/plain' });
function download(f) { const u = URL.createObjectURL(f), a = document.createElement('a'); a.href = u; a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); }
function exportData() {
  const f = textFile(JSON.stringify({ ...st, backup: today() }), 'copia-privada'), can = !!navigator.canShare?.({ files: [f] });
  // Ni compartir ni descargar avisan de si el archivo ha llegado a su sitio: se pregunta antes de darla por hecha.
  const done = q => ask(q, () => { st.backup = today(); if (save()) toast('Copia al día'); render(); }, 'Sí, guardada', 'Todavía no');
  $('form').innerHTML = `${head('Guardar copia de seguridad', 'form')}<div class="dc"><p>Guárdala fuera del móvil, por ejemplo en tu Drive. Es privada: lleva tu peso y tus comidas, así que no la mandes a ningún grupo.</p>${can ? '<button class="main" id="bs">Guardar en Drive u otra app</button>' : ''}<button${can ? '' : ' class="main"'} id="bd">Descargar en este móvil</button></div>`;
  if (can) $('bs').onclick = () => navigator.share({ files: [f] }).then(() => { $('form').close(); done('¿Se ha guardado la copia?'); }, e => toast(e.name === 'AbortError' ? 'No se ha guardado la copia' : 'No se ha podido compartir. Prueba a descargarla.'));
  $('bd').onclick = () => { download(f); $('form').close(); done('La copia va a Descargas. Súbela a tu Drive: si pierdes el móvil, también la perderías. ¿La has guardado?'); };
  open('form'); navigator.storage?.persist?.().catch(() => {});
}
async function importData(file) {
  try { const r = L.readShared(await file.text(), known()); if (setup && !r.backup) return toast('Primero rellena tus datos. El menú se carga después, en Menú.'); receive(r); }
  catch (e) { toast(e.message); }
}
// Un menú, las calorías de alguien o una copia se pueden cargar desde cualquier sitio: cada uno va adonde toca.
const receive = r => r.backup ? askRestore(r.backup) : r.person ? addPerson(r.person) : gotMenu(r);
function askRestore(x) {
  const has = s => `${Object.keys(s.days).length} días de comidas y ${Object.keys(s.weights).length} pesos`;
  ask(`Es una copia de seguridad completa${x.name ? ` de ${x.name}` : ''}${x.backup ? `, del ${L.fmtDate(x.backup, { day: 'numeric', month: 'long', year: 'numeric' })}` : ''}: trae un plan${x.menu ? ', un menú' : ''}, ${has(x)}. Sustituirá todo lo de este móvil, donde ahora hay ${has(st)}.`, () => undoable('Copia recuperada', () => { st = { ...x, sent: st.sent || x.sent }; setup = false; }), 'Recuperar copia');
}

// ---------- Eventos ----------
// El gesto de atrás vuelve a Hoy en vez de salir de la app. En el primer cuestionario no hay adonde volver.
let back = null;
function syncBack() {
  const want = setup ? !isFirst() : tab !== 'hoy';
  if (want && !back && window.CloseWatcher) { back = new CloseWatcher(); back.onclose = () => { back = null; if (setup) setup = false; else { tab = 'hoy'; date = today(); } render(); scrollTo(0, 0); }; }
  else if (!want && back) { back.onclose = null; back.destroy(); back = null; }
}
function render() {
  const a = document.activeElement, focus = a?.matches?.('#view [data-act]') && ['act', 'm', 'i', 'v', 'id', 'date'].filter(k => a.dataset[k] !== undefined).map(k => `[data-${k}="${CSS.escape(a.dataset[k])}"]`).join('');
  syncBack(); $('tabs').hidden = setup;
  $('view').innerHTML = setup ? viewStart() : tab === 'hoy' ? viewHoy() : tab === 'peso' ? viewPeso() : tab === 'menu' ? viewMenu() : viewPlan();
  if (focus) $('view').querySelector(focus)?.focus({ preventScroll: true });
  document.querySelectorAll('[data-tab]').forEach(b => b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  const i = L.phaseAt(st.plan, tab === 'hoy' ? date : today()).i % 4; document.querySelector('meta[name=theme-color]').content = ['#c8202f', '#f6c21c', '#1d4ed8', '#0b7a43'][i];
  if ($('file')) $('file').onchange = e => { if (e.target.files[0]) importData(e.target.files[0]); e.target.value = ''; };
  if (setup) return bindStart();
  if (tab === 'peso') {
    chart(); $('wd').onchange = e => { if (L.isDate(e.target.value)) { wdate = e.target.value; $('wk').value = st.weights[wdate] ? F(st.weights[wdate]) : ''; } };
    $('wf').onsubmit = e => { e.preventDefault(); const k = Math.round(L.parseES($('wk').value) * 10) / 10; if (!L.isDate($('wd').value) || $('wd').value > today()) return fail('wd', 'Elige un día que no sea futuro.'); if (!(k >= 40 && k <= 250)) return fail('wk', 'Escribe tu peso en kg, por ejemplo 70,5.'); st.weights[$('wd').value] = k; wdate = today(); if (save()) toast('Peso guardado'); render(); };
  }
  if ($('sd')) $('sd').onchange = e => { if (L.isDate(e.target.value)) undoable('Fecha cambiada: lista sin marcar', () => { st.shop = { from: e.target.value, ok: [] }; }); };
  document.querySelectorAll('[data-buy]').forEach(c => { c.onchange = () => { const from = shopFrom(), ok = new Set(st.shop.from === from ? st.shop.ok : []); c.checked ? ok.add(c.dataset.buy) : ok.delete(c.dataset.buy); st.shop = { from, ok: [...ok] }; save(); }; });
  if (tab === 'plan') { $('ps').onchange = e => { if (L.isDate(e.target.value)) { st.plan.start = e.target.value; save(); render(); } }; }
}
const say = d => { $('say').textContent = dayName(d); }; // para el lector de pantalla
const acts = {
  prev: () => { date = L.addDays(date, -1); render(); say(date); }, next: () => { date = L.addDays(date, 1); render(); say(date); }, today: () => { date = today(); render(); say(date); },
  hidetips: () => { st.tips = true; save(); render(); }, install: () => { inst?.prompt(); inst = null; render(); },
  add: b => { if (tab !== 'hoy') { tab = 'hoy'; date = today(); render(); } openAdd(b.dataset.m === undefined ? undefined : +b.dataset.m); },
  scan: openScan, new: () => openForm(),
  pick: b => { const f = (b.dataset.src === 'off' ? results : known()).find(x => x.id === b.dataset.id); if (f) f.missing ? openForm(f) : openQty(f.sn ? f : { ...f, sn: BASIC.find(x => x.id === f.id)?.sn }); },
  edit: b => { const e = st.days[date].find(x => x.id === b.dataset.id); if (e.per) { meal = e.m; openQty(e.per, e); } else ask(`¿Borrar «${e.n}»?`, () => removeEntry(e.id)); },
  copy: b => undoable('Apuntado', () => addEntries((st.days[L.addDays(date, -1)] || []).filter(e => e.m === +b.dataset.m))),
  savemeal: b => {
    const items = st.days[date].filter(e => e.m === +b.dataset.m);
    $('form').innerHTML = `${head('Guardar comida', 'form')}<form class="dc" id="mf"><label>Nombre<input id="mn" maxlength="60" required value="${esc(items.map(e => e.n.replace(/ \(.*/, '')).slice(0, 2).join(' y ').slice(0, 60))}"></label><button class="main">Guardar</button></form>`;
    $('mf').onsubmit = e => { e.preventDefault(); const n = $('mn').value.trim(); if (!n) return; st.meals.unshift({ id: uid(), n, items: structuredClone(items) }); save(); $('form').close(); toast('Guardada: la tienes en + Comida'); }; open('form');
  },
  usemeal: b => { const m = st.meals.find(x => x.id === b.dataset.id); $('add').close(); undoable('Apuntado', () => addEntries(structuredClone(m.items).map(e => ({ ...e, m: meal })))); },
  delmeal: b => ask('¿Borrar esta comida guardada?', () => { st.meals = st.meals.filter(m => m.id !== b.dataset.id); save(); list(); }),
  delw: b => undoable('Peso borrado', () => { delete st.weights[b.dataset.id]; }),
  adjust: b => undoable('Cambiado en esta fase y las siguientes', () => L.adjust(st, today(), +b.dataset.d)),
  setup: () => { setup = true; render(); scrollTo(0, 0); }, cancelsetup: () => { setup = false; render(); },
  addphase: () => { const l = st.plan.phases.at(-1); st.plan.phases.push({ ...l, n: 'Fase nueva', from: l.to, w: 4, adj: '' }); save(); render(); openPhase(st.plan.phases.length - 1); },
  phase: b => openPhase(+b.dataset.i), gym: b => { const i = +b.dataset.i; st.gym = st.gym.includes(i) ? st.gym.filter(x => x !== i) : [...st.gym, i].sort(); save(); render(); },
  mview: b => { mview = b.dataset.v; render(); }, mprev: () => { mdate = L.addDays(mdate, -1); render(); say(mdate); }, mnext: () => { mdate = L.addDays(mdate, 1); render(); say(mdate); }, mtoday: () => { mdate = today(); render(); },
  paste: () => openPaste('Cargar menú', 'Pega el menú que te ha dado el chat o te han mandado, o abre su archivo.'), prompt: () => copy(L.menuPrompt(BASIC), 'Copiado. Pégalo en el chat.'),
  menuadd: b => addMenuMeal(b.dataset.date, b.dataset.m === undefined ? undefined : +b.dataset.m, b.dataset.i === undefined ? undefined : +b.dataset.i),
  sharemenu: () => share('Menú para la app Macros. Copia este mensaje entero y pégalo en la app: Menú > Cargar un menú.\n' + L.shareMenu(st.menu)), delmenu: () => ask('¿Quitar el menú? Lo que ya has apuntado no cambia.', () => undoable('Menú quitado', () => { st.menu = null; }), 'Quitar'),
  person: openPerson, shareme: shareMe, delperson: b => ask(`¿Quitar a ${st.family[+b.dataset.i].n}?`, () => undoable('Persona quitada', () => { st.family.splice(+b.dataset.i, 1); }), 'Quitar'),
  shareshop: () => share(`Compra desde el ${L.fmtDate(shopFrom(), { day: 'numeric', month: 'long' })}\n` + shopList().map(o => `- ${o.food.n}: ${qty(o.g, o.u)}`).join('\n')),
  nosend: () => { st.sent = '-'; save(); render(); }, rescue: () => download(textFile(BAD(), 'datos-danados')),
  export: exportData, import: () => $('file').click(),
};
document.addEventListener('click', e => {
  const c = e.target.closest('[data-close]'); if (c) return $(c.dataset.close).close();
  const t = e.target.closest('[data-tab]'); if (t) { tab = t.dataset.tab; if (tab === 'hoy') date = today(); render(); return scrollTo(0, 0); }
  const a = e.target.closest('[data-act]'); if (a) acts[a.dataset.act](a);
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if ($('scan').open) $('scan').close(); return; }
  // Con una ficha abierta se espera, para no cambiarla de día.
  const t = today(); if (t !== lastToday && !document.querySelector('dialog[open]')) { if (date === lastToday) date = t; if (wdate === lastToday) wdate = t; if (mdate === lastToday) mdate = t; lastToday = t; if (!setup) render(); }
});
addEventListener('storage', e => { if (e.key === KEY && e.newValue) { try { st = L.clean(JSON.parse(e.newValue)); setup = false; document.querySelectorAll('dialog[open]').forEach(d => d.close()); hush(); render(); } catch {} } });
const ro = new ResizeObserver(chart); ro.observe(document.body);
render();
addEventListener('beforeinstallprompt', e => { e.preventDefault(); inst = e; if (!setup && !document.querySelector('dialog[open]')) render(); });
addEventListener('appinstalled', () => { inst = null; if (!setup) render(); });
navigator.storage?.persist?.().catch(() => {});
// La versión nueva se descarga entera y espera. Se usa al pulsar el botón o la próxima vez que se abra la app.
if ('serviceWorker' in navigator) {
  const sw = navigator.serviceWorker, b = $('upd');
  sw.register('sw.js').then(reg => {
    const show = () => { if (reg.waiting && sw.controller) b.hidden = false; };
    show(); reg.addEventListener('updatefound', () => reg.installing?.addEventListener('statechange', show));
    b.onclick = () => { b.disabled = true; reg.waiting ? reg.waiting.postMessage('actualizar') : location.reload(); };
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  }).catch(() => {});
  sw.addEventListener('controllerchange', () => { if (b.disabled) location.reload(); });
}
