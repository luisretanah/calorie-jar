const test = require('node:test'), assert = require('node:assert/strict'), path = require('path'), fs = require('fs');
const C = require('../core.js'), F = require('../foods.json'), M = require('../more.json'), R = require('../recipes.json');
const book = mem => { const b = C.makeBook(F, mem || {}); C.addMore(b, M); return b; };
const said = (t, mem) => C.read(book(mem), t).map(x => x.food ? [x.food.n, Math.round(x.g * x.c)] : ['?', x.phrase]);
const at = (h, d = 28) => new Date(2026, 11, d, h, 15).getTime();
const set = C.makeSettings(2000, 90);
const e = (k, p = 10, x = {}) => ({ i: C.uid(), n: 'Thing', k, p, c: 1, t: 1, ...x });

test('what is said becomes foods with amounts', () => {
  assert.deepEqual(said('two eggs, a slice of bread with butter and a coffee with milk'), [['Boiled egg', 100], ['Mixed bread', 45], ['Butter', 5], ['Coffee with milk', 240]]);
  assert.deepEqual(said('150 g chicken with rice'), [['Chicken breast', 150], ['Rice', 150]]);
  assert.deepEqual(said('pasta 200g with tomato sauce'), [['Pasta', 200], ['Tomato sauce', 125]]);
  assert.deepEqual(said('one and a half bananas'), [['Banana', 180]]);
  assert.deepEqual(said('1/2 avocado'), [['Avocado', 75]]);
  assert.deepEqual(said('half an avocado'), [['Avocado', 75]]);
  assert.deepEqual(said('1.5 slices of toast'), [['Toast', 38]]);
  assert.deepEqual(said('coffee without sugar'), [['Black coffee', 200]]);
  assert.deepEqual(said('3 scrambled eggs'), [['Scrambled eggs', 165]]);
  assert.deepEqual(said('2 brötchen mit Nutella'), [['Bread roll', 110], ['Nutella', 19]]);
  assert.deepEqual(said('sarmale with mămăligă'), [['Stuffed cabbage rolls', 100], ['Polenta', 150]]);
  assert.deepEqual(said('Greek yoghurt'), [['Greek yogurt', 150]]);
});
test('slips of the finger still find the food', () => {
  assert.deepEqual(said('bananna'), [['Banana', 120]]);
  assert.deepEqual(said('chiken breast with brocoli').map(x => x[0]), ['Chicken breast', 'Broccoli']);
});
test('a word the list does not know is shown, never dropped', () => {
  assert.deepEqual(said('flurbl with rice'), [['?', 'flurbl'], ['Rice', 150]]);
  assert.equal(C.read(book(), 'mango lassi')[0].lost, 'lassi');
});
test('the reader survives anything', () => {
  for (const t of ['', '   ', ',,,', '1', 'half', 'no', 'and and and', '9'.repeat(400), '<img src=x onerror=alert(1)>', '__proto__', 'constructor with toString', '½', 'g g g 5 kg', '🍕🍕', 'a'.repeat(5000), '((((', '1/0 egg'])
    for (const x of C.read(book(), t)) if (x.food) assert.ok(isFinite(x.g * x.c) && x.g * x.c >= 0, t);
});
test('every food name finds its own food', () => {
  const b = book();
  for (const f of F) { const r = C.read(b, f.n); assert.equal(r.length, 1, f.n + ' ' + JSON.stringify(r.map(x => x.phrase))); assert.equal(r[0].food.id, f.id, f.n); }
});
test('it learns: a corrected word, a usual portion', () => {
  let mem = {}; const b = book(), f = b.byId.get('whole-grain-bread');
  mem = C.learn(mem, 'bread', C.entry(f, 50, 2, 'slice', 1), true);
  assert.deepEqual(said('bread', mem), [['Whole-grain bread', 100]]);
  assert.deepEqual(said('3 slices of bread', mem), [['Whole-grain bread', 150]]);
});
test('the day adds up from the numbers on the screen', () => {
  const day = { b: [e(300, 20), e(51, 3)], l: [e(620, 30)], s: [{ i: 'p', ph: 1, n: 'Photo', k: 0, p: 0, t: 1 }] };
  const t = C.dayTotals(day, set);
  assert.equal(t.used, 971); assert.equal(t.left, 1029); assert.equal(t.protein, 53); assert.equal(t.photos, 1);
  assert.equal(t.meals.s.has, false);
});
test('the four shares always add up to the day', () => {
  for (let k = 1200; k <= 4000; k += 50) { const s = C.suggestShares(k); assert.equal(s.b + s.l + s.d + s.s, k); assert.ok(s.s > 0); }
  let s = set; for (const [m, v] of [['b', 900], ['l', 5000], ['d', 0], ['b', -50], ['d', 700]]) { s = C.setShare(s, m, v); assert.equal(s.share.b + s.share.l + s.share.d + s.share.s, s.kcal); assert.ok(Object.values(s.share).every(x => x >= 0)); }
});
test('the sentence does the food math, kindly', () => {
  const g = (day, h, today = true) => C.guide(C.dayTotals(day, set), set, at(h), today);
  assert.match(g({}, 8), /Breakfast can be about 500/);
  assert.match(g({}, 22), /rough guess is enough/);
  assert.equal(g({ b: [e(400)] }, 9), 'Keep 1,280 for lunch and dinner. 320 is free for something in between.');
  assert.equal(g({ b: [e(500)], l: [e(1000)] }, 14), 'Dinner can be about 500.');
  assert.match(g({ b: [e(500)], l: [e(1000)], d: [e(700)] }, 20), /^200 over for today\. One day changes little/);
  assert.match(g({}, 20, false), /That is fine/);
  for (const day of [{}, { b: [e(2500)] }, { d: [e(100)] }]) for (let h = 0; h < 24; h++) assert.doesNotMatch(g(day, h), /bad|fail|too much|warning|cheat|guilt|!/i);
});
test('a snack at 1 in the morning belongs to the evening before', () => {
  assert.equal(C.today(at(1, 29)), '2026-12-28'); assert.equal(C.today(at(4, 29)), '2026-12-29');
  assert.equal(C.addDays('2026-12-31', 1), '2027-01-01'); assert.equal(C.monday('2026-12-27'), '2026-12-21'); assert.equal(C.addDays('2026-03-28', 1), '2026-03-29');
});
test('the usual things come first, and the whole last meal can be repeated', () => {
  const b = book(), egg = b.byId.get('boiled-egg'), cof = b.byId.get('cappuccino'), days = {};
  for (let i = 1; i < 6; i++) days[C.addDays('2026-12-28', -i)] = { b: [C.entry(cof, 180, 1, 'cup', i)] };
  days['2026-12-27'].b.push(C.entry(egg, 50, 2, 'egg', 9));
  assert.deepEqual(C.again(days, 'b', '2026-12-28', 5).map(x => x.n), ['Cappuccino', 'Boiled egg']);
  assert.equal(C.lastMeal(days, 'b', '2026-12-28').list.length, 2);
  days['2026-12-28'] = { b: [C.entry(cof, 180, 1, 'cup', 99)] };
  assert.deepEqual(C.again(days, 'b', '2026-12-28', 5).map(x => x.n), ['Boiled egg']);
});
test('changing an amount computes again from the food', () => {
  const b = book(), x = C.entry(b.byId.get('toast'), 25, 1, 'slice', 1);
  assert.equal(C.rescale(x, 2, b, R).k, C.kcalOf(b.byId.get('toast'), 25, 2));
  assert.equal(C.rescale(C.recipeEntry(R[0], 1, 1), 0.5, b, R).k, Math.round(R[0].k / 2));
});
test('empty days do not count against anybody in the week', () => {
  const w = C.week({ '2026-12-21': { b: [e(1700, 80)] }, '2026-12-23': { l: [e(1500, 100)] } }, set, '2026-12-21');
  assert.deepEqual([w.n, w.kcal, w.protein], [2, 1600, 90]);
});
test('a copy that goes out comes back whole, twice without doubling', () => {
  const b = book(), st = { set, days: { '2026-12-27': { b: [C.entry(b.byId.get('toast'), 25, 2, 'slice', 5)], d: [C.guessEntry('Dinner out', 900, 34, 6)] } }, mem: { uses: { toast: 1 }, words: { bread: 'toast' }, portion: {}, own: {}, seen: {} }, miss: { flurbl: 1 } };
  const t = C.exportText(st, '0000-00-00', '9999-99-99', 'x', true), back = C.importText(t);
  assert.deepEqual(back.days, st.days); assert.deepEqual(back.set, set);
  const m = C.merge(C.merge({ set: null, days: {}, mem: {}, miss: {} }, back), back);
  assert.deepEqual(m.days, st.days); assert.equal(m.mem.words.bread, 'toast');
  const own = C.merge({ set, days: { '2026-12-27': { b: [e(1)] } }, mem: {}, miss: {} }, back); assert.equal(own.days['2026-12-27'].b.length, 2);
});
test('a broken or hostile file changes nothing it should not', () => {
  const wrap = o => C.MARK + JSON.stringify(o);
  for (const t of ['', 'hello', C.MARK, wrap(null), wrap({ app: 'other' }), wrap([])]) assert.equal(C.importText(t), null);
  const bad = C.importText(C.MARK + '{"app":"carafe","v":1,"set":{"kcal":5,"protein":1},"days":{"2026-02-31":{"b":[{"n":"x","k":1,"p":1}]},"2026-12-01":{"b":[{"n":"x","k":"9","p":1},{"n":"ok","k":1e9,"p":1},{"n":"fine","k":100,"p":1,"zz":"<b>"}],"q":[]},"__proto__":{"x":1}},"mem":{"own":{"__proto__":{"id":"a"},"a":{"id":"b","n":"x","k":1,"p":1,"u":[["g",1]]}},"words":{"constructor":"x"}}}');
  assert.equal(bad.set, null); assert.deepEqual(Object.keys(bad.days), ['2026-12-01']); assert.equal(bad.days['2026-12-01'].b.length, 1); assert.equal(bad.days['2026-12-01'].b[0].zz, undefined);
  assert.deepEqual(bad.mem.own, {}); assert.equal(({}).x, undefined);
});
test('portions read well', () => {
  assert.equal(C.many('slice'), 'slices'); assert.equal(C.many('half'), 'halves'); assert.equal(C.many('glass'), 'glasses'); assert.equal(C.many('cube of cheese'), 'cubes of cheese');
  assert.equal(C.describe({ c: 1.5, u: 'slice' }), '1½ slices'); assert.equal(C.describe({ c: 0.5, u: 'plate' }), '½ plate'); assert.equal(C.describe({ c: 1, u: 'half avocado' }), 'half avocado');
});
test('the app has no way to send anything, and never builds a page from text', () => {
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8'), app = ['app.js', 'art.js', 'core.js'].map(f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8')).join('\n');
  const csp = /Content-Security-Policy" content="([^"]+)"/.exec(html)[1];
  assert.match(csp, /default-src 'none'/); assert.match(csp, /connect-src 'self'(;|$)/); assert.match(csp, /script-src 'self'(;|$)/); assert.match(csp, /form-action 'none'/); assert.doesNotMatch(csp, /unsafe|https?:|\*/);
  assert.doesNotMatch(app, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|XMLHttpRequest|WebSocket|sendBeacon/);
  const out = [...new Set(app.match(/https?:\/\/[^'"`\s]+/g))].sort(); // the drawing namespace, and the license the food data asks to name
  assert.deepEqual(out, ['http://www.w3.org/2000/svg', 'https://creativecommons.org/licenses/by/4.0/']);
  assert.equal(app.match(/\bfetch\(/g).length, 1); assert.match(app, /window\.top !== window\.self/);
});

test('every quick pick and every starter exists in the food list', () => {
  const app = fs.readFileSync(path.join(__dirname, '../app.js'), 'utf8'), S = new Function('return ' + app.match(/const STARTERS = (\{[\s\S]*?\});/)[1])();
  for (const s of C.SLOTS) { assert.ok(S[s].length >= 10, s); for (const i of S[s]) assert.ok(F.some(f => f.id === i), i); }
});

test('the offline copy holds every file the page needs', () => {
  const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8'), sw = read('sw.js'), html = read('index.html');
  const files = new Function('return ' + sw.match(/const FILES = (\[[\s\S]*?\]);/)[1])();
  for (const f of files) if (f !== './') assert.ok(fs.existsSync(path.join(root, f)), f);
  const need = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(m => m[1]).concat([...read('app.js').matchAll(/get\('([^']+)'\)/g)].map(m => m[1]));
  for (const f of need) assert.ok(files.includes(f), f + ' is missing offline');
});

test('spoken text has no commas, and no word disappears', () => {
  const b = book(), says = s => C.read(b, s).map(r => (r.food ? r.food.n : '?') + (r.lost ? ' (' + r.lost + ')' : ''));
  assert.deepEqual(says('two eggs toast with butter coffee with milk'), ['Boiled egg', 'Toast', 'Butter', 'Coffee with milk']);
  assert.deepEqual(says('rice beans plantain fried egg'), ['Rice', 'Black beans', 'Plantain', 'Fried egg']);
  assert.deepEqual(says('tuna sandwich'), ['Tuna sandwich']); assert.deepEqual(says('egg salad'), ['Egg salad']);
  assert.deepEqual(says('rice blorp plantain'), ['Rice (blorp)', 'Plantain']); assert.deepEqual(says('blorp rice'), ['Rice (blorp)']);
  assert.deepEqual(says('rice blorp plantain zork'), ['Rice (blorp)', 'Plantain (zork)']);
  assert.equal(C.read(b, 'one egg and a half')[0].c, 1.5); assert.equal(C.read(b, 'a banana and a half, an apple')[0].c, 1.5);
  assert.deepEqual(says('zwei scheiben brot mit butter'), ['Mixed bread', 'Butter']); assert.equal(C.read(b, 'zwei scheiben brot mit butter')[0].c, 2);
});

test('the week to send holds no target and nothing learned, the copy to keep holds everything', () => {
  const st = { set, days: { '2026-12-28': { b: [e(300, 20)] } }, mem: { uses: { 'red-wine': 214 }, portion: {}, words: {}, own: {}, seen: {} }, miss: { blorp: 1 } };
  const data = t => JSON.parse(t.slice(t.lastIndexOf(C.MARK) + C.MARK.length)), week = C.exportText(st, '2026-12-22', '2026-12-28', 'x'), copy = C.exportText(st, '0000-00-00', '9999-99-99', 'x', true);
  assert.deepEqual(Object.keys(data(week)).sort(), ['app', 'days', 'from', 'miss', 'to', 'v']); assert.doesNotMatch(week, /red-wine/);
  assert.deepEqual(data(copy).set, set); assert.equal(data(copy).mem.uses['red-wine'], 214);
});
test('a hostile copy cannot lock a screen or spoil the next copy', () => {
  const file = C.MARK + JSON.stringify({ app: 'carafe', v: 1, days: { '2026-12-28': { b: [{ i: '\ud800', n: 'x', k: 1, p: 1, f: 'toString', g: 10, r: 'valueOf' }, { i: 'a/b?', n: C.MARK, k: 2, p: 1 }] } } }), back = C.importText(file), l = back.days['2026-12-28'].b;
  for (const x of l) { assert.match(x.i, /^[a-z0-9-]{1,40}$/); assert.equal(x.f, undefined); assert.equal(x.r, undefined); }
  for (const n of [C.MARK, 'x\n' + C.MARK]) { const st = { set, days: { '2026-12-28': { b: [{ ...e(5), i: 'a1', n }] } }, mem: {}, miss: {} }; assert.equal(C.importText(C.exportText(st, '0', '9', 'x', true)).days['2026-12-28'].b.length, 1); }
});
test('a release reaches the phone: the version is the fingerprint of the files', () => {
  assert.equal(fs.readFileSync(path.join(__dirname, '../sw.js'), 'utf8').match(/VERSION = '([^']+)'/)[1], require('../tools/stamp.js').version(), 'run: node tools/stamp.js');
});

test('a bare large number means grams, and nothing is accepted that a restart would drop', () => {
  const b = book(), one = s => C.read(b, s)[0];
  assert.equal(one('chicken 200').g * one('chicken 200').c, 200); assert.equal(one('200 rice').g, 200); assert.equal(one('200 milliliters of milk').g, 200); assert.equal(one('20 almonds').c, 20);
  const r = one('40 plates of pasta'); assert.equal(C.cleanEntry(C.entry(r.food, r.g, r.c, r.u, 1)), null);
  for (const s of ['two eggs', 'chicken 200', 'half a pizza', '3 kg of melon']) { const x = one(s), en = C.entry(x.food, x.g, x.c, x.u, 1); assert.deepEqual(C.cleanEntry(en), en, s); }
});
