import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from './logic.js';
import { BASIC } from './foods.js';
const S = '2026-03-02';
// Plan de ejemplo sin perfil, como los guardados antes del cuestionario.
const old = () => ({ ...L.defaultState(), plan: { start: S, phases: [
  { n: 'A', w: 12, from: 90, to: 85, k: 2400, p: 150, c: 285, f: 73, adj: '' }, { n: 'B', w: 2, from: 85, to: 85, k: 2700, p: 150, c: 350, f: 78, adj: '' },
  { n: 'C', w: 10, from: 85, to: 82, k: 2250, p: 145, c: 255, f: 72, adj: '' }, { n: 'D', w: 6, from: 82, to: 80, k: 2250, p: 145, c: 255, f: 72, adj: '' }] } });
const ana = { sex: 'm', age: 58, h: 162, w: 74, act: 1, goal: 'perder', target: 66 };
const fill = (st, today, w0, perWeek, kcal) => { for (let i = 0; i < 28; i++) { const d = L.addDays(today, -i); st.weights[d] = w0 + perWeek * i / 7; if (kcal) st.days[d] = [{ k: kcal, p: 0, c: 0, f: 0 }]; } };

test('fechas de las fases', () => {
  const s = L.spans(old().plan);
  assert.deepEqual(s.map(x => [x.a, x.b]), [['2026-03-02', '2026-05-24'], ['2026-05-25', '2026-06-07'], ['2026-06-08', '2026-08-16'], ['2026-08-17', '2026-09-27']]);
  const pl = old().plan;
  assert.equal(L.phaseAt(pl, '2026-02-27').state, 'before'); assert.equal(L.phaseAt(pl, '2026-05-25').k, 2700); assert.equal(L.phaseAt(pl, '2026-10-01').state, 'after');
  assert.equal(L.goalWeight(pl, '2026-05-24'), 85); assert.equal(L.goalWeight(pl, '2026-09-27'), 80);
});
test('macros del plan suman sus kcal', () => { for (const p of L.defaultState().plan.phases) assert.ok(Math.abs(4 * p.p + 4 * p.c + 9 * p.f - p.k) <= 15); });
test('alimentos básicos coherentes', () => {
  const bad = BASIC.filter(f => !/Cerveza|Vino/.test(f.n) && L.suspicious(f)); assert.deepEqual(bad.map(f => f.n), []);
  assert.equal(new Set(BASIC.map(f => f.n)).size, BASIC.length);
});
test('Open Food Facts', () => {
  const f = L.fromOFF({ code: '848', brands: ['xx:hacendado'], product_name: 'Yogur', nutriments: { 'energy-kcal_100g': 75, fat_100g: 1.7, carbohydrates_100g: 11.9, proteins_100g: 3.1 } });
  assert.equal(f.b, 'hacendado'); assert.equal(f.missing, false); assert.equal(f.k, 75);
  assert.equal(L.fromOFF({ code: '1', nutriments: { 'energy-kj_100g': 418.4 } }).k, 100); assert.equal(L.fromOFF({ code: '1' }).missing, true);
});
test('consejos', () => {
  const t = L.addDays(S, 40), run = (r, k) => { const st = old(); fill(st, t, 80, r, k); return [L.advice(st, t), st]; };
  assert.equal(run(.4, 2400)[0].d, undefined);
  assert.equal(run(.9, 2400)[0].d, 150);
  assert.equal(run(.05, 2400)[0].d, -150);
  assert.match(run(.05, 2700)[0].t, /ajústate/); assert.match(run(.05, 0)[0].t, /apunta/);
  const st = run(.4, 2400)[1]; assert.equal(L.expenditure(st, t), 2840);
  const low = run(.05, 2100)[1]; low.plan.phases[0].k = 2100; assert.equal(L.advice(low, t).d, undefined);
  const a = run(.05, 2400)[1]; L.adjust(a, t, -150); assert.equal(a.plan.phases[0].k, 2250); assert.equal(L.advice(a, L.addDays(t, 3)).d, undefined);
});
test('copia de seguridad', () => {
  const st = old(); st.weights[S] = 88; assert.deepEqual(L.clean(JSON.parse(JSON.stringify(st))), st);
  assert.throws(() => L.clean({ a: 1 }));
  const c = L.clean({ ...st, weights: { x: 1, [S]: 'a' }, foods: { a: { id: '"><img>', n: 5 } } }); assert.deepEqual(c.weights, {}); assert.ok(c.foods.img);
});
test('datos anteriores sin perfil', () => {
  const st = old(); delete st.profile; const c = L.clean(st);
  assert.equal(c.profile, null); assert.deepEqual(c.plan, st.plan); assert.deepEqual(L.limits(c.profile), { min: 1800, cut: 2000 });
  st.plan.phases[0].k = 1300; assert.equal(L.clean(st).plan.phases[0].k, 1800);
});
test('perfil', () => {
  assert.equal(L.checkProfile(ana), ''); assert.equal(Math.round(L.bmr(ana)), 1302); assert.equal(L.limits(ana).min, 1310);
  assert.equal(L.limits({ ...ana, w: 50, h: 150, age: 75 }).min, 1200); assert.equal(L.limits({ ...ana, sex: 'h', w: 50, h: 150, age: 75 }).min, 1500);
  assert.match(L.checkProfile({ ...ana, age: 17 }), /adultos/); assert.match(L.checkProfile({ ...ana, target: 45 }), /48,6/); assert.match(L.checkProfile({ ...ana, target: 80 }), /menor/);
  assert.match(L.checkProfile({ ...ana, w: 47, target: 45 }), /no conviene/); assert.match(L.checkProfile({ ...ana, goal: 'ganar' }), /mayor/);
  for (const k of ['age', 'h', 'w', 'target', 'act']) assert.notEqual(L.checkProfile({ ...ana, [k]: NaN }), '');
});
test('planes a medida', () => {
  let n = 0;
  for (const sex of ['m', 'h']) for (const age of [18, 45, 70, 95]) for (const h of [148, 165, 190]) for (const w of [45, 60, 80, 130]) for (const act of [0, 1, 3]) for (const [goal, dt] of [['perder', -3], ['perder', -25], ['mantener', 0], ['ganar', 6]]) {
    const x = { sex, age, h, w, act, goal, target: w + dt }; if (L.checkProfile(x)) continue; n++;
    const { min } = L.limits(x), plan = L.makePlan(x, S), ph = plan.phases, info = JSON.stringify([x, ph]);
    assert.ok(ph.length && ph.length <= 12 && ph[0].from === w && ph.at(-1).from === ph.at(-1).to, info);
    ph.forEach((p, i) => {
      assert.ok(p.k >= min && p.w >= 1 && p.w <= 52 && Number.isInteger(p.w), info); assert.ok(Math.abs(4 * p.p + 4 * p.c + 9 * p.f - p.k) <= 15, info);
      assert.ok((p.from - p.to) / p.w <= p.from * .0055 + .01, info); if (i) assert.equal(p.from, ph[i - 1].to);
      assert.ok(goal === 'perder' ? p.to >= x.target : goal === 'ganar' ? p.to <= x.target : p.to === w, info);
    });
    const st = { ...L.defaultState(), profile: x, plan }; assert.deepEqual(L.clean(JSON.parse(JSON.stringify(st))), st);
  }
  assert.ok(n > 300, String(n)); assert.equal(L.makePlan(ana, S).phases.at(-1).to, 66);
});
test('consejos con perfil', () => {
  const t = L.addDays(S, 40), run = (x, r, k, change) => { const st = { ...L.defaultState(), profile: x, plan: L.makePlan(x, S) }; if (change) change(st.plan.phases[0]); fill(st, t, x.w, r, k ?? st.plan.phases[0].k); return L.advice(st, t); };
  assert.equal(run(ana, .35).d, undefined); assert.equal(run(ana, .8).d, 100); assert.equal(run(ana, .02, 1600, p => { p.k = 1600; }).d, -100);
  assert.equal(run(ana, .02, 1350, p => { p.k = 1350; }).d, undefined);
  const up = { ...ana, w: 55, goal: 'ganar', target: 60 };
  assert.equal(run(up, -.2).d, undefined); assert.ok(run(up, 0).d > 0); assert.ok(run(up, -.7).d < 0);
  const same = { ...ana, goal: 'mantener', target: 74 };
  assert.equal(run(same, 0).d, undefined); assert.ok(run(same, .5).d > 0); assert.ok(run(same, -.5).d < 0);
});
