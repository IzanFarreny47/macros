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

// Plan neutro: solo se usa hasta que se rellena el cuestionario o se restaura una copia.
export const defaultState = () => ({
  v: 1, profile: null,
  plan: { start: '2026-01-05', phases: [{ n: 'Mantener', w: 26, from: 70, to: 70, k: 2000, p: 110, c: 250, f: 62, adj: '' }] },
  gym: [],
  days: {}, weights: {}, foods: {}, meals: [], backup: '',
});

// ---------- Perfil y plan a medida ----------
// Perfil: { sex: 'm' mujer | 'h' hombre, age, h (cm), w (kg), act: 0-3, goal: 'perder' | 'mantener' | 'ganar', target (kg) }
const ACT = [1.2, 1.375, 1.55, 1.725], GOALS = ['perder', 'mantener', 'ganar'], FLOOR = { m: 1200, h: 1500 };
const r10 = x => Math.round(x / 10) * 10, up10 = x => Math.ceil(x / 10) * 10;
// Gasto en reposo (Mifflin-St Jeor) y gasto diario con la actividad.
export const bmr = (x, w = x.w) => 10 * w + 6.25 * x.h - 5 * x.age + (x.sex === 'h' ? 5 : -161);
export const burn = (x, w = x.w) => bmr(x, w) * ACT[x.act];
// Nunca por debajo del gasto en reposo ni de 1200/1500 kcal.
export function limits(x) {
  if (!x) return { min: MIN_KCAL, cut: MIN_CUT };
  const min = Math.max(FLOOR[x.sex], up10(bmr(x)));
  return { min, cut: min + 100 };
}
const validProfile = x => ['m', 'h'].includes(x.sex) && GOALS.includes(x.goal) && [0, 1, 2, 3].includes(x.act) && x.age >= 18 && x.age <= 100 && x.h >= 120 && x.h <= 230 && x.w >= 40 && x.w <= 250 && x.target >= 40 && x.target <= 250;
// Devuelve el motivo por el que no se puede hacer un plan, o ''.
export function checkProfile(x) {
  if (x.age < 18) return 'Los cálculos son solo para adultos.';
  if (!validProfile(x)) return 'Revisa los datos: falta alguno o no puede ser.';
  const low = Math.ceil(18.5 * (x.h / 100) ** 2 * 10) / 10;
  if (x.goal === 'perder') {
    if (x.w <= low) return 'Con tu altura y tu peso no conviene perder más. Elige mantener o ganar.';
    if (x.target >= x.w) return 'Para perder, el peso objetivo tiene que ser menor que el actual.';
    if (x.target < low) return `Para tu altura, el objetivo no debería bajar de ${String(low).replace('.', ',')} kg.`;
  }
  if (x.goal === 'ganar' && x.target <= x.w) return 'Para ganar, el peso objetivo tiene que ser mayor que el actual.';
  return '';
}
export function makePlan(x, start) {
  const { min } = limits(x), phases = [], normal = 25 * (x.h / 100) ** 2;
  const add = (n, w, from, to, k) => {
    // La proteína se calcula sin pasar del peso de IMC 25, para no exagerarla con sobrepeso.
    const p = Math.round(Math.min(from, normal) * (from === to ? 1.4 : 1.6)), f = Math.round(k * .3 / 9);
    phases.push({ n, w, from, to, k, p, c: Math.max(0, Math.round((k - 4 * p - 9 * f) / 4)), f, adj: '' });
  };
  const keep = w => Math.max(min, r10(burn(x, w)));
  let w = x.w;
  if (x.goal === 'perder') for (let i = 1; i <= 4 && w > x.target; i++) {
    // Como mucho un 0,5 % del peso por semana y un 20 % del gasto.
    const t = burn(x, w), k = Math.max(min, up10(t - Math.min(w * .005 * KCAL_KG / 7, t * .2))), loss = (t - k) * 7 / KCAL_KG;
    if (loss < .1) break;
    if (i > 1) add('Descanso', 2, w, w, keep(w));
    const need = Math.ceil((w - x.target) / loss), n = need <= 14 ? need : 12, to = need <= 14 ? x.target : r1(w - loss * n);
    add(i > 1 ? 'Perder ' + i : 'Perder', n, w, to, k); w = to;
  }
  if (x.goal === 'ganar') for (let i = 1; i <= 3 && w < x.target; i++) {
    const t = burn(x, w), k = Math.max(min, r10(t + Math.min(300, t * .1))), gain = (k - t) * 7 / KCAL_KG;
    const need = Math.ceil((x.target - w) / gain), n = Math.min(16, need), to = need <= 16 ? x.target : r1(w + gain * n);
    add(i > 1 ? 'Ganar ' + i : 'Ganar', n, w, to, k); w = to;
  }
  add('Mantener', x.goal === 'mantener' ? 26 : 8, w, w, keep(w));
  return { start, phases };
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
export function goalWeight(plan, date) {
  const p = phaseAt(plan, date);
  if (p.state === 'before') return p.from;
  if (p.state === 'after') return p.to;
  return p.from + (p.to - p.from) * (Math.floor(diffDays(p.a, date) / 7) + 1) / p.w;
}

export const portion = (food, g) => ({ k: Math.round(food.k * g / 100), p: r1(food.p * g / 100), c: r1(food.c * g / 100), f: r1(food.f * g / 100) });
export const total = items => items.reduce((t, e) => ({ k: t.k + e.k, p: t.p + e.p, c: t.c + e.c, f: t.f + e.f }), { k: 0, p: 0, c: 0, f: 0 });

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
  const now = windowMean(weights, today, 7, 3), old = windowMean(weights, addDays(today, -14), 7, 3);
  return now === null || old === null ? null : (old - now) / 2;
}
export function intake(days, today) {
  const v = [];
  for (let i = 3; i <= 17; i++) { const k = total(days[addDays(today, -i)] || []).k; if (k >= 1000) v.push(k); }
  return v.length >= 10 ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null;
}
export function expenditure(st, today) {
  const r = rate(st.weights, today), k = intake(st.days, today);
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
  const now = r < 0 ? `Has subido ${kg(-r)} kg por semana` : `Bajas solo ${kg(r)} kg por semana`, k = intake(st.days, today);
  if (k === null) return { t: `${now}. Antes de recortar, apunta bien la comida unos 10 días de cada 14.` };
  if (k > p.k + 100) return { t: `${now}, pero de media comes ${k} kcal. Antes de recortar, ajústate a tus ${p.k}.` };
  if (p.k - step < lim.cut) return { t: `${now}. No recortes más comida: sube pasos o haz 1-2 semanas de mantenimiento.` };
  return { t: `${now} aunque cumples con la comida.`, d: -step };
}
function adviceGain(st, today, p, g, step, lim, kg) {
  if (g > Math.max(.35, p.from * .005)) return { t: `Subes ${kg(g)} kg por semana, más rápido de lo previsto: parte será grasa.`, ...(p.k - step >= lim.cut ? { d: -step } : {}) };
  if (g >= .08) return { t: `Subes ${kg(g)} kg por semana. Vas bien, no cambies nada.` };
  const now = g < 0 ? `Has bajado ${kg(-g)} kg por semana` : `Subes solo ${kg(g)} kg por semana`, k = intake(st.days, today);
  if (k === null) return { t: `${now}. Antes de subir, apunta bien la comida unos 10 días de cada 14.` };
  if (k < p.k - 100) return { t: `${now}, pero de media comes ${k} kcal. Intenta llegar a tus ${p.k}.` };
  return { t: `${now} aunque cumples con la comida.`, d: step };
}
export function adjust(st, today, d) {
  const p = st.plan.phases[phaseAt(st.plan, today).i];
  p.k += d; p.c = Math.max(0, p.c + Math.round(d / 4)); p.adj = today;
}

// Copia de seguridad: solo se aceptan campos conocidos y con el tipo correcto.
export function clean(x) {
  if (!x || typeof x !== 'object' || x.v !== 1 || !x.plan) throw new Error('No es una copia de esta app.');
  const o = defaultState(), T = (v, n = 90) => String(v ?? '').slice(0, n), N = (v, hi = 1e4) => { const n = Number(v); return n >= 0 && n <= hi ? n : 0; };
  const id = v => T(v, 40).replace(/[^\w-]/g, '');
  const obj = v => v && typeof v === 'object' ? v : {}, arr = v => Array.isArray(v) ? v : [];
  const food = f => ({ id: id(f.id), n: T(f.n), b: T(f.b, 40), k: N(f.k), p: N(f.p), c: N(f.c), f: N(f.f), s: N(f.s), u: isDate(f.u) ? f.u : '' });
  const entry = e => ({ id: id(e.id), n: T(e.n), g: N(e.g), m: Math.min(3, Math.floor(N(e.m))), k: N(e.k), p: N(e.p), c: N(e.c), f: N(e.f), per: e.per ? food(e.per) : null });
  // Las copias anteriores al cuestionario no llevan perfil: se quedan sin él y con los mínimos de siempre.
  const q = obj(x.profile), pr = { sex: q.sex, age: Number(q.age), h: Number(q.h), w: Number(q.w), act: Number(q.act), goal: q.goal, target: Number(q.target) };
  if (validProfile(pr)) o.profile = pr;
  const { min } = limits(o.profile);
  if (isDate(x.plan.start)) o.plan.start = x.plan.start;
  const ph = arr(x.plan.phases).slice(0, 12).map(p => ({ n: T(p.n, 20), w: Math.min(52, Math.max(1, Math.round(N(p.w)))), from: N(p.from, 300), to: N(p.to, 300), k: Math.max(min, N(p.k)), p: N(p.p), c: N(p.c), f: N(p.f), adj: isDate(p.adj) ? p.adj : '' }));
  if (ph.length) o.plan.phases = ph;
  o.gym = arr(x.gym).map(Number).filter(n => Number.isInteger(n) && n >= 0 && n < 7);
  for (const [d, v] of Object.entries(obj(x.days))) if (isDate(d)) o.days[d] = arr(v).map(entry);
  for (const [d, v] of Object.entries(obj(x.weights))) if (isDate(d) && N(v, 300) > 20) o.weights[d] = Number(v);
  for (const f of Object.values(obj(x.foods))) { const c = food(obj(f)); if (c.id) o.foods[c.id] = c; }
  o.meals = arr(x.meals).map(m => ({ id: id(m.id), n: T(m.n, 60), items: arr(m.items).map(entry) }));
  o.backup = isDate(x.backup) ? x.backup : '';
  return o;
}
