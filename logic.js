// Lógica pura: sin DOM ni almacenamiento, para poder probarla con `node --test`.
// Mínimos para datos sin perfil (anteriores al cuestionario). Con perfil se calculan en limits().
export const MIN_KCAL = 1800;   // no se puede fijar un objetivo por debajo
export const MIN_CUT = 2000;    // la app no propone recortar por debajo
const KCAL_KG = 7700;
const r1 = x => Math.round(x * 10) / 10;

const toDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return iso(d); };
export const diffDays = (a, b) => Math.round((toDate(b) - toDate(a)) / 864e5);
export const weekday = s => (toDate(s).getDay() + 6) % 7; // 0 = lunes
export const fmtDate = (s, o) => toDate(s).toLocaleDateString('es-ES', o);
export const isDate = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && iso(toDate(s)) === s;
export const num = v => { const n = parseFloat(String(v ?? '').trim().replace(',', '.')); return Number.isFinite(n) ? n : NaN; };

// Números escritos por una persona: «2.300» son miles y «82.6» u «82,6», decimales. num() es para Open Food Facts, donde el punto siempre es decimal.
export const parseES = v => {
  let s = String(v ?? '').replace(/\s/g, ''); if (/^[1-9]\d{0,2}(\.\d{3})+(,\d*)?$/.test(s)) s = s.replace(/\./g, '');
  s = s.replace(',', '.'); return /^(\d+(\.\d*)?|\.\d+)$/.test(s) ? Number(s) : NaN;
};

// Plan neutro: solo se usa hasta que se rellena el cuestionario o se restaura una copia.
export const defaultState = () => ({
  v: 1, profile: null,
  plan: { start: '2026-01-05', phases: [{ n: 'Mantener', w: 26, from: 70, to: 70, k: 2000, p: 110, c: 250, f: 62, adj: '' }] },
  gym: [],
  days: {}, weights: {}, foods: {}, meals: [], backup: '',
  name: '', menu: null, family: [], shop: { from: '', ok: [] }, tips: false, sent: '', // tips: primeros pasos ocultados; sent: huella del plan enviado a quien cocina, o '-' si no quiere avisos
});

// ---------- Perfil y plan a medida ----------
// Perfil: { sex: 'm' mujer | 'h' hombre, age, h (cm), w (kg), goal: 'perder' | 'mantener' | 'ganar', target (kg), end (fecha o ''),
//   move: 0-3 (movimiento diario sin ejercicio), days y hours (días de ejercicio y horas cada día), effort: 0-2,
//   maint (kcal para mantenerse si ya se saben, o 0) }
const MOVE = [1.2, 1.3, 1.45, 1.65], MET = [3, 5, 8], GOALS = ['perder', 'mantener', 'ganar'], FLOOR = { m: 1200, h: 1500 };
export const MAX_WEEKS = 78;
const r10 = x => Math.round(x / 10) * 10, up10 = x => Math.ceil(x / 10) * 10, isInt = (v, hi) => Number.isInteger(v) && v >= 0 && v <= hi;
// Gasto en reposo (Mifflin-St Jeor).
export const bmr = (x, w = x.w) => 10 * w + 6.25 * x.h - 5 * x.age + (x.sex === 'h' ? 5 : -161);
export const training = x => x.days * x.hours; // horas por semana
// Gasto diario: reposo y movimiento, más el ejercicio (MET menos 1, que ya cuenta como reposo) repartido en la semana.
export const burn = (x, w = x.w) => x.maint ? x.maint * bmr(x, w) / bmr(x) : bmr(x, w) * MOVE[x.move] + training(x) * (MET[x.effort] - 1) * w / 7;
// Nunca por debajo del gasto en reposo ni de 1200/1500 kcal.
export function limits(x) {
  if (!x) return { min: MIN_KCAL, cut: MIN_CUT };
  const min = Math.max(FLOOR[x.sex], up10(bmr(x)));
  return { min, cut: min + 100 };
}
const validBody = x => ['m', 'h'].includes(x.sex) && GOALS.includes(x.goal) && x.age >= 18 && x.age <= 100 && x.h >= 120 && x.h <= 230 && x.w >= 40 && x.w <= 250 && x.target >= 40 && x.target <= 250;
const validLife = x => isInt(x.move, 3) && isInt(x.days, 7) && x.hours >= 0 && x.hours <= 6 && isInt(x.effort, 2) && x.maint >= 0;
// Devuelve el motivo por el que no se puede hacer un plan, o ''.
export function checkProfile(x) {
  if (x.age < 18) return 'Los cálculos son solo para adultos.';
  if (!validBody(x) || !validLife(x)) return 'Revisa los datos: falta alguno o no puede ser.';
  if (training(x) > 30) return 'Son demasiadas horas de ejercicio por semana. Revísalas.';
  if (x.maint && (x.maint < bmr(x) || x.maint > bmr(x) * 2.5)) return `Las kcal para mantenerte no cuadran: solo en reposo gastas unas ${r10(bmr(x))}. Corrígelas o déjalas vacías.`;
  const low = Math.ceil(18.5 * (x.h / 100) ** 2 * 10) / 10;
  if (x.goal === 'perder') {
    if (x.w <= low) return 'Con tu altura y tu peso no conviene perder más. Elige mantener o ganar.';
    if (x.target >= x.w) return 'Para perder, el peso objetivo tiene que ser menor que el actual.';
    if (x.target < low) return `Para tu altura, el objetivo no debería bajar de ${String(low).replace('.', ',')} kg.`;
  }
  if (x.goal === 'ganar' && x.target <= x.w) return 'Para ganar, el peso objetivo tiene que ser mayor que el actual.';
  return '';
}
const weeksIn = (a, b) => Math.floor((diffDays(a, b) + 1) / 7);
// La fecha final puede ir vacía.
export function checkDates(start, end, today) {
  if (!isDate(start)) return 'Pon la fecha de inicio.';
  if (start < today) return 'La fecha de inicio ya ha pasado.';
  if (diffDays(today, start) > 366) return 'La fecha de inicio está a más de un año.';
  if (!end) return '';
  if (!isDate(end) || end <= start) return 'La fecha final tiene que ser posterior a la de inicio.';
  if (weeksIn(start, end) < 1) return 'El plan tiene que durar al menos una semana.';
  return weeksIn(start, end) > MAX_WEEKS ? 'Como mucho un año y medio. Para más tiempo, haz otro plan al acabar.' : '';
}
// Kg por semana que se pueden perder o ganar. hard = exigente; por encima de eso no es realista.
function pace(x, w, hard) {
  const t = burn(x, w);
  if (x.goal === 'ganar') return Math.min(hard ? 500 : 300, t * (hard ? .2 : .1)) * 7 / KCAL_KG;
  return Math.max(0, Math.min(w * (hard ? .0075 : .005), (t - Math.max(limits(x).min, t * (hard ? .75 : .8))) * 7 / KCAL_KG));
}
// Reparte las semanas en bloques de 16 como mucho, con dos de descanso entre bloques si se pierde peso.
function blocks(x, weeks, target) {
  const lose = x.goal === 'perder', n = Math.ceil((lose ? weeks + 2 : weeks) / 16), active = lose ? weeks - 2 * (n - 1) : weeks, r = (target - x.w) / active;
  let from = x.w;
  return Array.from({ length: n }, (_, i) => { const w = Math.floor(active / n) + (i < active % n ? 1 : 0), b = { w, r, from, to: from + r * w }; from = b.to; return b; });
}
const fits = (x, weeks, target, hard) => blocks(x, weeks, target).every(b => Math.abs(b.r) <= pace(x, b.from, hard) + 1e-9);
function build(x, start, weeks, target) {
  const { min } = limits(x), phases = [], normal = 25 * (x.h / 100) ** 2, trained = x.effort > 0 && training(x) >= 2;
  const add = (n, w, from, to, k) => {
    // La proteína se calcula sin pasar del peso de IMC 25, para no exagerarla con sobrepeso, y sube si se entrena.
    const p = Math.round(Math.min(from, normal) * (from === to ? trained ? 1.7 : 1.4 : trained ? 1.9 : 1.6)), f = Math.round(k * .27 / 9);
    phases.push({ n, w, from, to, k, p, c: Math.max(0, Math.round((k - 4 * p - 9 * f) / 4)), f, adj: '' });
  };
  const keep = (n, w, kg) => add(n, w, kg, kg, Math.max(min, r10(burn(x, kg))));
  if (x.goal === 'mantener') { for (let left = weeks; left > 0; left -= 52) keep('Mantener', Math.min(52, left), x.w); return { start, phases }; }
  const all = blocks(x, weeks, target), name = x.goal === 'perder' ? 'Perder' : 'Ganar'; let from = x.w;
  all.forEach((b, i) => {
    if (i && x.goal === 'perder') keep('Descanso', 2, from);
    const to = i === all.length - 1 ? target : r1(b.to);
    add(i ? `${name} ${i + 1}` : name, b.w, from, to, Math.max(min, r10(burn(x, b.from) + b.r * KCAL_KG / 7))); from = to;
  });
  keep('Mantener', 8, from);
  return { start, phases };
}
// Cómo de realista es llegar a target en n semanas: 3 muy realista, 2 realista o muy lento, 1 exigente, 0 no es realista.
// Es orientativo: compara el ritmo con el peso, el gasto y el mínimo de kcal.
function realism(x, n, target) {
  const lose = x.goal === 'perder', all = blocks(x, n, target), r = Math.abs(all[0].r), { min } = limits(x), v = (score, label, why) => ({ score, label, why });
  if (!fits(x, n, target, true)) return v(0, 'No es realista', !lose ? 'Demasiado rápido: casi todo sería grasa.'
    : all.some(b => burn(x, b.from) - r * KCAL_KG / 7 < min) ? `Tendrías que bajar de tu mínimo de ${min.toLocaleString('es-ES', { useGrouping: 'always' })} kcal.` : 'Demasiado rápido: perderías músculo y es fácil recuperarlo todo.');
  if (!fits(x, n, target)) return v(1, 'Exigente', lose ? r <= pace(x, x.w) ? 'Empieza bien, pero al bajar de peso gastas menos y se hace duro.' : 'Pasarás más hambre y es más fácil dejarlo.' : 'Ganarás más grasa de la necesaria.');
  if (r < .1) return v(2, 'Muy lento', 'Casi no lo notarás en la báscula.');
  if (n > 52) return v(2, 'Realista', 'Suave, pero cuesta mantener un plan de más de un año.');
  return r <= pace(x, x.w) * .7 ? v(3, 'Muy realista', 'Fácil de llevar, aunque tardas más.') : v(2, 'Realista', 'Buen equilibrio entre ritmo y esfuerzo.');
}
// Una opción: kcal de diferencia al día (delta), kg por semana (rate), fecha final, valoración y plan (si score > 0).
function option(x, start, n, target = x.target) {
  const rate = Math.abs(blocks(x, n, target)[0].r), v = realism(x, n, target);
  return { ...v, weeks: n, rate, delta: r10(rate * KCAL_KG / 7), target, end: addDays(start, n * 7 - 1), plan: v.score ? build(x, start, n, target) : null };
}
// Opción para un déficit (o superávit) de unas d kcal al día; null si no cabe en MAX_WEEKS.
export function byDelta(x, start, d) {
  for (let n = 1; n <= MAX_WEEKS; n++) if (Math.abs(blocks(x, n, x.target)[0].r) * KCAL_KG / 7 <= d + 5) return option(x, start, n);
  return null;
}
const TIERS = { perder: [['Suave', .1], ['Moderado', .15], ['Fuerte', .2], ['Muy fuerte', .25]], ganar: [['Suave', .05], ['Moderado', .1], ['Fuerte', .15], ['Muy fuerte', .2]] };
// Con end = '' no hay fecha pedida. kind: 'mantener', 'margen' (no se puede recortar) u 'opciones', con:
//   mine: el objetivo en la fecha pedida; reach: hasta dónde se llega bien en esa fecha si mine no es realista; list: ritmos, de suave a fuerte.
export function review(x, start, end) {
  const weeks = end ? weeksIn(start, end) : 0, still = n => ({ plan: build({ ...x, goal: 'mantener' }, start, n), target: x.w, end: addDays(start, n * 7 - 1) });
  if (x.goal === 'mantener') return { kind: 'mantener', ...still(weeks || 26) };
  if (x.goal === 'perder' && pace(x, x.w) < .1) return { kind: 'margen', ...still(weeks || 8) };
  const near = n => { const s = Math.sign(x.w - x.target); for (let t = x.target; (x.w - t) * s >= .3; t = r1(t + s * .1)) if (fits(x, n, t)) return option(x, start, n, t); return null; };
  const list = TIERS[x.goal].map(([name, pct]) => ({ name, o: byDelta(x, start, burn(x) * pct) })).filter(q => q.o).map(q => ({ name: q.name, ...q.o })).filter((q, i, a) => !i || q.weeks !== a[i - 1].weeks);
  const good = list.filter(q => q.score > 1).at(-1); if (good) good.best = true;
  const mine = weeks ? option(x, start, weeks) : null;
  return { kind: 'opciones', mine, list, reach: mine ? mine.score ? null : near(weeks) : list.some(q => q.score) ? null : near(MAX_WEEKS) };
}
// Aviso al editar una fase a mano con un ritmo que no es realista, o ''.
export function phaseWarn(p) {
  const d = Math.abs(p.from - p.to), up = p.to > p.from, r = d / p.w, max = up ? .45 : p.from * .0075;
  if (!(p.w > 0) || !(r - .1 / p.w > max)) return ''; // .1 kg de margen por el redondeo
  return `${up ? 'Ganar' : 'Perder'} ${r.toFixed(1).replace('.', ',')} kg por semana no es realista. Para ese cambio harían falta unas ${Math.ceil(d / (up ? .27 : p.from * .005))} semanas.`;
}

export function spans(plan) {
  let a = plan.start;
  return plan.phases.map(p => { const b = addDays(a, p.w * 7 - 1), r = { ...p, a, b }; a = addDays(b, 1); return r; });
}
// Antes de empezar usa la primera fase; después de acabar, la última.
export function phaseAt(plan, date) {
  const s = spans(plan);
  if (date < s[0].a) return { ...s[0], i: 0, state: 'before' };
  const i = s.findIndex(p => date <= p.b);
  return i < 0 ? { ...s.at(-1), i: s.length - 1, state: 'after' } : { ...s[i], i, state: 'on' };
}
// Peso que marca el plan ese día, en línea recta como en la gráfica.
export function planWeight(plan, date) {
  const p = phaseAt(plan, date);
  if (p.state === 'before') return p.from;
  if (p.state === 'after') return p.to;
  return p.from + (p.to - p.from) * diffDays(p.a, date) / (p.w * 7);
}

export const portion = (food, g) => ({ k: Math.round(food.k * g / 100), p: r1(food.p * g / 100), c: r1(food.c * g / 100), f: r1(food.f * g / 100) });
export const total = items => items.reduce((t, e) => ({ k: t.k + e.k, p: t.p + e.p, c: t.c + e.c, f: t.f + e.f }), { k: 0, p: 0, c: 0, f: 0 });
// Gramos apuntados la última vez de un alimento, o 0.
export function lastGrams(days, id) {
  for (const d of Object.keys(days).sort().reverse()) { const e = days[d].findLast(x => x.per?.id === id && x.g > 0); if (e) return e.g; }
  return 0;
}

// La fibra (2 kcal/g) y el alcohol no están en los macros, de ahí el margen.
export const suspicious = f => { const e = 4 * f.p + 4 * f.c + 9 * f.f; return Math.abs(e - f.k) > Math.max(30, f.k * .2); };

// Convierte un producto de Open Food Facts. `missing` indica que faltan datos en la ficha.
export function fromOFF(p) {
  const n = p.nutriments || {}, g = k => { const v = num(n[k + '_100g']); return v >= 0 ? v : NaN; };
  let k = g('energy-kcal');
  if (isNaN(k)) k = g('energy-kj') / 4.184;
  const m = { p: g('proteins'), c: g('carbohydrates'), f: g('fat') };
  const missing = [k, m.p, m.c, m.f].some(Number.isNaN);
  const brand = (Array.isArray(p.brands) ? p.brands[0] : String(p.brands || '').split(',')[0]) || '';
  const s = num(p.serving_quantity);
  return {
    id: String(p.code), n: String(p.product_name_es || p.product_name || 'Producto sin nombre').slice(0, 90),
    b: String(brand).replace(/^\w\w:/, '').trim().slice(0, 40), k: k >= 0 ? Math.round(k) : 0, p: r1(m.p || 0), c: r1(m.c || 0), f: r1(m.f || 0),
    s: s > 0 && s < 2000 ? s : 0, missing,
  };
}

const windowMean = (w, end, days, min) => {
  const v = []; for (let i = 0; i < days; i++) { const x = w[addDays(end, -i)]; if (x) v.push(x); }
  return v.length >= min ? v.reduce((a, b) => a + b, 0) / v.length : null;
};
export const weekMean = (w, end) => windowMean(w, end, 7, 1);
// Kg perdidos por semana: media de los últimos 7 días contra la de dos semanas antes.
export function rate(weights, today) {
  const old = addDays(today, -14), a = windowMean(weights, today, 7, 3), b = windowMean(weights, old, 7, 3); if (a === null || b === null) return null;
  const mid = end => { const v = [0, 1, 2, 3, 4, 5, 6].filter(i => weights[addDays(end, -i)]); return v.reduce((x, y) => x + y, 0) / v.length; }; // cuántos días antes de end queda el centro de los pesos
  return (b - a) / (14 + mid(old) - mid(today)) * 7;
}
// Lo comido un día, o null si parece apuntado a medias: contarlo haría creer que se come menos y llevaría a recortar sin motivo.
export function fullDay(st, d) { const t = total(st.days[d] || []); return t.k >= Math.max(1000, .75 * phaseAt(st.plan, d).k) ? t : null; }
export function intake(st, today) {
  const v = [];
  for (let i = 3; i <= 17; i++) { const t = fullDay(st, addDays(today, -i)); if (t) v.push(t.k); }
  return v.length >= 10 ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null;
}
export function expenditure(st, today) {
  const r = rate(st.weights, today), k = intake(st, today);
  return r === null || k === null ? null : Math.round((k + r * KCAL_KG / 7) / 10) * 10;
}
export function advice(st, today) {
  const p = phaseAt(st.plan, today), kg = x => x.toFixed(2).replace('.', ','), lim = limits(st.profile), step = st.profile && p.k < 1800 ? 100 : 150;
  if (p.state === 'before') return { t: `El plan empieza el ${fmtDate(p.a, { weekday: 'long', day: 'numeric', month: 'long' })}. Mientras tanto puedes ir probando la app.` };
  if (p.state === 'after') return { t: 'Has acabado el plan. Toca pasar a mantenimiento o hacer uno nuevo en Plan.' };
  if (p.from === p.to && p.w < 8) return { t: 'Fase de mantenimiento: es normal que el peso suba un poco por agua y comida.' };
  if (diffDays(p.a, today) < 27) return { t: 'Las primeras 4 semanas de la fase no ajustes nada: al principio cambia mucho el agua.' };
  if (p.adj && diffDays(p.adj, today) < 14) return { t: 'Ajustaste hace menos de dos semanas. Espera a ver el efecto.' };
  const r = rate(st.weights, today);
  if (r === null) return { t: 'Faltan pesos: necesito al menos 3 esta semana y 3 de hace dos semanas.' };
  if (p.from === p.to) {
    if (r > .25) return { t: `Bajas ${kg(r)} kg por semana y toca mantener: come un poco más.`, d: step };
    if (r < -.25 && p.k - step >= lim.cut) return { t: `Subes ${kg(-r)} kg por semana y toca mantener.`, d: -step };
    return { t: r < -.25 ? `Subes ${kg(-r)} kg por semana. No recortes más comida: sube pasos.` : 'Tu peso está estable. No cambies nada.' };
  }
  if (p.to > p.from) return adviceGain(st, today, p, -r, step, lim, kg);
  // Con perfil, los márgenes van según el peso; sin él, los de siempre.
  const fast = st.profile ? p.from * .0085 : .7, slow = st.profile ? Math.min(p.from * .0024, (p.from - p.to) / p.w / 2) : .2;
  if (r > fast) return { t: `Bajas ${kg(r)} kg por semana, demasiado rápido para cuidar el músculo.`, d: step };
  if (r >= slow) return { t: `Bajas ${kg(r)} kg por semana. Vas bien, no cambies nada.` };
  const now = r < 0 ? `Has subido ${kg(-r)} kg por semana` : `Bajas solo ${kg(r)} kg por semana`, k = intake(st, today);
  if (k === null) return { t: `${now}. Antes de recortar, apunta la comida entera unos 10 días de cada 14.` };
  if (k > p.k + 100) return { t: `${now}, pero en las dos últimas semanas comes de media ${k} kcal. Antes de recortar, ajústate a tus ${p.k}.` };
  if (p.k - step < lim.cut) return { t: `${now}. No recortes más comida: sube pasos o haz 1-2 semanas de mantenimiento.` };
  return { t: `${now} aunque cumples con la comida.`, d: -step };
}
function adviceGain(st, today, p, g, step, lim, kg) {
  if (g > Math.max(.35, p.from * .005)) return { t: `Subes ${kg(g)} kg por semana, más rápido de lo previsto: parte será grasa.`, ...(p.k - step >= lim.cut ? { d: -step } : {}) };
  if (g >= .08) return { t: `Subes ${kg(g)} kg por semana. Vas bien, no cambies nada.` };
  const now = g < 0 ? `Has bajado ${kg(-g)} kg por semana` : `Subes solo ${kg(g)} kg por semana`, k = intake(st, today);
  if (k === null) return { t: `${now}. Antes de subir, apunta la comida entera unos 10 días de cada 14.` };
  if (k < p.k - 100) return { t: `${now}, pero en las dos últimas semanas comes de media ${k} kcal. Intenta llegar a tus ${p.k}.` };
  return { t: `${now} aunque cumples con la comida.`, d: step };
}
// Cambia la fase actual y las siguientes: si tu gasto no es el previsto, tampoco lo será después. Al recortar no baja a ninguna de su margen.
export function adjust(st, today, d) {
  const { cut } = limits(st.profile), i = phaseAt(st.plan, today).i;
  for (const p of st.plan.phases.slice(i)) { const k = Math.max(Math.min(p.k, cut), p.k + d); p.c = Math.max(0, p.c + Math.round((k - p.k) / 4)); p.k = k; }
  st.plan.phases[i].adj = today;
}
// Resumen: comida de los 7 días anteriores a hoy (4 completos como mínimo) y peso medio de los últimos 7 días frente a los 7 de antes y al plan.
export function weekSummary(st, today) {
  const v = []; let low = 0;
  for (let i = 7; i >= 1; i--) { const d = addDays(today, -i), t = fullDay(st, d); if (t) v.push({ d, t, g: phaseAt(st.plan, d) }); else if (st.days[d]?.length) low++; }
  const n = v.length, avg = f => Math.round(v.reduce((a, x) => a + f(x), 0) / n), adj = v.some(x => x.g.adj > x.d); // tras un ajuste ya no se sabe el objetivo de antes
  const food = n < 4 ? null : { k: avg(x => x.t.k), p: avg(x => x.t.p), changed: adj || new Set(v.map(x => x.g.i)).size > 1, goal: !adj && v.every(x => x.g.state === 'on') ? { k: avg(x => x.g.k), p: avg(x => x.g.p) } : null };
  const now = windowMean(st.weights, today, 7, 3), ds = [0, 1, 2, 3, 4, 5, 6].map(i => addDays(today, -i)).filter(d => st.weights[d]);
  const plan = ds.every(d => phaseAt(st.plan, d).state === 'on') ? ds.reduce((a, d) => a + planWeight(st.plan, d), 0) / ds.length : null;
  return { n, low, food, weight: now === null ? null : { now, prev: windowMean(st.weights, addDays(today, -7), 7, 3), plan } };
}

// ---------- Menú semanal ----------
// menu: { n, dishes: [{ d: -1 todos los días | 0-6 (lunes = 0), m: 0-3 (desayuno…cena), n, note, items: [{ food, g, r, u }] }] }
//   g es la cantidad de referencia; r dice qué se ajusta a cada persona: 'p' proteína, 'c' hidratos, 'f' grasa o '' fijo; u, gramos por pieza o 0.
// family: [{ n, plan }], las otras personas que comen el menú. Su plan solo lleva fechas, kcal y macros.
const DAYS = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'], SLOTS = ['desayuno', 'comida', 'merienda', 'cena'], ROLES = { proteina: 'p', hidratos: 'c', grasa: 'f', fijo: '' };
const flat = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
// Platos de un día de la semana: uno de ese día sustituye al de todos los días en la misma comida.
export const dishesOn = (menu, wd) => [0, 1, 2, 3].flatMap(m => { const own = menu.dishes.filter(x => x.m === m && x.d === wd); return own.length ? own : menu.dishes.filter(x => x.m === m && x.d < 0); });
export function amount(it, s) {
  if (!it.r) return it.g;
  const step = it.u || (it.r === 'f' ? 1 : 5); return Math.max(step, Math.round(it.g * s[it.r] / step) * step);
}
const fitted = new WeakMap();
// Busca los tres factores (proteína, hidratos, grasa) que acercan la media de la semana al objetivo t = { k, p, f }.
export function fitMenu(menu, t) {
  if (!fitted.has(menu)) fitted.set(menu, new Map());
  const memo = fitted.get(menu), key = [t.k, t.p, t.f].join(); if (memo.has(key)) return memo.get(key);
  const items = [0, 1, 2, 3, 4, 5, 6].flatMap(d => dishesOn(menu, d).flatMap(x => x.items)), V = ['k', 'p', 'c', 'f'], b = { '': [0, 0, 0, 0], p: [0, 0, 0, 0], c: [0, 0, 0, 0], f: [0, 0, 0, 0] };
  for (const it of items) V.forEach((v, i) => { b[it.r][i] += it.food[v] * it.g / 700; });
  const err = (k, p, f) => ((k - t.k) / 20) ** 2 + ((p - t.p) / 3) ** 2 + ((f - t.f) / 6) ** 2, at = (i, x, y, z) => b[''][i] + x * b.p[i] + y * b.c[i] + z * b.f[i];
  let best = Infinity, s = { p: 1, c: 1, f: 1 };
  for (let x = .5; x < 1.61; x += .02) for (let y = .3; y < 1.71; y += .02) for (let z = .3; z < 1.71; z += .05) { const e = err(at(0, x, y, z), at(1, x, y, z), at(3, x, y, z)); if (e < best) { best = e; s = { p: x, c: y, f: z }; } }
  // Ajuste fino con las cantidades ya redondeadas.
  const mean = q => { const o = { k: 0, p: 0, c: 0, f: 0 }; for (const it of items) { const g = amount(it, q); for (const v of V) o[v] += it.food[v] * g / 700; } return o; };
  let avg = mean(s); best = err(avg.k, avg.p, avg.f); const s0 = s;
  for (let i = -3; i <= 3; i++) for (let j = -5; j <= 5; j++) { const q = { p: s0.p + i * .02, c: s0.c + j * .02, f: s0.f }, a = mean(q), e = err(a.k, a.p, a.f); if (e < best) { best = e; s = q; avg = a; } }
  const r = { s, avg, ok: Math.abs(avg.k - t.k) <= t.k * .04 && avg.p >= t.p * .92 }; memo.set(key, r); return r;
}
// Platos de una persona en una fecha, con sus gramos y totales.
export function menuDay(menu, plan, date) {
  const p = phaseAt(plan, date), fit = fitMenu(menu, p), dishes = dishesOn(menu, weekday(date)).map(x => { const items = x.items.map(it => { const g = amount(it, fit.s); return { ...it, g, ...portion(it.food, g) }; }); return { ...x, items, total: total(items) }; });
  return { goal: p, fit, dishes, total: total(dishes.map(x => x.total)) };
}
// Compra de `days` días para todos los planes: [{ food, u, g }] por orden alfabético.
export function shopping(menu, plans, from, days = 7) {
  const m = new Map();
  for (let i = 0; i < days; i++) for (const plan of plans) for (const x of menuDay(menu, plan, addDays(from, i)).dishes) for (const it of x.items) { const o = m.get(it.food.id) || { food: it.food, u: it.u, g: 0 }; o.g += it.g; m.set(it.food.id, o); }
  return [...m.values()].sort((a, b) => a.food.n.localeCompare(b.food.n, 'es'));
}
const planOnly = (x, min) => { const N = (v, hi) => { const n = Number(v); return n >= 0 && n <= hi ? n : 0; }, a = Array.isArray(x?.phases) ? x.phases.slice(0, 12) : [];
  return isDate(x?.start) && a.length ? { start: x.start, phases: a.map(p => ({ w: Math.min(52, Math.max(1, Math.round(N(p?.w, 52)))), k: Math.max(min, N(p?.k, 6000)), p: N(p?.p, 500), c: N(p?.c, 1500), f: N(p?.f, 500) })) } : null; };
const cleanPerson = x => { const plan = planOnly(x?.plan, FLOOR.m), n = String(x?.n ?? '').trim().slice(0, 20); return plan && n ? { n, plan, ...(isDate(x.f) && { f: x.f }) } : null; }; // f: de cuándo son los datos
export const planMark = plan => JSON.stringify(planOnly(plan, 0));
// ¿Hay que mandar las calorías a quien cocina? 'cambio' si el plan ya no es el enviado, 'nunca' si hay menú y no se han mandado, o ''.
export const needsSend = st => st.sent === '-' ? '' : st.sent ? st.sent === planMark(st.plan) ? '' : 'cambio' : st.menu && !st.family.length ? 'nunca' : '';
function cleanMenu(x) {
  if (!x || typeof x !== 'object' || !Array.isArray(x.dishes)) return null;
  const T = (v, n) => String(v ?? '').slice(0, n), N = (v, hi) => { const n = Number(v); return n >= 0 && n <= hi ? n : 0; };
  const dishes = x.dishes.slice(0, 60).map(q => ({ d: isInt(q?.d, 6) ? q.d : -1, m: isInt(q?.m, 3) ? q.m : 3, n: T(q?.n, 60), note: T(q?.note, 600), items: (Array.isArray(q?.items) ? q.items : []).slice(0, 30).map(i => ({
    food: { id: T(i?.food?.id, 40).replace(/[^\w-]/g, ''), n: T(i?.food?.n, 90), b: T(i?.food?.b, 40), k: N(i?.food?.k, 902), p: N(i?.food?.p, 100), c: N(i?.food?.c, 100), f: N(i?.food?.f, 100), s: N(i?.food?.s, 2000) },
    g: N(i?.g, 3000), r: ['p', 'c', 'f'].includes(i?.r) ? i.r : '', u: N(i?.u, 2000) })).filter(i => i.food.id && i.g) })).filter(q => q.items.length);
  return dishes.length ? { n: T(x.n, 60) || 'Menú', dishes } : null;
}
// Qué ingredientes de cada plato faltan por apuntar. Cada alimento apuntado cuenta para un solo plato, y primero para los que están enteros:
// así el aceite de una comida no da por empezada otra.
export function missing(dishes, entries) {
  let left = entries.map(e => e.m + '|' + e.per?.id);
  const take = x => x.items.filter(it => { const i = left.indexOf(x.m + '|' + it.food.id); if (i >= 0) left.splice(i, 1); return i < 0; });
  const out = dishes.map(x => { const keep = [...left], r = take(x); if (r.length) left = keep; return r.length ? null : r; });
  return out.map((r, i) => r || take(dishes[i]));
}
// Lee lo que se pega o se abre: un menú (del chat o de otro móvil), las calorías de otra persona o una copia de seguridad. `foods` son los alimentos conocidos.
export function readShared(text, foods) {
  if (text.includes(PROMPT)) throw new Error('Eso son las instrucciones. Pégalas en el chat y trae aquí lo que te responda.');
  let x; const a = text.indexOf('{'), b = text.lastIndexOf('}');
  try { x = JSON.parse(text.slice(a, b + 1)); } catch { throw new Error('No se puede leer. Copia el texto entero, desde la primera { hasta la última }.'); }
  if (x.v === 1 && x.plan) return { backup: clean(x) };
  if (x.macros === 'persona') { const person = cleanPerson(x); if (!person) throw new Error('A esos datos les falta algo. Pide que te los manden otra vez.'); return { person }; }
  if (x.macros !== 'menu' || !Array.isArray(x.platos)) throw new Error('Eso no es un menú, las calorías de otra persona ni una copia de seguridad de esta app.');
  // Con nombre a medias («Lentejas») vale si solo hay uno, o solo uno en crudo, que es como se piden los gramos.
  const one = h => h.length === 1 ? h[0] : null, find = n => { const q = flat(n), h = foods.filter(f => flat(f.n).startsWith(q)); return foods.find(f => flat(f.n) === q) || one(h) || one(h.filter(f => /\(crud[ao]s?\)/.test(f.n))); };
  const dishes = x.platos.map(q => {
    const where = String(q?.nombre || 'plato sin nombre').slice(0, 60), d = flat(q?.dia || 'todos'), m = SLOTS.indexOf(flat(q?.comida));
    if (m < 0) throw new Error(`«${where}»: la comida tiene que ser desayuno, comida, merienda o cena.`);
    if (d !== 'todos' && !DAYS.includes(d)) throw new Error(`«${where}»: no entiendo el día «${String(q.dia).slice(0, 20)}».`);
    return { d: DAYS.indexOf(d), m, n: where, note: q.nota, items: (Array.isArray(q.ingredientes) ? q.ingredientes : []).map(i => {
      const n = String(i?.alimento ?? '').slice(0, 90), own = [i?.kcal, i?.proteina, i?.hidratos, i?.grasa].map(Number), g = Number(i?.g), role = ROLES[flat(i?.ajuste || 'fijo')];
      if (!(g > 0 && g <= 3000)) throw new Error(`«${where}»: revisa los gramos de «${n}».`);
      if (role === undefined) throw new Error(`«${where}»: el ajuste de «${n}» tiene que ser proteina, hidratos, grasa o fijo.`);
      // Si el mensaje trae los valores, mandan ellos: así el menú es el mismo en todos los móviles, tenga cada uno los alimentos que tenga.
      const full = [i?.kcal, i?.proteina, i?.hidratos, i?.grasa].every(v => v !== undefined && v !== null && Number(v) >= 0);
      let food = foods.find(f => f.b === 'Básico' && flat(f.n) === flat(n)) || (full ? null : find(n));
      if (!food) {
        const [k, p, c, f] = own;
        if (!own.every(v => v >= 0) || k > 902 || p + c + f > 101) throw new Error(`No conozco «${n}». Pide al chat que añada sus kcal, proteina, hidratos y grasa por 100 g.`);
        food = { id: 'x' + flat(n).replace(/[^a-z0-9]+/g, '-').slice(0, 36), n, b: 'Menú', k, p, c, f, s: Number(i.pieza) || 0 };
      }
      return { food, g, r: role, u: Number(i.pieza) || 0 };
    }) };
  });
  const menu = cleanMenu({ n: x.nombre, dishes }); if (!menu) throw new Error('El menú no tiene platos con ingredientes.');
  const empty = [0, 1, 2, 3, 4, 5, 6].filter(d => !dishesOn(menu, d).length); return { menu, empty };
}
export const sharePerson = (n, plan, f) => JSON.stringify({ macros: 'persona', n, f, plan: planOnly(plan, 0) });
export const shareMenu = menu => JSON.stringify({ macros: 'menu', nombre: menu.n, platos: menu.dishes.map(q => ({ dia: DAYS[q.d] || 'todos', comida: SLOTS[q.m], nombre: q.n, nota: q.note, ingredientes: q.items.map(i => ({ alimento: i.food.n, g: i.g, ajuste: Object.keys(ROLES).find(k => ROLES[k] === i.r), pieza: i.u, kcal: i.food.k, proteina: i.food.p, hidratos: i.food.c, grasa: i.food.f })) })) });
// Código corto para comparar a ojo si dos móviles tienen el mismo menú.
export const menuCode = menu => { let h = 0; for (const c of shareMenu(menu)) h = Math.imul(h, 31) + c.charCodeAt(0) | 0; return (h >>> 0).toString(36).toUpperCase().padStart(4, '0').slice(-4); };
// Instrucciones para que un chat devuelva el menú en el formato de arriba.
const PROMPT = 'Pasa mi menú semanal a este formato JSON';
export const menuPrompt = foods => `${PROMPT} y responde solo con el JSON:
{"macros":"menu","nombre":"Menú de enero","platos":[{"dia":"todos","comida":"desayuno","nombre":"Skyr con avena","nota":"Cómo se prepara","ingredientes":[{"alimento":"Skyr natural","g":250,"ajuste":"proteina"},{"alimento":"Plátano","g":110,"ajuste":"fijo","pieza":110}]}]}
Reglas:
- "dia": todos, lunes, martes, miercoles, jueves, viernes, sabado o domingo. "comida": desayuno, comida, merienda o cena.
- "g": gramos en crudo para UNA sola persona adulta. La app calcula después los de cada uno.
- "ajuste": proteina (carne, pescado, huevo, skyr), hidratos (arroz, pasta, pan, patata, avena), grasa (aceite, frutos secos) o fijo (verdura, fruta y lo que sea igual para todos).
- "pieza": gramos de una unidad, solo si se usa entera (huevo 55, tortilla 60, plátano 110).
- Separa cada plato en ingredientes, con el aceite incluido.
- Usa estos nombres exactos si el alimento está en la lista: ${foods.map(f => f.n).join('; ')}.
- Si no está, añade a ese ingrediente "kcal", "proteina", "hidratos" y "grasa" por 100 g.`;

// Copia de seguridad: solo se aceptan campos conocidos y con el tipo correcto.
export function clean(x) {
  if (!x || typeof x !== 'object' || x.v !== 1 || !x.plan) throw new Error('No es una copia de esta app.');
  const o = defaultState(), T = (v, n = 90) => String(v ?? '').slice(0, n), N = (v, hi = 1e4) => { const n = Number(v); return n >= 0 && n <= hi ? n : 0; };
  const id = v => T(v, 40).replace(/[^\w-]/g, '');
  const obj = v => v && typeof v === 'object' ? v : {}, arr = v => Array.isArray(v) ? v : [], objs = v => arr(v).filter(e => e && typeof e === 'object');
  const food = f => ({ id: id(f.id), n: T(f.n), b: T(f.b, 40), k: N(f.k), p: N(f.p), c: N(f.c), f: N(f.f), s: N(f.s), u: isDate(f.u) ? f.u : '' });
  const entry = e => ({ id: id(e.id), n: T(e.n), g: N(e.g), m: Math.min(3, Math.floor(N(e.m))), k: N(e.k), p: N(e.p), c: N(e.c), f: N(e.f), per: e.per ? food(e.per) : null });
  // Las copias anteriores al cuestionario no llevan perfil: se quedan sin él y con los mínimos de siempre.
  // El primer cuestionario guardaba la actividad como `act`: se descarta y se vuelve a preguntar al calcular otro plan.
  const q = obj(x.profile), O = (v, ok) => typeof v === 'number' && ok(v) ? v : null;
  const pr = { sex: q.sex, age: Number(q.age), h: Number(q.h), w: Number(q.w), goal: q.goal, target: Number(q.target), end: isDate(q.end) ? q.end : '',
    move: O(q.move, v => isInt(v, 3)), days: O(q.days, v => isInt(v, 7)), hours: O(q.hours, v => v >= 0 && v <= 6), effort: O(q.effort, v => isInt(v, 2)), maint: N(q.maint, 6000) };
  if (validBody(pr)) o.profile = pr;
  const { min } = limits(o.profile);
  if (isDate(x.plan.start)) o.plan.start = x.plan.start;
  const ph = objs(x.plan.phases).slice(0, 12).map(p => ({ n: T(p.n, 20), w: Math.min(52, Math.max(1, Math.round(N(p.w)))), from: N(p.from, 300), to: N(p.to, 300), k: Math.max(min, N(p.k)), p: N(p.p), c: N(p.c), f: N(p.f), adj: isDate(p.adj) ? p.adj : '' }));
  if (ph.length) o.plan.phases = ph;
  o.gym = arr(x.gym).map(Number).filter(n => Number.isInteger(n) && n >= 0 && n < 7);
  for (const [d, v] of Object.entries(obj(x.days))) if (isDate(d)) o.days[d] = objs(v).map(entry);
  for (const [d, v] of Object.entries(obj(x.weights))) if (isDate(d) && N(v, 300) > 20) o.weights[d] = Number(v);
  for (const f of Object.values(obj(x.foods))) { const c = food(obj(f)); if (c.id) o.foods[c.id] = c; }
  o.meals = objs(x.meals).map(m => ({ id: id(m.id), n: T(m.n, 60), items: objs(m.items).map(entry) }));
  o.backup = isDate(x.backup) ? x.backup : '';
  o.name = T(x.name, 20); o.menu = cleanMenu(x.menu); o.family = arr(x.family).slice(0, 8).map(cleanPerson).filter(Boolean);
  o.shop = { from: isDate(x.shop?.from) ? x.shop.from : '', ok: arr(x.shop?.ok).slice(0, 300).map(id) }; o.tips = x.tips === true; o.sent = T(x.sent, 2000);
  return o;
}
