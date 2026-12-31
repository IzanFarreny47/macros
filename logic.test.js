import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from './logic.js';
import { BASIC } from './foods.js';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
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
  assert.equal(L.planWeight(pl, S), 90); assert.ok(Math.abs(L.planWeight(pl, '2026-05-25') - 85) < 1e-9); assert.equal(L.planWeight(pl, '2027-01-01'), 80);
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
// Menú inventado para las pruebas.
const ing = (alimento, g, ajuste, pieza) => ({ alimento, g, ajuste, ...(pieza ? { pieza } : {}) });
const sample = { macros: 'menu', nombre: 'Prueba', platos: [
  { dia: 'todos', comida: 'Desayuno', nombre: 'Tostadas', ingredientes: [ing('Pan integral', 90, 'hidratos'), ing('Queso fresco batido 0 %', 250, 'proteina'), ing('Almendras', 20, 'grasa'), ing('Kiwi', 75, 'fijo', 75)] },
  { dia: 'todos', comida: 'comida', nombre: 'Merluza con quinoa', nota: 'Al horno', ingredientes: [ing('Merluza', 260, 'proteina'), ing('Quinoa', 90, 'hidratos'), ing('Aceite de oliva', 15, 'grasa'), ing('Espinacas', 150, 'fijo')] },
  { dia: 'todos', comida: 'cena', nombre: 'Revuelto', ingredientes: [ing('Huevo', 165, 'proteina', 55), ing('Pan blanco', 80, 'hidratos'), ing('Aceite de oliva', 10, 'grasa')] },
  { dia: 'Miércoles', comida: 'cena', nombre: 'Seitán', ingredientes: [{ ...ing('Seitán', 180, 'proteina'), kcal: 121, proteina: 24, hidratos: 4, grasa: 1 }, ing('Boniato', 300, 'hidratos'), ing('Aceite de oliva', 15, 'grasa')] }] };
const readMenu = (x = sample) => L.readShared('Aquí tienes:\n```json\n' + JSON.stringify(x) + '\n```', BASIC).menu;
const goal = (k, p, f) => ({ start: S, phases: [{ w: 10, k, p, c: 200, f }] });
test('leer un menú', () => {
  const m = readMenu(); assert.equal(m.dishes.length, 4); assert.equal(m.dishes[3].d, 2); assert.equal(m.dishes[3].items[0].food.k, 121);
  assert.deepEqual(L.dishesOn(m, 2).map(x => x.n), ['Tostadas', 'Merluza con quinoa', 'Seitán']); assert.deepEqual(L.dishesOn(m, 0).map(x => x.n), ['Tostadas', 'Merluza con quinoa', 'Revuelto']);
  assert.deepEqual(L.readShared(L.shareMenu(m), BASIC).menu, m);
  const bad = (o, re) => assert.throws(() => readMenu({ ...sample, platos: [{ ...sample.platos[0], ...o }] }), re);
  bad({ ingredientes: [ing('Kriptonita', 50, 'fijo')] }, /No conozco «Kriptonita»/); bad({ dia: 'ayer' }, /día/); bad({ comida: 'brunch' }, /desayuno/); bad({ ingredientes: [ing('Kiwi', -5, 'fijo')] }, /gramos/); bad({ ingredientes: [ing('Kiwi', 5, 'otro')] }, /ajuste/); bad({ ingredientes: [] }, /no tiene platos/);
  assert.throws(() => L.readShared('hola', BASIC), /leer/); assert.throws(() => L.readShared('{"v":1}', BASIC), /no es un menú/); assert.match(L.menuPrompt(BASIC), /Pechuga de pollo/); assert.throws(() => L.readShared(L.menuPrompt(BASIC), BASIC), /instrucciones/);
  assert.equal(L.readShared('Copia este mensaje y pégalo en Menú.\n' + L.shareMenu(m), BASIC).menu.dishes.length, 4);
});
test('cantidades del menú para cada persona', () => {
  const m = readMenu();
  for (const [k, p, f] of [[2300, 150, 68], [2000, 130, 60], [1550, 108, 46]]) {
    const { fit } = L.menuDay(m, goal(k, p, f), S); assert.ok(fit.ok && Math.abs(fit.avg.k - k) < k * .02 && Math.abs(fit.avg.p - p) < 8, JSON.stringify([k, p, f, fit]));
  }
  const a = L.menuDay(m, goal(2300, 150, 68), S), b = L.menuDay(m, goal(1550, 108, 46), S), g = (x, i, j) => x.dishes[i].items[j].g;
  assert.ok(g(a, 1, 1) > g(b, 1, 1)); assert.equal(g(a, 1, 3), 150); assert.equal(g(b, 1, 3), 150); assert.equal(g(a, 2, 0) % 55, 0); assert.ok(g(b, 2, 0) >= 55); assert.equal(g(a, 1, 1) % 5, 0);
  assert.equal(L.fitMenu(m, { k: 5000, p: 300, f: 150 }).ok, false);
});
test('lista de la compra', () => {
  const m = readMenu(), A = goal(2300, 150, 68), B = goal(1550, 108, 46), one = L.shopping(m, [A], S), two = L.shopping(m, [A, B], S), get = (l, n) => l.find(x => x.food.n.startsWith(n))?.g || 0;
  assert.equal(get(two, 'Kiwi'), 75 * 14); assert.equal(get(two, 'Quinoa'), get(one, 'Quinoa') + get(L.shopping(m, [B], S), 'Quinoa')); assert.equal(get(one, 'Huevo') % 55, 0); assert.ok(get(one, 'Seitán') > 0);
  // Si alguien cambia de fase a mitad de semana, la compra lo tiene en cuenta.
  const change = { start: S, phases: [{ w: 1, k: 1550, p: 108, c: 200, f: 46 }, { w: 5, k: 2300, p: 150, c: 200, f: 68 }] }; assert.ok(get(L.shopping(m, [change], L.addDays(S, 4)), 'Quinoa') > get(L.shopping(m, [B], S), 'Quinoa'));
});
test('compartir objetivo y guardar menú', () => {
  const { person } = L.readShared(L.sharePerson('Ana <b>', old().plan), BASIC); assert.equal(person.n, 'Ana <b>'); assert.deepEqual(Object.keys(person.plan.phases[0]), ['w', 'k', 'p', 'c', 'f']); assert.equal(L.phaseAt(person.plan, S).k, 2400);
  assert.throws(() => L.readShared('{"macros":"persona","n":"x"}', BASIC), /falta algo/); assert.equal(L.readShared(L.sharePerson('x', goal(500, 50, 20)), BASIC).person.plan.phases[0].k, 1200);
  assert.deepEqual(L.readShared(JSON.stringify(old()), BASIC), { backup: old() });
  const st = { ...old(), name: 'Yo', menu: readMenu(), family: [person], shop: { from: S, ok: ['b1'] } }; assert.deepEqual(L.clean(JSON.parse(JSON.stringify(st))), st);
  const before = old(); for (const k of ['name', 'menu', 'family', 'shop', 'tips', 'sent']) delete before[k]; assert.deepEqual(L.clean(before), old());
  assert.equal(L.clean({ ...st, menu: { dishes: 'x' } }).menu, null); assert.deepEqual(L.clean({ ...st, family: [{ n: 'z' }] }).family, []);
});
test('números escritos a mano', () => {
  for (const [s, n] of [['2.300', 2300], ['12.345', 12345], ['2.300,5', 2300.5], ['1 500', 1500], ['1500', 1500], ['82.6', 82.6], ['82,6', 82.6], ['0.125', .125], ['1,250', 1.25], [',5', .5], ['7,', 7], ['0', 0]]) assert.equal(L.parseES(s), n, s);
  for (const s of ['', '12abc', '-5', '1.2.3', '.', null]) assert.ok(Number.isNaN(L.parseES(s)), String(s)); assert.equal(L.num('1.125'), 1.125);
});
test('última cantidad usada', () => {
  const e = (id, g) => ({ g, per: { id } }), days = { '2026-03-01': [e('a', 80)], '2026-03-03': [e('a', 120), e('a', 90), { g: 0, per: null }], '2026-03-04': [e('b', 50)] };
  assert.equal(L.lastGrams(days, 'a'), 90); assert.equal(L.lastGrams(days, 'c'), 0); assert.equal(L.lastGrams({}, 'a'), 0);
});
// La app abre siempre desde la copia guardada: si cambia un archivo y no la versión, nadie recibiría el cambio.
test('sw.js: la versión corresponde a los archivos', () => {
  const sw = readFileSync('sw.js', 'utf8'), h = createHash('sha256');
  for (const f of sw.match(/'[\w-]+\.(html|css|js|webmanifest|png)'/g)) h.update(readFileSync(f.slice(1, -1), 'latin1').replace(/\r/g, ''));
  const want = 'macros-' + h.digest('hex').slice(0, 8); assert.equal(sw.match(/C = '([^']+)'/)[1], want, `pon C = '${want}' en sw.js`);
});
test('platos del menú por apuntar', () => {
  const it = id => ({ food: { id } }), e = (m, id) => ({ m, per: { id } }), D = [{ m: 1, items: [it('pollo'), it('aceite')] }, { m: 1, items: [it('ensalada'), it('aceite')] }, { m: 3, items: [it('aceite')] }];
  const f = es => L.missing(D, es).map(r => r.map(x => x.food.id).join());
  assert.deepEqual(f([]), ['pollo,aceite', 'ensalada,aceite', 'aceite']); assert.deepEqual(f([e(1, 'ensalada'), e(1, 'aceite')]), ['pollo,aceite', '', 'aceite']);
  assert.deepEqual(f([e(1, 'pollo'), { m: 1, per: null }]), ['aceite', 'ensalada,aceite', 'aceite']); assert.deepEqual(f([e(1, 'pollo'), e(1, 'aceite'), e(1, 'ensalada'), e(1, 'aceite'), e(3, 'aceite')]), ['', '', '']);
});
test('los días apuntados a medias no cuentan', () => {
  const t = L.addDays(S, 40), st = old(); fill(st, t, 80, 0, 2400); assert.equal(L.advice(st, t).d, -150);
  for (let i = 1; i <= 40; i += 2) st.days[L.addDays(t, -i)] = [{ k: 1100, p: 50, c: 1, f: 1 }];
  assert.equal(L.expenditure(st, t), null); assert.equal(L.advice(st, t).d, undefined); assert.match(L.advice(st, t).t, /apunta la comida entera/);
});
test('ritmo con pesos salteados', () => {
  const t = '2026-04-20', w = {}; for (const i of [0, 1, 2, 14, 15, 16]) w[L.addDays(t, -i)] = 80 + i * .1; assert.ok(Math.abs(L.rate(w, t) - .7) < 1e-9);
  const v = {}; for (const i of [4, 5, 6, 14, 15, 16]) v[L.addDays(t, -i)] = 80 + i * .1; assert.ok(Math.abs(L.rate(v, t) - .7) < 1e-9);
});
test('ajustar cambia también las fases siguientes', () => {
  const st = old(), k = st.plan.phases.map(p => p.k), t = '2026-05-26'; L.adjust(st, t, -150); const n = st.plan.phases.map(p => p.k);
  assert.equal(n[0], k[0]); assert.deepEqual(n.slice(1), k.slice(1).map(x => x - 150)); assert.deepEqual(st.plan.phases.map(p => p.adj), ['', t, '', '']);
  for (let i = 0; i < 9; i++) L.adjust(st, t, -150); assert.ok(st.plan.phases.slice(1).every(p => p.k === L.MIN_CUT));
});
test('resumen semanal', () => {
  const st = L.defaultState(), T = '2026-03-23', day = (i, k, d = T) => { st.days[L.addDays(d, -i)] = [{ k, p: k / 20, c: 0, f: 0 }]; }, ph = (n, w, from, to, k, p) => ({ n, w, from, to, k, p, c: 200, f: 60, adj: '' });
  st.plan = { start: S, phases: [ph('A', 12, 80, 74, 2000, 140), ph('B', 4, 74, 74, 2400, 120)] };
  assert.deepEqual(L.weekSummary(st, T), { n: 0, low: 0, food: null, weight: null });
  [2100, 1900, 2000, 2200, 1400, 0, 1800].forEach((k, i) => k && day(7 - i, k)); day(0, 900);
  assert.deepEqual(L.weekSummary(st, T), { n: 5, low: 1, food: { k: 2000, p: 100, changed: false, goal: { k: 2000, p: 140 } }, weight: null });
  for (let i = 0; i <= 21; i++) st.weights[L.addDays(S, i)] = 80 - .5 * i / 7; const w = L.weekSummary(st, T).weight; assert.ok(Math.abs(w.now - w.plan) < 1e-9 && Math.abs(w.prev - w.now - .5) < 1e-9);
  L.adjust(st, '2026-03-21', -150); assert.equal(L.weekSummary(st, T).food.goal, null); st.plan.phases[0].adj = '';
  for (let i = 1; i <= 7; i++) day(i, 2200, '2026-05-28'); const f = L.weekSummary(st, '2026-05-28').food; assert.equal(f.changed, true); assert.ok(f.goal.k > 1850 && f.goal.k < 2400);
});
test('avisar de reenviar las calorías', () => {
  const st = L.defaultState(); assert.equal(L.needsSend(st), ''); st.menu = readMenu(); assert.equal(L.needsSend(st), 'nunca'); st.family = [{ n: 'a', plan: st.plan }]; assert.equal(L.needsSend(st), '');
  st.sent = L.planMark(st.plan); st.plan.phases[0].n = 'Otro'; st.plan.phases[0].from = 71; assert.equal(L.needsSend(st), ''); st.plan.phases[0].k = 2100; assert.equal(L.needsSend(st), 'cambio');
  assert.equal(L.clean(JSON.parse(JSON.stringify(st))).sent, st.sent); st.sent = '-'; assert.equal(L.needsSend(st), '');
  assert.equal(L.readShared(L.sharePerson('Ana', st.plan, S), BASIC).person.f, S); assert.ok(!('f' in L.readShared(L.sharePerson('Ana', st.plan, 'x'), BASIC).person));
});
test('el mismo menú en todos los móviles', () => {
  const one = (alimento, x = {}) => JSON.stringify({ macros: 'menu', nombre: 'm', platos: [{ comida: 'comida', nombre: 'p', ingredientes: [{ alimento, g: 100, ...x }] }] }), v = { kcal: 200, proteina: 8, hidratos: 15, grasa: 12 };
  const mine = [{ id: 'z', n: 'Hummus casero con pimiento', b: '', k: 330, p: 5, c: 10, f: 30, s: 0 }, ...BASIC], food = (t, l = BASIC) => L.readShared(t, l).menu.dishes[0].items[0].food;
  assert.equal(food(one('Hummus casero', v), mine).k, 200); assert.equal(food(one('Hummus casero'), mine).k, 330); assert.equal(food(one('Lentejas')).n, 'Lentejas (crudas)'); assert.equal(food(one('Pechuga de pollo')).n, 'Pechuga de pollo (cruda)'); assert.equal(food(one('Huevo', v)).k, 143);
  assert.throws(() => food(one('Pechuga')), /No conozco/); const m = L.readShared(one('Hummus casero', v), mine).menu; assert.equal(L.menuCode(L.readShared(L.shareMenu(m), BASIC).menu), L.menuCode(m)); assert.match(L.menuCode(m), /^[0-9A-Z]{4}$/);
});
test('una copia con huecos se puede recuperar', () => {
  const x = JSON.parse(JSON.stringify(old())); x.days[S] = [null, { id: 'a', n: 'x', m: 1, k: 100 }]; x.meals = [null]; x.plan.phases.push(null); const c = L.clean(x); assert.equal(c.days[S].length, 1); assert.equal(c.plan.phases.length, 4);
});
