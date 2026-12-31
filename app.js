import * as L from './logic.js';
import { BASIC } from './foods.js';

const KEY = 'macros.v1', MEALS = ['Desayuno', 'Comida', 'Merienda', 'Cena'], WD = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const K = n => Math.round(n).toLocaleString('es-ES', { useGrouping: 'always' });
const F = (n, d = 1) => Number(n).toLocaleString('es-ES', { maximumFractionDigits: d });
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const today = () => L.iso(new Date());
const plain = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

let st, tab = 'hoy', date = today(), lastToday = today(), wdate = today(), meal = 0, results = [], pick = null, broken = false, setup = false, mdate = today(), mview = 'dia';
try { const raw = localStorage.getItem(KEY); st = raw ? L.clean(JSON.parse(raw)) : L.defaultState(); setup = !raw; }
catch { st = L.defaultState(); broken = setup = true; }

function save() {
  // Si los datos guardados no se pudieron leer, se aparta una copia antes de escribir encima.
  try {
    if (broken) { const raw = localStorage.getItem(KEY); if (raw) localStorage.setItem(KEY + '.roto', raw); broken = false; }
    localStorage.setItem(KEY, JSON.stringify(st)); return true;
  } catch { toast('No se ha podido guardar. Haz una copia de seguridad.'); return false; }
}
let tt; const toast = m => { $('toast').textContent = m; $('toast').classList.add('on'); clearTimeout(tt); tt = setTimeout(() => $('toast').classList.remove('on'), 2600); };
const open = id => { if (!$(id).open) $(id).showModal(); };
const head = (t, id) => `<div class="dh"><h2>${t}</h2><button data-close="${id}">Cerrar</button></div>`;
function ask(text, yes, label = 'Borrar') {
  $('ask').onclick = null;
  $('ask').innerHTML = `<div class="dc" style="padding-top:20px"><p>${esc(text)}</p><div class="row"><button class="g" data-close="ask">Cancelar</button><button class="g main" id="yes">${label}</button></div></div>`;
  $('yes').onclick = () => { $('ask').close(); yes(); }; open('ask');
}

// ---------- Hoy ----------
const dayName = d => { const n = L.diffDays(today(), d); return n === 0 ? 'Hoy' : n === -1 ? 'Ayer' : n === 1 ? 'Mañana' : L.fmtDate(d, { weekday: 'short', day: 'numeric', month: 'short' }); };
function viewHoy() {
  const p = L.phaseAt(st.plan, date), items = st.days[date] || [], t = L.total(items), left = p.k - t.k;
  const m = (n, v, g) => `<div><b>${F(v, 0)} / ${g}</b><div class="bar"><i style="width:${Math.min(100, v / (g || 1) * 100)}%"></i></div>${n} (g)</div>`;
  const gym = !st.gym.length ? '' : st.gym.includes(L.weekday(date)) ? ', día de gym' : ', sin gym';
  return `<header class="c${p.i % 4}"><div class="pad"><div class="row"><button data-act="prev" aria-label="Día anterior">‹</button><button class="day" data-act="today">${dayName(date)}</button><button data-act="next" aria-label="Día siguiente">›</button></div>
  <div class="num big">${K(Math.abs(left))}</div><div class="cap">${left >= 0 ? 'kcal te quedan' : 'kcal de más'}, llevas ${K(t.k)} de ${K(p.k)}</div>
  <div class="bar" style="margin-top:10px"><i style="width:${Math.min(100, t.k / p.k * 100)}%"></i></div>
  <div class="mac">${m('Proteína', t.p, p.p)}${m('Carbohidratos', t.c, p.c)}${m('Grasa', t.f, p.f)}</div>
  <p style="margin-top:14px;font-size:14px">${p.state === 'before' ? `El plan empieza el ${L.fmtDate(p.a, { day: 'numeric', month: 'long' })}` : esc(p.n)}${gym}</p></div></header>
  <div class="pad">${MEALS.map((n, i) => {
    const e = items.filter(x => x.m === i), y = (st.days[L.addDays(date, -1)] || []).some(x => x.m === i);
    return `<section class="meal"${i ? '' : ' style="border:0;padding-top:0"'}><div class="row"><h2>${n}</h2>${e.length ? `<span class="soft">${K(L.total(e).k)} kcal</span>` : ''}<button data-act="add" data-m="${i}" aria-label="Añadir a ${n}">+</button></div>
    ${e.map(x => `<button class="item" data-act="edit" data-id="${esc(x.id)}"><span>${esc(x.n)}<small>${x.g ? F(x.g) + ' g, ' : ''}P ${F(x.p, 0)}, C ${F(x.c, 0)}, G ${F(x.f, 0)}</small></span><b>${K(x.k)}</b></button>`).join('')}
    ${e.length ? `<button class="link" data-act="savemeal" data-m="${i}">Guardar como comida</button>` : `${st.menu && menuFor(date).dishes.some(x => x.m === i) ? `<button class="link" data-act="menuadd" data-date="${date}" data-m="${i}">Apuntar el menú</button>` : ''}${y ? `<button class="link" data-act="copy" data-m="${i}">Repetir lo de ${date === today() ? 'ayer' : 'el día anterior'}</button>` : ''}`}</section>`;
  }).join('')}${backupDue() ? '<p class="warn">Llevas más de dos semanas sin copia de seguridad. Hazla en Plan.</p>' : ''}</div>`;
}
const backupDue = () => { const d = Object.keys(st.days).concat(Object.keys(st.weights)).sort()[0]; return d && L.diffDays(st.backup || d, today()) > 14; };
const addEntries = a => { (st.days[date] ??= []).push(...a.map(e => ({ ...e, id: uid() }))); return save(); };

// ---------- Añadir ----------
const known = () => { const own = Object.values(st.foods).sort((a, b) => (b.u || '').localeCompare(a.u || '')); const ids = new Set(own.map(f => f.id)); return [...own, ...BASIC.filter(f => !ids.has(f.id))]; };
const foodRow = (f, src) => `<button class="item" data-act="pick" data-src="${src}" data-id="${esc(f.id)}"><span>${esc(f.n)}<small>${f.b ? esc(f.b) + ', ' : ''}${f.missing ? 'ficha incompleta' : `P ${F(f.p)}, C ${F(f.c)}, G ${F(f.f)} por 100 g`}</small></span><b>${f.missing ? '' : K(f.k)}</b></button>`;
function openAdd(m) {
  const h = new Date().getHours(); meal = m ?? (h < 12 ? 0 : h < 17 ? 1 : h < 20 ? 2 : 3); results = [];
  $('add').innerHTML = `${head('Añadir comida', 'add')}<div class="dc"><label>Para<select id="meal">${MEALS.map((n, i) => `<option value="${i}"${i === meal ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
  <div class="row"><button class="g main" data-act="scan">Escanear código</button><button class="g" data-act="new">Crear a mano</button></div>
  <form id="sf" class="row"><input id="q" type="search" enterkeyhint="search" autocomplete="off" placeholder="Buscar alimento" aria-label="Buscar alimento"><button>Buscar</button></form><div id="list"></div></div>`;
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
    + (results.length ? `<h2 style="margin-top:14px">Open Food Facts</h2>${results.map(f => foodRow(f, 'off')).join('')}` : '')
    + (q ? `<p class="soft" style="margin-top:14px">${esc(note || (results.length ? 'Datos de Open Food Facts (ODbL), hechos por usuarios: compáralos con la etiqueta.' : 'Pulsa Buscar para mirar también en productos de supermercado.'))}</p>` : '');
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
async function lookup(code) {
  const own = st.foods[code]; if (own) return openQty(own);
  toast('Buscando producto…');
  try {
    const j = await getJSON(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${FIELDS}`);
    if (!j?.product || j.status === 0) { toast('No está en la base de datos'); return openForm({ id: code }); }
    const f = { ...L.fromOFF(j.product), id: code };
    if (f.missing) { toast('Faltan datos: complétalos con la etiqueta'); openForm(f); } else openQty(f);
  } catch { toast(navigator.onLine ? 'Open Food Facts no responde' : 'Sin conexión'); openForm({ id: code }); }
}

// ---------- Cantidad ----------
function openQty(f, entry = null) {
  pick = { f, entry }; const g0 = entry?.g || f.s || 100, unit = f.s ? `1 ${f.sn || 'ración'} (${F(f.s)} g)` : '';
  $('qty').innerHTML = `${head(esc(f.n), 'qty')}<form class="dc" id="qf">${L.suspicious(f) ? '<p class="warn">Las kcal no cuadran con los macros. Compáralo con la etiqueta.</p>' : ''}
  <label>Gramos (o ml)<input id="g" inputmode="decimal" autocomplete="off" value="${F(g0)}" style="font-size:22px"></label>
  <div class="chips">${unit ? `<button type="button" data-g="${f.s}">${esc(unit)}</button><button type="button" data-g="${f.s * 2}">2</button><button type="button" data-g="${f.s * 3}">3</button>` : ''}<button type="button" data-g="100">100 g</button><button type="button" data-g="150">150 g</button><button type="button" data-g="200">200 g</button></div>
  <div class="sum" id="sum"></div>
  <div class="row">${entry ? '<button type="button" id="del">Borrar</button>' : '<button type="button" id="fix">Corregir datos</button>'}<button class="g main">${entry ? 'Guardar' : 'Añadir a ' + MEALS[meal].toLowerCase()}</button></div></form>`;
  const g = () => L.num($('g').value), show = () => { const x = L.portion(f, g() || 0); $('sum').innerHTML = [['kcal', K(x.k)], ['Proteína', F(x.p)], ['Carbos', F(x.c)], ['Grasa', F(x.f)]].map(([a, b]) => `<div><b>${b}</b>${a}</div>`).join(''); };
  $('g').oninput = show; $('g').onfocus = e => e.target.select(); show();
  $('qf').onclick = e => { const b = e.target.closest('[data-g]'); if (b) { $('g').value = F(b.dataset.g).replace('.', ''); show(); } };
  if ($('fix')) $('fix').onclick = () => { $('qty').close(); openForm(f); };
  if ($('del')) $('del').onclick = () => { removeEntry(entry.id); $('qty').close(); };
  $('qf').onsubmit = e => {
    e.preventDefault(); const n = g(); if (!(n > 0 && n <= 5000)) return toast('Escribe los gramos');
    const x = L.portion(f, n);
    if (entry) { Object.assign(entry, x, { g: n }); save(); }
    else { const { missing, sn, ...keep } = f; if (!addEntries([{ n: f.n, g: n, m: meal, ...x, per: keep }])) return; st.foods[f.id] = { ...keep, u: today() }; save(); toast('Añadido'); $('add').close(); $('scan').close(); }
    $('qty').close(); render();
  };
  open('qty');
}
const removeEntry = id => { st.days[date] = st.days[date].filter(e => e.id !== id); if (!st.days[date].length) delete st.days[date]; save(); render(); };

// ---------- Crear a mano ----------
function openForm(f = {}) {
  const v = k => f[k] || f[k] === 0 && !f.missing ? F(f[k]).replace('.', '') : '', code = /^\d{6,14}$/.test(f.id || '');
  $('form').innerHTML = `${head(f.n ? 'Corregir alimento' : 'Crear alimento', 'form')}<form class="dc" id="ff">${code ? `<p class="soft">Código ${esc(f.id)}. Se guardará para la próxima vez.</p>` : ''}
  <label>Nombre<input id="fn" maxlength="90" required value="${esc(f.n || '')}"></label>
  ${f.id ? '' : '<label>Los valores son<select id="fb"><option value="100">Por 100 g</option><option value="1">Del plato entero (comer fuera)</option></select></label>'}
  <div class="two">${[['k', 'Kcal'], ['p', 'Proteína (g)'], ['c', 'Carbohidratos (g)'], ['f', 'Grasa (g)']].map(([k, n]) => `<label>${n}<input id="f${k}_" inputmode="decimal" required value="${v(k)}"></label>`).join('')}</div>
  <button class="main">Continuar</button></form>`;
  $('ff').onsubmit = e => {
    e.preventDefault(); const x = { k: L.num($('fk_').value), p: L.num($('fp_').value), c: L.num($('fc_').value), f: L.num($('ff_').value) }, whole = $('fb')?.value === '1', n = $('fn').value.trim();
    if (!n || Object.values(x).some(a => !(a >= 0)) || x.k > (whole ? 6000 : 902) || !whole && x.p + x.c + x.f > 101) return toast('Revisa los valores: hay alguno que no puede ser');
    $('form').close();
    if (whole) { if (addEntries([{ n, g: 0, m: meal, ...x, k: Math.round(x.k), per: null }])) toast('Añadido'); $('add').close(); return render(); }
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
  return `<header class="c${p.i % 4}"><div class="pad"><div class="num big">${m ? F(m) : '–'}</div><div class="cap">kg de media esta semana, meta ${F(L.goalWeight(st.plan, t))}</div></div></header><div class="pad stack">
  <form id="wf" class="stack"><div class="two"><label>Día<input id="wd" type="date" max="${t}" value="${wdate}"></label><label>Peso (kg)<input id="wk" inputmode="decimal" autocomplete="off" value="${st.weights[wdate] ? F(st.weights[wdate]) : ''}"></label></div><button class="main">Guardar peso</button></form>
  <div><h2>Qué hacer</h2><p style="margin-top:6px">${esc(a.t)}</p>${a.d ? `<button class="main" style="margin-top:10px" data-act="adjust" data-d="${a.d}">${a.d > 0 ? 'Añadir' : 'Quitar'} ${Math.abs(a.d)} kcal</button>` : ''}
  <p class="soft" style="margin-top:8px">${e ? `Tu gasto real estimado es de unas ${K(e)} kcal al día.` : 'Tu gasto real se calculará con unas 3 semanas de pesos y comidas.'}</p></div>
  <div><h2>Peso y plan</h2><svg id="chart" role="img" aria-label="Peso apuntado frente al plan"></svg></div>
  <div><h2>Últimos pesos</h2>${list.map(d => `<div class="row"><span class="g">${L.fmtDate(d, { weekday: 'short', day: 'numeric', month: 'short' })}</span><b>${F(st.weights[d])} kg</b><button class="link" data-act="delw" data-id="${d}" aria-label="Borrar el peso del ${d}">Borrar</button></div>`).join('') || '<p class="soft">Todavía no hay ninguno. Pésate 3-4 mañanas por semana, en ayunas.</p>'}</div></div>`;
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
// Está apuntado si ese día y en esa comida ya están todos los alimentos del plato.
const logged = (d, x) => { const ids = new Set((st.days[d] || []).filter(e => e.m === x.m).map(e => e.per?.id)); return x.items.every(i => ids.has(i.food.id)); };
const shopFrom = () => st.shop.from && L.diffDays(st.shop.from, today()) < 7 ? st.shop.from : today();
const share = text => navigator.share ? navigator.share({ text }).catch(() => {}) : copy(text, 'Copiado. Pégalo en WhatsApp.');
const copy = (text, ok) => navigator.clipboard.writeText(text).then(() => toast(ok), () => toast('No se ha podido copiar'));
function viewMenu() {
  const top = `<div class="pad stack" style="padding-top:calc(20px + env(safe-area-inset-top))"><h1 style="font-size:36px">${st.menu ? esc(st.menu.n) : 'Menú semanal'}</h1>`;
  if (!st.menu) return `${top}<p>Carga un menú y la app calcula cuánto te toca de cada cosa según tu plan. Si coméis varios lo mismo, también lo que hay que cocinar y comprar.</p>
    <button class="main" data-act="paste">Cargar un menú</button><button data-act="prompt">Copiar instrucciones para el chat</button><p class="soft">Pega esas instrucciones en el chat donde tienes el menú y te lo dará en el formato que lee la app.</p></div>`;
  const tabs = `<div class="wd">${[['dia', 'Mi día'], ['cocinar', 'Cocinar'], ['compra', 'Compra']].map(([k, n]) => `<button data-act="mview" data-v="${k}" aria-pressed="${mview === k}">${n}</button>`).join('')}</div>`;
  const nav = `<div class="row"><button data-act="mprev" aria-label="Día anterior">‹</button><button class="g" data-act="mtoday" style="flex:1">${dayName(mdate)}${Math.abs(L.diffDays(today(), mdate)) < 2 ? ', ' + L.fmtDate(mdate, { weekday: 'long' }) : ''}</button><button data-act="mnext" aria-label="Día siguiente">›</button></div>`;
  return top + tabs + (mview === 'compra' ? viewShop() : nav + (mview === 'cocinar' ? viewCook() : viewMine())) + (mview === 'dia' ? '' : viewPeople())
    + `<div class="chips"><button data-act="sharemenu">Compartir menú</button><button data-act="paste">Cargar otro</button><button data-act="prompt">Instrucciones para el chat</button><button data-act="delmenu">Quitar</button></div></div>`;
}
function viewMine() {
  const r = menuFor(mdate);
  return `<div><p><b>${K(r.total.k)} kcal</b> de ${K(r.goal.k)}. Proteína ${F(r.total.p, 0)} de ${r.goal.p} g.</p><p class="soft">Las cantidades cuadran en la media de la semana, así que cada día varía un poco.</p></div>
  ${r.fit.ok ? '' : `<p class="warn">Este menú no llega a encajar con tu plan: la media sale a ${K(r.fit.avg.k)} kcal y ${F(r.fit.avg.p, 0)} g de proteína, y tu plan pide ${K(r.goal.k)} y ${r.goal.p}.</p>`}
  <div>${r.dishes.map((x, i) => `<section class="meal"><div class="row"><h2>${MEALS[x.m]}</h2><span class="soft">${K(x.total.k)} kcal, P ${F(x.total.p, 0)}</span></div><p>${esc(x.n)}</p>
  ${x.items.map(it => `<div class="ing"><span>${esc(it.food.n)}</span><b>${qty(it.g, it.u)}</b></div>`).join('')}${x.note ? `<p class="soft">${esc(x.note)}</p>` : ''}
  ${mdate > today() ? '' : logged(mdate, x) ? '<p class="soft">Ya está apuntado.</p>' : `<button style="margin-top:8px" data-act="menuadd" data-date="${mdate}" data-m="${x.m}" data-i="${i}">Apuntar</button>`}</section>`).join('')}</div>`;
}
function viewCook() {
  const all = who().map(p => ({ n: p.n, r: menuFor(mdate, p.plan) }));
  return `<div>${all[0].r.dishes.map((x, i) => `<section class="meal"><h2>${MEALS[x.m]}</h2><p>${esc(x.n)}</p>${x.items.map((it, j) => { const g = all.map(p => p.r.dishes[i].items[j].g); return `<div class="ing"><span>${esc(it.food.n)}${all.length > 1 ? `<small>${all.map((p, k) => `${esc(p.n)} ${it.u ? F(g[k] / it.u) : F(g[k], 0)}`).join(', ')}</small>` : ''}</span><b>${qty(g.reduce((a, b) => a + b, 0), it.u)}</b></div>`; }).join('')}${x.note ? `<p class="soft">${esc(x.note)}</p>` : ''}</section>`).join('')}</div><p class="soft">A la derecha, el total. Pesos en crudo.</p>`;
}
const shopList = () => L.shopping(st.menu, who().map(p => p.plan), shopFrom());
function viewShop() {
  const from = shopFrom(), list = shopList(), ok = new Set(st.shop.from === from ? st.shop.ok : []);
  return `<label>Compra para 7 días desde el<input id="sd" type="date" value="${from}"></label><p class="soft">${who().length === 1 ? 'Solo para ti: añade abajo a los demás para sumar lo suyo.' : `Para ${esc(['ti', ...st.family.map(p => p.n)].join(', ').replace(/, ([^,]*)$/, ' y $1'))}.`} Pesos en crudo y sin contar sal, especias ni salsas.</p>
  <div>${list.map(o => `<label class="ing buy"><input type="checkbox" data-buy="${esc(o.food.id)}"${ok.has(o.food.id) ? ' checked' : ''}><span>${esc(o.food.n)}</span><b>${qty(o.g, o.u)}</b></label>`).join('')}</div>
  <button class="main" data-act="shareshop">Compartir lista</button>`;
}
function viewPeople() {
  return `<div class="stack"><h2>Quién come</h2>${who().map((p, i) => { const g = L.phaseAt(p.plan, today()); return `<div class="row"><span class="g">${esc(p.n)}<br><span class="soft">${K(g.k)} kcal, P ${g.p}, C ${g.c}, G ${g.f}</span></span>${i ? `<button class="link" data-act="delperson" data-i="${i - 1}" aria-label="Quitar a ${esc(p.n)}">Quitar</button>` : ''}</div>`; }).join('')}
  <div class="row"><button class="g" data-act="person">Añadir persona</button><button class="g" data-act="shareme">Compartir mi objetivo</button></div></div>`;
}
function openPaste(title, help) {
  $('form').innerHTML = `${head(title, 'form')}<form class="dc" id="pp"><p>${help}</p><label>Texto<textarea id="pt" rows="6" autocomplete="off" spellcheck="false"></textarea></label><button class="main">Cargar</button><button type="button" id="pb">Abrir un archivo</button><input id="pfile" type="file" accept=".json,.txt,application/json,text/plain" hidden><p class="warn" id="perr" hidden></p></form>`;
  const fail = m => { $('perr').textContent = m; $('perr').hidden = false; };
  const read = text => { try { const r = L.readShared(text, known()); $('form').close(); receive(r); } catch (e) { fail(e.message); } };
  $('pp').onsubmit = e => { e.preventDefault(); read($('pt').value); }; $('pb').onclick = () => $('pfile').click();
  $('pfile').onchange = async e => { const f = e.target.files[0]; if (f) read(await f.text()); }; open('form');
}
function gotMenu({ menu, empty }) {
  const go = () => { st.menu = menu; st.shop = { from: '', ok: [] }; if (!save()) return; tab = 'menu'; mview = 'dia'; mdate = today(); render(); scrollTo(0, 0); toast(empty.length ? 'Menú cargado, pero hay días sin platos' : 'Menú cargado'); };
  st.menu ? ask(`«${menu.n}» sustituirá al menú que tienes ahora. Lo que ya has apuntado no cambia.`, go, 'Sustituir') : go();
}
function addPerson(p) {
  const i = st.family.findIndex(x => x.n.toLowerCase() === p.n.toLowerCase()); if (i < 0 && st.family.length >= 8) return toast('Ya hay demasiadas personas');
  i < 0 ? st.family.push(p) : st.family[i] = p; save(); render(); toast(i < 0 ? `${p.n}: añadido` : `${p.n}: actualizado`);
}
function openPerson() {
  const I = [['k', 'Kcal al día'], ['p', 'Proteína (g)'], ['c', 'Carbohidratos (g)'], ['f', 'Grasa (g)']];
  $('form').innerHTML = `${head('Añadir persona', 'form')}<div class="dc"><p>Lo mejor es que use la app en su móvil, pulse <b>Compartir mi objetivo</b> en Menú y te lo mande. Así también cambiará sola de fase.</p><button class="main" id="pg">Pegar su objetivo</button><h2>O escribirlo a mano</h2>
  <form id="hf" class="stack"><label>Nombre<input id="hn" maxlength="20" required autocomplete="off"></label><div class="two">${I.map(([k, n]) => `<label>${n}<input id="hv${k}" inputmode="numeric" required autocomplete="off"></label>`).join('')}</div><button>Añadir</button></form></div>`;
  $('pg').onclick = () => openPaste('Pegar objetivo', 'Pega el texto que te ha mandado.');
  $('hf').onsubmit = e => {
    e.preventDefault(); const n = $('hn').value.trim(), x = Object.fromEntries(I.map(([k]) => [k, Math.round(kcal($('hv' + k).value))]));
    if (!n || Object.values(x).some(v => !(v > 0)) || x.k > 6000 || Math.abs(4 * x.p + 4 * x.c + 9 * x.f - x.k) > x.k * .1) return toast('Revisa los valores: los macros tienen que sumar las kcal');
    if (x.k < 1200) return toast('El mínimo son 1.200 kcal');
    $('form').close(); addPerson({ n, plan: { start: today(), phases: [{ w: 52, ...x }] } });
  };
  open('form');
}
function shareMe() {
  $('form').innerHTML = `${head('Compartir mi objetivo', 'form')}<form class="dc" id="mf"><p>Quien lo reciba podrá calcular tu parte del menú. Lleva tu nombre, tus kcal y macros y las fechas de tus fases, sin tu peso ni lo que comes.</p><label>Tu nombre<input id="mn" maxlength="20" required autocomplete="off" value="${esc(st.name)}"></label><button class="main">Compartir</button></form>`;
  $('mf').onsubmit = e => { e.preventDefault(); const n = $('mn').value.trim(); if (!n) return; st.name = n; save(); $('form').close(); share(L.sharePerson(n, st.plan)); }; open('form');
}
function addMenuMeal(d, m, i) {
  const r = menuFor(d).dishes, list = i === undefined ? r.filter(x => x.m === m) : [r[i]];
  const own = x => ({ id: x.id, n: x.n, b: x.b, k: x.k, p: x.p, c: x.c, f: x.f, s: x.s });
  (st.days[d] ??= []).push(...list.flatMap(x => x.items.map(it => ({ id: uid(), n: it.food.n, g: it.g, m: x.m, k: it.k, p: it.p, c: it.c, f: it.f, per: own(it.food) })))); if (save()) toast('Apuntado'); render();
}

// ---------- Cuestionario inicial ----------
const FILE = '<input id="file" type="file" accept=".json,application/json" hidden>';
function viewStart() {
  const x = st.profile || {}, t = today(), w = L.weekMean(st.weights, t) || x.w, v = n => n ? F(n) : '', first = broken || !st.profile && !localStorage.getItem(KEY);
  const start = !first && st.plan.start > t ? st.plan.start : t, real = L.expenditure(st, t);
  const sel = (id, label, opts, cur) => `<label id="l${id}">${label}<select id="${id}" required><option value="">Elige</option>${opts.map(([k, n]) => `<option value="${k}"${k === String(cur) ? ' selected' : ''}>${n}</option>`).join('')}</select></label>`;
  const day = (id, label, val, req) => `<label>${label}<input id="${id}" type="date" min="${t}" value="${val}"${req ? ' required' : ''}></label>`;
  const inp = (id, label, val, mode = 'decimal') => `<label id="l${id}">${label}<input id="${id}" inputmode="${mode}" autocomplete="off" required value="${val}"></label>`;
  return `<div class="pad stack" style="padding-top:calc(20px + env(safe-area-inset-top))"><h1 style="font-size:36px">${first ? 'Tu plan' : 'Plan nuevo'}</h1>
  <p>${first ? 'Con estos datos te propongo unas calorías y un plan. Luego puedes cambiarlo todo.' : 'Sustituirá las fases que tienes ahora. Tus comidas y pesos no se tocan.'}</p>
  <form id="uf" class="stack"><div class="two">${sel('us', 'Sexo (para la fórmula)', [['m', 'Mujer'], ['h', 'Hombre']], x.sex)}${inp('ua', 'Edad', v(x.age), 'numeric')}${inp('uh', 'Altura (cm)', v(x.h))}${inp('uw', 'Peso (kg)', v(w))}</div>
  ${sel('ut', 'Movimiento diario, sin contar el ejercicio', [['0', 'Poco: sentado casi todo el día'], ['1', 'Algo: 5.000-8.000 pasos'], ['2', 'Bastante: de pie o más de 8.000 pasos'], ['3', 'Mucho: trabajo físico']], x.move)}
  <div class="two">${sel('ud', 'Días de ejercicio por semana', [0, 1, 2, 3, 4, 5, 6, 7].map(n => [String(n), n || 'Ninguno']), x.days)}${inp('ur', 'Horas cada día (1,5 = hora y media)', v(x.hours))}</div>
  ${sel('ui', 'Tipo de ejercicio', [['0', 'Suave: caminar, yoga'], ['1', 'Medio: pesas, bici tranquila'], ['2', 'Intenso: correr, fútbol, HIIT']], x.days ? x.effort : '')}
  ${sel('ug', 'Objetivo', [['perder', 'Perder peso'], ['mantener', 'Mantener y controlar lo que como'], ['ganar', 'Ganar peso']], x.goal)}
  ${inp('uo', 'Peso objetivo (kg)', x.goal === 'mantener' ? '' : v(x.target))}
  <div class="two">${day('u1', 'Empieza el', start, true)}${day('u2', 'Acaba el (opcional)', x.end > start ? x.end : '')}</div>
  <p class="soft">Si no pones fecha final, te propongo una a buen ritmo.</p>
  <label>Kcal para mantenerte, si las sabes (opcional)<input id="um" inputmode="numeric" autocomplete="off" value="${real || x.maint || ''}"></label>
  <p class="soft">${real ? 'Es tu gasto real, calculado con tus pesos y comidas. Es más fiable que la fórmula.' : 'Si lo dejas vacío, se estima con lo de arriba.'}</p>
  <p class="soft">Son estimaciones para adultos, no una valoración médica. No uses este cálculo si estás embarazada, das el pecho o has tenido un trastorno alimentario. Si tomas medicación o tienes diabetes, problemas de tiroides o de riñón, pregunta antes a tu médico.</p>
  <button class="main">Ver mi plan</button></form>
  ${first ? '<button data-act="import">Ya tengo una copia de seguridad</button>' + FILE : '<button data-act="cancelsetup">Cancelar</button>'}
  <p class="soft">Tus datos se quedan en este móvil.</p></div>`;
}
const kcal = s => { const t = s.trim(); return t ? L.num(t.replace(/\.(?=\d{3}$)/, '')) : 0; }; // admite 2.300
function bindStart() {
  const show = (id, yes) => { $('l' + id).hidden = !yes; $(id).required = yes; };
  const sync = () => { show('uo', $('ug').value !== 'mantener'); const some = $('ud').value !== '0'; show('ur', some); show('ui', some); };
  $('ug').onchange = $('ud').onchange = sync; sync();
  $('uf').onsubmit = e => {
    e.preventDefault(); const n = id => L.num($(id).value), g = $('ug').value, w = Math.round(n('uw') * 10) / 10, days = Number($('ud').value);
    const x = { sex: $('us').value, age: Math.floor(n('ua')), h: n('uh'), w, goal: g, target: g === 'mantener' ? w : Math.round(n('uo') * 10) / 10, end: $('u2').value,
      move: Number($('ut').value), days, hours: days ? n('ur') : 0, effort: days ? Number($('ui').value) : 0, maint: Math.round(kcal($('um').value)) };
    const start = $('u1').value, bad = L.checkProfile(x) || L.checkDates(start, x.end, today()); if (bad) return toast(bad);
    propose(x, start);
  };
}
// Enseña los ritmos posibles y lo realista que es cada uno.
function propose(x, start) {
  const r = L.review(x, start, x.end), D = d => L.fmtDate(d, { day: 'numeric', month: 'short', year: 'numeric' }), kg = n => F(n) + ' kg', up = x.goal === 'ganar', h = L.training(x), opts = [];
  const use = o => { $('ask').close(); st.profile = { ...x, target: o.target, end: o.end }; st.plan = o.plan; if (!save()) return; setup = false; tab = 'plan'; render(); scrollTo(0, 0); };
  const burn = `<p>Tu gasto ${x.maint ? 'es de' : 'estimado es de'} unas ${K(Math.round(L.burn(x) / 10) * 10)} kcal al día${!x.maint && h ? `, contando ${F(h)} h de ejercicio por semana` : ''}.</p>`;
  const card = (name, o) => `<button class="opt${o.best ? ' best' : ''}" data-opt="${opts.push(o) - 1}"${o.plan ? '' : ' disabled'}><span class="row"><b class="g">${name}${o.best ? ' (recomendado)' : ''}</b><span>${o.label} <i aria-hidden="true">${'●'.repeat(o.score) + '○'.repeat(3 - o.score)}</i></span></span>
    <span>${up ? '+' : '−'}${K(o.delta)} kcal al día, ${F(o.rate, 2)} kg por semana</span><span>${o.plan ? `Empiezas con ${K(o.plan.phases[0].k)} kcal y llegas a` : 'Para llegar a'} ${kg(o.target)} el ${D(o.end)}</span><small>${o.why}</small></button>`;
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
  return `<div class="pad stack" style="padding-top:calc(20px + env(safe-area-inset-top))"><h1 style="font-size:36px">Plan</h1><div>${s.map((p, i) => `<section class="ph c${i % 4}"><div class="row"><div class="g"><h2>${esc(p.n)}${now.i === i && now.state === 'on' ? ' (ahora)' : ''}</h2>${D(p.a)} – ${D(p.b)}, ${p.from === p.to ? 'mantener' : F(p.from) + ' → ' + F(p.to) + ' kg'}<br>${K(p.k)} kcal: P ${p.p}, C ${p.c}, G ${p.f}</div><button data-act="phase" data-i="${i}">Editar</button></div></section>`).join('')}
  <div class="row">${s.length < 12 ? '<button class="g" data-act="addphase">Añadir fase</button>' : ''}<button class="g" data-act="setup">Calcular plan nuevo</button></div>
  <p class="soft" style="margin-top:8px">Tu mínimo es de ${K(L.limits(st.profile).min)} kcal: la app no te deja bajar de ahí.</p></div>
  <label>Primer día del plan<input id="ps" type="date" value="${st.plan.start}"></label>
  <div><p class="soft" style="margin-bottom:6px">Días de gym</p><div class="wd">${WD.map((x, i) => `<button data-act="gym" data-i="${i}" aria-pressed="${st.gym.includes(i)}">${x}</button>`).join('')}</div></div>
  <div class="stack"><h2>Copia de seguridad</h2><p class="soft">Todo está solo en este móvil. Si borras los datos de Chrome, se pierde. ${st.backup ? 'Última copia: ' + D(st.backup) + '.' : 'Aún no has hecho ninguna.'}</p><div class="row"><button class="g main" data-act="export">Guardar copia</button><button class="g" data-act="import">Restaurar</button></div>${FILE}</div>
  <p class="soft">Estimaciones, no una valoración médica. Si te mareas, estás agotado o la comida te agobia, para y consúltalo. Productos: Open Food Facts, licencia ODbL.</p></div>`;
}
function openPhase(i) {
  const p = st.plan.phases[i], I = [['w', 'Semanas'], ['k', 'Kcal'], ['p', 'Proteína (g)'], ['c', 'Carbohidratos (g)'], ['f', 'Grasa (g)'], ['from', 'Peso inicial (kg)'], ['to', 'Peso final (kg)']];
  $('form').innerHTML = `${head(esc(p.n), 'form')}<form class="dc" id="pf"><label>Nombre<input id="xn" maxlength="20" required value="${esc(p.n)}"></label><div class="two">${I.map(([k, n]) => `<label>${n}<input id="x${k}" inputmode="decimal" required value="${String(p[k]).replace('.', ',')}"></label>`).join('')}</div><p class="soft" id="pe"></p><p class="warn" id="pw" hidden></p><div class="row">${st.plan.phases.length > 1 ? '<button type="button" id="pd">Borrar fase</button>' : ''}<button class="g main">Guardar</button></div></form>`;
  if ($('pd')) $('pd').onclick = () => ask(`¿Borrar la fase «${p.n}»? Las siguientes se adelantan.`, () => { st.plan.phases.splice(i, 1); save(); $('form').close(); render(); });
  const get = () => Object.fromEntries(I.map(([k]) => [k, L.num($('x' + k).value)])), chk = () => { const x = get(), e = 4 * x.p + 4 * x.c + 9 * x.f; const w = L.phaseWarn(x); $('pe').textContent = e ? `Los macros suman ${K(e)} kcal.` : ''; $('pw').textContent = w; $('pw').hidden = !w; };
  $('pf').oninput = chk; chk();
  $('pf').onsubmit = e => {
    e.preventDefault(); const x = get(), min = L.limits(st.profile).min, n = $('xn').value.trim(); x.w = Math.round(x.w);
    if (!n) return toast('Ponle un nombre a la fase');
    if (Object.values(x).some(v => !(v >= 0)) || x.w < 1 || x.w > 52 || x.k > 6000 || x.from < 40 || x.to < 40 || x.from > 250 || x.to > 250) return toast('Revisa los valores');
    if (x.k < min) return toast(`El mínimo es ${K(min)} kcal: es más o menos lo que gastas en reposo`);
    Object.assign(p, x, { n }); save(); $('form').close(); render();
  };
  open('form');
}
function exportData() {
  st.backup = today(); save();
  const u = URL.createObjectURL(new Blob([JSON.stringify(st)], { type: 'application/json' })), a = document.createElement('a');
  a.href = u; a.download = `macros-${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); render(); toast('Copia en Descargas. Súbela a Drive.');
}
async function importData(file) {
  try { const r = L.readShared(await file.text(), known()); if (setup && !r.backup) return toast('Primero rellena tus datos. Eso se carga luego en Menú.'); receive(r); }
  catch (e) { toast(e.message); }
}
// Un menú, un objetivo o una copia se pueden cargar desde cualquier sitio: cada uno va adonde toca.
const receive = r => r.backup ? askRestore(r.backup) : r.person ? addPerson(r.person) : gotMenu(r);
function askRestore(x) {
  const has = s => `${Object.keys(s.days).length} días de comidas y ${Object.keys(s.weights).length} pesos`;
  ask(`Es una copia completa: trae un plan${x.menu ? ', un menú' : ''}, ${has(x)}. Sustituirá todo lo de este móvil, donde ahora hay ${has(st)}.`, () => { st = x; setup = false; save(); render(); toast('Copia restaurada'); }, 'Restaurar');
}

// ---------- Eventos ----------
function render() {
  $('tabs').hidden = setup;
  $('view').innerHTML = setup ? viewStart() : tab === 'hoy' ? viewHoy() : tab === 'peso' ? viewPeso() : tab === 'menu' ? viewMenu() : viewPlan();
  document.querySelectorAll('[data-tab]').forEach(b => b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  const i = L.phaseAt(st.plan, tab === 'hoy' ? date : today()).i % 4; document.querySelector('meta[name=theme-color]').content = ['#c8202f', '#f6c21c', '#1d4ed8', '#0b7a43'][i];
  if ($('file')) $('file').onchange = e => { if (e.target.files[0]) importData(e.target.files[0]); e.target.value = ''; };
  if (setup) return bindStart();
  if (tab === 'peso') {
    chart(); $('wd').onchange = e => { if (L.isDate(e.target.value)) { wdate = e.target.value; $('wk').value = st.weights[wdate] ? F(st.weights[wdate]) : ''; } };
    $('wf').onsubmit = e => { e.preventDefault(); const k = Math.round(L.num($('wk').value) * 10) / 10; if (!L.isDate($('wd').value) || $('wd').value > today() || !(k >= 40 && k <= 250)) return toast('Escribe un peso, por ejemplo 70,5'); st.weights[$('wd').value] = k; wdate = today(); if (save()) toast('Peso guardado'); render(); };
  }
  if ($('sd')) $('sd').onchange = e => { if (L.isDate(e.target.value)) { st.shop = { from: e.target.value, ok: [] }; save(); render(); } };
  document.querySelectorAll('[data-buy]').forEach(c => { c.onchange = () => { const from = shopFrom(), ok = new Set(st.shop.from === from ? st.shop.ok : []); c.checked ? ok.add(c.dataset.buy) : ok.delete(c.dataset.buy); st.shop = { from, ok: [...ok] }; save(); }; });
  if (tab === 'plan') { $('ps').onchange = e => { if (L.isDate(e.target.value)) { st.plan.start = e.target.value; save(); render(); } }; }
}
const acts = {
  prev: () => { date = L.addDays(date, -1); render(); }, next: () => { date = L.addDays(date, 1); render(); }, today: () => { date = today(); render(); },
  add: b => { if (tab !== 'hoy') { tab = 'hoy'; date = today(); render(); } openAdd(b.dataset.m === undefined ? undefined : +b.dataset.m); },
  scan: openScan, new: () => openForm(),
  pick: b => { const f = (b.dataset.src === 'off' ? results : known()).find(x => x.id === b.dataset.id); if (f) f.missing ? openForm(f) : openQty(f.sn ? f : { ...f, sn: BASIC.find(x => x.id === f.id)?.sn }); },
  edit: b => { const e = st.days[date].find(x => x.id === b.dataset.id); if (e.per) { meal = e.m; openQty(e.per, e); } else ask(`¿Borrar «${e.n}»?`, () => removeEntry(e.id)); },
  copy: b => { addEntries((st.days[L.addDays(date, -1)] || []).filter(e => e.m === +b.dataset.m)); render(); },
  savemeal: b => {
    const items = st.days[date].filter(e => e.m === +b.dataset.m);
    $('form').innerHTML = `${head('Guardar comida', 'form')}<form class="dc" id="mf"><label>Nombre<input id="mn" maxlength="60" required value="${esc(items.map(e => e.n.replace(/ \(.*/, '')).slice(0, 2).join(' y ').slice(0, 60))}"></label><button class="main">Guardar</button></form>`;
    $('mf').onsubmit = e => { e.preventDefault(); const n = $('mn').value.trim(); if (!n) return; st.meals.unshift({ id: uid(), n, items: structuredClone(items) }); save(); $('form').close(); toast('La tienes en + Comida'); }; open('form');
  },
  usemeal: b => { const m = st.meals.find(x => x.id === b.dataset.id); addEntries(structuredClone(m.items).map(e => ({ ...e, m: meal }))); $('add').close(); render(); toast('Añadido'); },
  delmeal: b => ask('¿Borrar esta comida guardada?', () => { st.meals = st.meals.filter(m => m.id !== b.dataset.id); save(); list(); }),
  delw: b => ask('¿Borrar este peso?', () => { delete st.weights[b.dataset.id]; save(); render(); }),
  adjust: b => { L.adjust(st, today(), +b.dataset.d); save(); render(); toast('Objetivo actualizado'); },
  setup: () => { setup = true; render(); scrollTo(0, 0); }, cancelsetup: () => { setup = false; render(); },
  addphase: () => { const l = st.plan.phases.at(-1); st.plan.phases.push({ ...l, n: 'Fase nueva', from: l.to, w: 4, adj: '' }); save(); render(); openPhase(st.plan.phases.length - 1); },
  phase: b => openPhase(+b.dataset.i), gym: b => { const i = +b.dataset.i; st.gym = st.gym.includes(i) ? st.gym.filter(x => x !== i) : [...st.gym, i].sort(); save(); render(); },
  mview: b => { mview = b.dataset.v; render(); }, mprev: () => { mdate = L.addDays(mdate, -1); render(); }, mnext: () => { mdate = L.addDays(mdate, 1); render(); }, mtoday: () => { mdate = today(); render(); },
  paste: () => openPaste('Cargar menú', 'Pega el texto que te ha dado el chat o te han mandado, o abre el archivo.'), prompt: () => copy(L.menuPrompt(BASIC), 'Copiado. Pégalo en el chat.'),
  menuadd: b => addMenuMeal(b.dataset.date, +b.dataset.m, b.dataset.i === undefined ? undefined : +b.dataset.i),
  sharemenu: () => share(L.shareMenu(st.menu)), delmenu: () => ask('¿Quitar el menú? Lo que ya has apuntado no cambia.', () => { st.menu = null; save(); render(); }, 'Quitar'),
  person: openPerson, shareme: shareMe, delperson: b => ask(`¿Quitar a ${st.family[+b.dataset.i].n}?`, () => { st.family.splice(+b.dataset.i, 1); save(); render(); }, 'Quitar'),
  shareshop: () => share(`Compra desde el ${L.fmtDate(shopFrom(), { day: 'numeric', month: 'long' })}\n` + shopList().map(o => `- ${o.food.n}: ${qty(o.g, o.u)}`).join('\n')),
  export: exportData, import: () => $('file').click(),
};
document.addEventListener('click', e => {
  const c = e.target.closest('[data-close]'); if (c) return $(c.dataset.close).close();
  const t = e.target.closest('[data-tab]'); if (t) { tab = t.dataset.tab; render(); return scrollTo(0, 0); }
  const a = e.target.closest('[data-act]'); if (a) acts[a.dataset.act](a);
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if ($('scan').open) $('scan').close(); return; }
  const t = today(); if (t !== lastToday) { if (date === lastToday) date = t; if (wdate === lastToday) wdate = t; if (mdate === lastToday) mdate = t; lastToday = t; if (!setup && !document.querySelector('dialog[open]')) render(); }
});
addEventListener('storage', e => { if (e.key === KEY && e.newValue) { try { st = L.clean(JSON.parse(e.newValue)); setup = false; render(); } catch {} } });
const ro = new ResizeObserver(chart); ro.observe(document.body);
render(); if (broken) toast('No se pudieron leer tus datos. Restaura una copia si la tienes.');
navigator.storage?.persist?.().catch(() => {});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
