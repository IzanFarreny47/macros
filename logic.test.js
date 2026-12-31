import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from './logic.js';
import { BASIC } from './foods.js';
const S = '2026-03-02';
// Plan de ejemplo sin perfil, como los guardados antes del cuestionario.
const old = () => ({ ...L.defaultState(), plan: { start: S, phases: [
  { n: 'A', w: 12, from: 90, to: 85, k: 2400, p: 150, c: 285, f: 73, adj: '' }, { n: 'B', w: 2, from: 85, to: 85, k: 2700, p: 150, c: 350, f: 78, adj: '' },
  { n: 'C', w: 10, from: 85, to: 82, k: 2250, p: 145, c: 255, f: 72, adj: '' }, { n: 'D', w: 6, from: 82, to: 80, k: 2250, p: 145, c: 255, f: 72, adj: '' }] } });
const ana = { sex: 'm', age: 58, h: 162, w: 74, move: 1, days: 2, hours: 1, effort: 0, maint: 0, goal: 'perder', target: 66, end: '' };
const plan = x => { const r = L.review(x, S, x.end); return r.plan || r.list.find(o => o.best).plan; };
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
  for (const k of ['age', 'h', 'w', 'target', 'move', 'days', 'hours', 'effort', 'maint']) assert.notEqual(L.checkProfile({ ...ana, [k]: NaN }), '');
});
test('gasto con ejercicio', () => {
  const none = { ...ana, days: 0, hours: 0 }, five = { ...ana, days: 5, hours: 1.5, effort: 1 };
  assert.equal(Math.round(L.burn(none)), Math.round(L.bmr(ana) * 1.3)); assert.equal(Math.round(L.burn(five) - L.burn(none)), Math.round(7.5 * 4 * 74 / 7));
  assert.ok(L.burn({ ...five, hours: 3 }) > L.burn(five)); assert.equal(L.burn({ ...ana, maint: 2000 }), 2000);
  assert.match(L.checkProfile({ ...ana, maint: 900 }), /no cuadran/); assert.match(L.checkProfile({ ...ana, days: 7, hours: 6 }), /horas/);
});
test('fechas del plan', () => {
  const T = '2026-03-01'; assert.equal(L.checkDates(S, '', T), ''); assert.equal(L.checkDates(S, '2026-09-01', T), '');
  assert.match(L.checkDates('', '', T), /inicio/); assert.match(L.checkDates('2026-02-01', '', T), /pasado/); assert.match(L.checkDates(S, S, T), /posterior/); assert.match(L.checkDates(S, '2028-09-01', T), /año y medio/); assert.match(L.checkDates(S, '2026-03-05', T), /semana/);
});
test('opciones de déficit', () => {
  const x = { ...ana, sex: 'h', age: 30, h: 180, w: 90, maint: 2800, target: 80 }, end = n => L.addDays(S, n * 7 - 1), mine = (o, n) => L.review({ ...x, ...o }, S, end(n)).mine;
  const { list, mine: none, reach } = L.review(x, S, ''); assert.equal(none, null); assert.equal(reach, null);
  assert.deepEqual(list.map(o => o.name), ['Suave', 'Moderado', 'Fuerte', 'Muy fuerte']); assert.deepEqual(list.map(o => o.score), [3, 2, 1, 0]); assert.deepEqual(list.map(o => !!o.best), [false, true, false, false]);
  list.forEach((o, i) => { const d = 2800 * [.1, .15, .2, .25][i]; assert.ok(o.delta <= d + 10 && o.delta > d * .85, o.name + o.delta); assert.equal(!!o.plan, o.score > 0); if (i) assert.ok(o.end < list[i - 1].end && o.rate > list[i - 1].rate); });
  assert.equal(list[1].plan.phases[0].k, 2800 - list[1].delta); assert.match(L.review(ana, S, '').list.find(o => o.score === 1).why, /gastas menos/); assert.match(L.byDelta(x, S, 600).why, /hambre/);
  const ok = mine({}, 32); assert.equal(ok.score, 2); assert.equal(ok.end, end(32)); assert.equal(L.spans(ok.plan).at(-2).b, end(32));
  assert.equal(mine({}, 22).label, 'Exigente'); assert.equal(mine({ target: 88 }, 40).label, 'Muy lento');
  const no = L.review(x, S, end(6)); assert.equal(no.mine.score, 0); assert.equal(no.mine.plan, null); assert.ok(no.reach.target > 80 && no.reach.target < 90 && no.reach.score > 1); assert.equal(no.reach.end, end(6));
  assert.equal(mine({ goal: 'ganar', target: 100 }, 8).score, 0); assert.match(mine({ maint: 2100 }, 26).why, /mínimo/);
  assert.equal(L.byDelta(x, S, 400).delta, 390); assert.equal(L.byDelta(x, S, 60), null); assert.equal(L.byDelta(x, S, 1500).score, 0);
  assert.equal(L.review({ ...ana, w: 50, h: 150, age: 75, target: 45, move: 0, days: 0, hours: 0 }, S, '').kind, 'margen');
});
test('aviso al editar una fase', () => {
  assert.match(L.phaseWarn({ from: 90, to: 80, w: 4 }), /no es realista/); assert.equal(L.phaseWarn({ from: 90, to: 85, w: 12 }), ''); assert.equal(L.phaseWarn({ from: 90, to: 90, w: 2 }), ''); assert.match(L.phaseWarn({ from: 70, to: 76, w: 4 }), /Ganar/);
});
test('planes a medida', () => {
  let n = 0; const seen = {};
  for (const sex of ['m', 'h']) for (const age of [18, 45, 70, 95]) for (const h of [148, 165, 190]) for (const w of [45, 60, 80, 130]) for (const [move, days, hours, effort] of [[0, 0, 0, 0], [1, 3, 1, 1], [3, 5, 2, 2]]) for (const [goal, dt] of [['perder', -3], ['perder', -25], ['mantener', 0], ['ganar', 6]]) for (const weeks of [0, 1, 7, 15, 16, 31, 60, 78]) {
    const x = { ...ana, sex, age, h, w, move, days, hours, effort, goal, target: w + dt, end: weeks ? L.addDays(S, weeks * 7 - 1) : '' }; if (L.checkProfile(x)) continue;
    const r = L.review(x, S, x.end), { min } = L.limits(x), all = r.kind === 'opciones' ? [r.mine, r.reach, ...r.list].filter(Boolean) : [r];
    if (r.kind === 'opciones') { assert.equal(!!r.mine, weeks > 0); assert.ok(r.list.filter(o => o.best).length <= 1); if (!weeks) assert.ok(r.reach || r.list.some(o => o.score), JSON.stringify(x)); }
    for (const o of all) { const l = o.label || r.kind; seen[l] = (seen[l] || 0) + 1; assert.equal(!!o.plan, o.score !== 0); }
    for (const o of all) if (o.plan) {
      n++; const ph = o.plan.phases, info = JSON.stringify([x, o]);
      assert.ok(ph.length && ph.length <= 12 && ph[0].from === w && ph.at(-1).from === ph.at(-1).to && ph.at(-1).to === o.target, info);
      if (o === r.mine || weeks && o === r.reach) assert.equal(L.spans(o.plan).at(-2).b, x.end, info);
      ph.forEach((p, i) => {
        assert.ok(p.k >= min && p.w >= 1 && p.w <= 52 && Number.isInteger(p.w), info); assert.ok(Math.abs(4 * p.p + 4 * p.c + 9 * p.f - p.k) <= 15, info);
        assert.equal(L.phaseWarn(p), '', info); if (i) assert.equal(p.from, ph[i - 1].to, info);
        assert.ok(goal === 'perder' ? p.to >= x.target : goal === 'ganar' ? p.to <= x.target : p.to === w, info);
      });
    }
    for (const o of all.filter(o => o.plan).slice(0, 1)) { const st = { ...L.defaultState(), profile: x, plan: o.plan }; assert.deepEqual(L.clean(JSON.parse(JSON.stringify(st))), st); }
  }
  assert.ok(n > 2000, String(n)); for (const l of ['Muy realista', 'Realista', 'Muy lento', 'Exigente', 'No es realista', 'margen', 'mantener']) assert.ok(seen[l] > 5, l + JSON.stringify(seen));
});
test('perfil del primer cuestionario', () => {
  const { move, days, hours, effort, maint, end, ...body } = ana, st = { ...L.defaultState(), profile: { ...body, act: 2 }, plan: plan(ana) }, c = L.clean(st);
  assert.deepEqual(c.plan, st.plan); assert.equal(L.limits(c.profile).min, L.limits(ana).min); assert.equal(c.profile.move, null); assert.equal('act' in c.profile, false); assert.deepEqual(L.clean(c), c);
});
test('consejos con perfil', () => {
  const t = L.addDays(S, 40), run = (x, r, k, change) => { const st = { ...L.defaultState(), profile: x, plan: plan(x) }; if (change) change(st.plan.phases[0]); fill(st, t, x.w, r, k ?? st.plan.phases[0].k); return L.advice(st, t); };
  assert.equal(run(ana, .35).d, undefined); assert.equal(run(ana, .8).d, 100); assert.equal(run(ana, .02, 1600, p => { p.k = 1600; }).d, -100);
  assert.equal(run(ana, .02, 1350, p => { p.k = 1350; }).d, undefined);
  const up = { ...ana, w: 55, goal: 'ganar', target: 60 };
  assert.equal(run(up, -.2).d, undefined); assert.ok(run(up, 0).d > 0); assert.ok(run(up, -.7).d < 0);
  const same = { ...ana, goal: 'mantener', target: 74 };
  assert.equal(run(same, 0).d, undefined); assert.ok(run(same, .5).d > 0); assert.ok(run(same, -.5).d < 0);
});
