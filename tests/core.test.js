const test = require('node:test'), assert = require('node:assert/strict'), path = require('path'), fs = require('fs');
const C = require('../core.js'), F = require('../foods.json'), M = require('../more.json'), R = require('../recipes.json'), X = require('../shop.json');
let shop = null; const store = mem => { const b = book(mem); b.shop = shop = shop || C.makeShop(X); return b; };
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
test('a cappuccino is the one with 100 ml of Oatly Barista, unless milk is named', () => {
  const b = book(), c = t => C.read(b, t).map(x => [x.food.n, x.u, C.kcalOf(x.food, x.g, x.c), C.protOf(x.food, x.g, x.c)]);
  for (const t of ['cappuccino', 'a capuccino', 'Cappuccino with Oatly', 'cappuccino with oatly barista', 'oat milk cappuccino', 'cappuccino with 100ml oatly', 'cappuccino without sugar', 'cappuccino no sugar']) assert.deepEqual(c(t), [['Cappuccino with Oatly', 'cup', 61, 1]], t);
  assert.deepEqual(c('cappuccino with milk').map(x => x[0]), ['Cappuccino with milk']);
  assert.deepEqual(c('two cappuccinos').map(x => x[2]), [123]);
  assert.deepEqual(c('100 ml oatly').map(x => [x[0], x[2]]), [['Oatly Barista', 61]]);
  assert.deepEqual(c('two eggs and a cappuccino').map(x => x[0]), ['Boiled egg', 'Cappuccino with Oatly']);
});
test('a product from the store is found by its brand, in English or German', () => {
  const b = store(), c = t => C.read(b, t).map(x => x.food ? x.food.n : '?' + x.phrase), one = (t, re, g) => { const x = C.read(b, t); assert.equal(x.length, 1, t + ' ' + c(t)); assert.match(x[0].food.n, re, t); if (g) assert.equal(Math.round(x[0].g * x[0].c), g, t); assert.equal(x[0].lost, undefined, t); };
  for (const t of ['ja skyr', 'skyr ja', 'skyr from ja', 'Ja! Skyr']) one(t, /^ja! Skyr Natur$/); one('ja skyr 200 g', /^ja! Skyr/, 200); one('200g skyr from ja', /^ja! Skyr/, 200);
  one('barilla spaghetti', /^Barilla Spaghetti/); one('rewe bio milk', /^REWE Bio .*Vollmilch/); one('ja butter', /^ja! Butter$/); one('2 slices harry vollkornbrot', /^Harry .*brot/i); one('ja cottage cheese', /Körniger Frischkäse/); one('toffifee', /^Toffifee/);
  assert.deepEqual(c('two eggs, ja skyr with a banana'), ['Boiled egg', 'ja! Skyr Natur', 'Banana']);
  assert.doesNotMatch(c('rügenwalder schinken')[0], /vegan/i);
  one('ja eier', /Eier/, 50); one('ja feta', /Hirtenkäse/, 30); one('ja reis', /Reis, dry$/); one('ja thunfisch', /^ja! Thunfisch/); one('a plate of barilla penne', /^Barilla .*Penne.*, dry$/); assert.doesNotMatch(c('ja eier')[0], /Spätzle/); // the food itself, not a dish with its name in it; a pack is not a portion
  assert.deepEqual(c('milram kräuterquark'), ['Herb quark']); assert.equal(C.read(b, 'milram kräuterquark')[0].lost, 'milram'); assert.equal(c('ja rote linsen').length, 1); assert.deepEqual(c('ja skyr banana'), ['ja! Skyr Natur', 'Banana']); // never counted twice
});
test('one ordinary word never becomes a product, only a word that is the product', () => {
  const b = store(), n = t => C.read(b, t).map(x => x.food ? x.food.n : '?' + x.phrase); C.addMore(b, require('../more.json'));
  for (const t of ['two eggs my mama made', 'an egg with love', 'two beers with the team', 'pasta at home with friends', 'eggs for me and mark']) assert.ok(!C.read(b, t).some(x => x.food && C.far(x.food)), t + ': ' + n(t));
  for (const [t, re] of [['two eggs and toffifee', /^Toffifee/], ['coffee and knoppers', /^Knoppers/], ['mama noodles', /^Mama /], ['kinder', /^Kinder/]]) assert.match(n(t).pop(), re, t);
});
test('the portion of a product is one a person would eat or drink', () => {
  const b = store(), x = C.read(b, 'ja kakao')[0]; if (x.food && /kakao/i.test(x.food.n)) assert.ok(C.kcalOf(x.food, x.g, x.c) > 100, x.food.n + ' ' + C.kcalOf(x.food, x.g, x.c));
  assert.equal(C.describe({ u: 'plate, cooked', c: 2 }), '2 plates, cooked');
});
test('pasta and rice from a pack: its numbers are for the dry food, a plate is cooked', () => {
  const b = store(), k = t => { const x = C.read(b, t)[0]; return C.kcalOf(x.food, x.g, x.c); }; const plain = k('pasta');
  for (const t of ['barilla spaghetti', 'ja spaghetti', 'rewe spaghetti', 'barilla penne']) { const x = C.read(b, t)[0]; assert.match(x.food.n, /, dry$/, t); assert.match(x.u, /cooked/, t); assert.ok(Math.abs(k(t) - plain) < 15, t + ' ' + k(t)); }
  assert.ok(Math.abs(k('ja reis') - k('rice')) < 15); for (const t of ['rewe reiswaffeln', 'ja mehl', 'ja chips']) assert.doesNotMatch(C.read(b, t)[0].food.n, /, dry$/, t);
});
test('a word that only looks like more than one is one; German words for everyday food are known', () => {
  const b = book(), x = t => C.read(b, t); for (const t of ['snickers', 'mars', 'keks', 'gyros', 'pils', 'schnapps']) { assert.equal(x(t).length, 1, t); assert.equal(x(t)[0].c, 1, t); }
  assert.equal(x('mars')[0].food.n, 'Chocolate bar'); assert.equal(x('2 snickers')[0].c, 2); assert.equal(x('eggs')[0].c, 2);
  for (const [t, n] of [['eier', 'Boiled egg'], ['milch', 'Milk'], ['kekse', 'Cookie'], ['pilze', 'Mushrooms'], ['tee', 'Black coffee'], ['gnocchi', 'Gnocchi'], ['rote linsen', 'Lentils'], ['basmati reis', 'Rice']]) assert.equal(x(t)[0].food.n, n, t);
});
test('the store never pushes a plain word aside', () => {
  const a = book(), b = store(), c = (k, t) => C.read(k, t).map(x => [x.food ? x.food.n : '?', x.food && Math.round(x.g * x.c), x.lost]);
  for (const f of F) for (const t of [f.n, 'a ' + f.n, '200 g ' + f.n, ...f.a]) assert.deepEqual(c(b, t), c(a, t), t);
  for (const t of ['two eggs, a slice of bread with butter and a coffee with milk', 'pasta 200g with tomato sauce', 'half an avocado', 'cappuccino without sugar', 'light yogurt', 'a big salad with feta', 'milka', 'nutella', 'rewe', 'the best pasta', 'chiken breast with brocoli', 'flurbl with rice', '3 scrambled eggs']) assert.deepEqual(c(b, t), c(a, t), t);
  for (const t of ['', ',,,', 'ja', 'ja ja ja', 'ja 200 g', 'rewe rewe', '__proto__', 'constructor ja', '🍕 ja', 'ja '.repeat(150), '1/0 ja skyr']) for (const x of C.read(b, t)) if (x.food) assert.ok(isFinite(x.g * x.c) && x.g * x.c >= 0, t);
});
test('the choices from the store: its own brands first, nothing of another kind, portions that make sense', () => {
  const b = store(); for (const t of ['skyr', 'milk', 'bread', 'butter', 'cottage cheese', 'yogurt']) { const l = C.shopSearch(b, t, 4); assert.equal(l.length, 4, t); assert.match(l[0].n, /^(ja!|REWE)/, t + ': ' + l.map(x => x.n)); const f = b.byId.get(b.phrase.get(C.keyOf(t))); for (const x of l) assert.ok(Math.abs(x.k - f.k) < 15 || (x.k > f.k * 0.5 && x.k < f.k * 2), t + ' ' + x.n); }
  for (const x of b.shop.items.filter((x, i) => i % 40 === 0)) { const f = C.food(b, x.id); assert.ok(f.u.length >= 1 && f.u.every(u => u[0] && u[1] > 0 && u[1] <= 1500), x.n); assert.ok(C.cleanMem({ seen: { [f.id]: f } }).seen[f.id], x.n); }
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
  for (const t of ['', '   ', ',,,', '1', 'half', 'no', 'and and and', '9'.repeat(400), '<img src=x onerror=alert(1)>', '__proto__', 'constructor with toString', 'constructor egg', 'valueOf toString banana', '½', 'g g g 5 kg', '🍕🍕', 'a'.repeat(5000), '((((', '1/0 egg'])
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
  const b = book(), egg = b.byId.get('boiled-egg'), cof = b.byId.get('cappuccino-with-oatly'), days = {};
  for (let i = 1; i < 6; i++) days[C.addDays('2026-12-28', -i)] = { b: [C.entry(cof, 180, 1, 'cup', i)] };
  days['2026-12-27'].b.push(C.entry(egg, 50, 2, 'egg', 9));
  assert.deepEqual(C.again(days, 'b', '2026-12-28', 5).map(x => x.n), ['Cappuccino with Oatly', 'Boiled egg']);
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
  assert.deepEqual(out, ['http://www.w3.org/2000/svg', 'https://creativecommons.org/licenses/by/4.0/', 'https://opendatacommons.org/licenses/odbl/1-0/', 'https://world.openfoodfacts.org']);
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
test('one more and one less count in whole things, a weight moves by ten', () => {
  const b = book(), said = t => { const r = C.read(b, t)[0]; return C.entry(r.food, r.g, r.c, r.u, 1); }, say = e => e && C.describe(e), up = e => C.more(e, 1, b, R), down = e => C.more(e, -1, b, R);
  const cup = said('a cappuccino'), two = up(cup); assert.equal(say(two), '2 cups'); assert.ok(Math.abs(two.k - 2 * cup.k) <= 1); assert.equal(two.i, cup.i); assert.deepEqual(down(two), cup); assert.equal(down(cup), null);
  assert.equal(say(up(said('three scrambled eggs'))), '4 eggs'); assert.equal(say(down(said('two scrambled eggs'))), '1 egg'); assert.equal(say(said('one scrambled egg')), 'one egg'); assert.equal(down(said('one scrambled egg')), null);
  assert.equal(say(up(said('200 g rice'))), '210 g'); assert.equal(say(down(said('15 g butter'))), '10 g'); assert.equal(down(said('10 g butter')), null);
  assert.equal(say(up(said('half an avocado'))), '1 avocado'); assert.equal(say(up(up(said('half an avocado')))), '1½ avocados'); assert.equal(say(up(C.rescale(cup, 1.5, b, R))), '2 cups'); assert.equal(say(up(C.rescale(cup, 0.5, b, R))), '1 cup');
  const g = C.guessEntry('Pizza', 850, 32, 1); assert.equal(up(g).k, 1700); assert.equal(say(up(g)), '2 × a guess'); assert.equal(down(up(g)).k, 850); assert.equal(up(C.recipeEntry(R[0], 1, 1)).k, R[0].k * 2);
  assert.equal(say(up({ ...cup, u: 'double cheeseburger' })), '2 double cheeseburgers'); assert.equal(up({ ...cup, u: '100 calorie package' }).c, 2); // the number belongs to the name
  for (const u of ['200 g', '2 eggs']) { const m = up({ i: 'x', n: 'From a copy', k: 100, p: 5, c: 1, t: 1, u }); assert.equal(m.k, 200); assert.ok(C.cleanEntry(m)); } // no weight came with it
  for (const f of b.byId.values()) for (const u of f.u) { const e = C.entry(f, u[1], 1, u[0], 1), m = up(e); assert.ok(m && m.k >= e.k && C.cleanEntry(m), f.n + ' ' + u[0]); assert.ok(!/NaN|undefined|null/.test(say(m)), say(m)); assert.ok(Math.abs((down(m) || e).k - e.k) <= 1 || /^half/.test(u[0]), f.n + ' ' + u[0]); }
});
test('two coffees on one day do not make a second tile, and what is written down is not offered again', () => {
  const b = book(), cup = c => { const r = C.read(b, 'a cappuccino')[0]; return C.entry(r.food, r.g, c, r.u, 1); }, days = { '2026-03-01': { b: [cup(1)] }, '2026-03-02': { b: [cup(2)] }, '2026-03-03': { b: [cup(1)] } };
  const offer = C.again(days, 'b', '2026-03-04', 6); assert.equal(offer.length, 1); assert.equal(offer[0].c, 1);
  assert.equal(C.again({ ...days, '2026-03-04': { b: [cup(3)] } }, 'b', '2026-03-04', 6).length, 0);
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

/* ---------- learning ---------- */
const dayOf = (...rows) => { const o = {}; for (const [s, ...es] of rows) o[s] = es; return o; };
const ate = (id, k = 200, p = 20) => { const f = F.find(x => x.id === id); return { i: C.uid(), n: f.n, k, p, f: id, g: 100, c: 1, u: 'portion', t: 1 }; };
const D0 = '2026-12-28', back = n => C.addDays(D0, -n), mid = C.makeSettings(1500, 95);
test('what is eaten often moves its recipes up, what is not wanted is never suggested', () => {
  const none = C.tastes({}, {}, R, D0), days = {}; for (let i = 1; i < 12; i++) days[back(i)] = dayOf(['d', ate('salmon')]);
  const T = C.tastes(days, {}, R, D0), at = (t, id) => C.ideas(R, t, 'd', 600, '').findIndex(r => r.id === id);
  assert.ok(at(T, 'salmon-tray') < 2, 'salmon first'); assert.ok(at(T, 'salmon-tray') <= at(none, 'salmon-tray')); assert.equal(C.why(R.find(r => r.id === 'salmon-tray'), T), 'You often have salmon'); assert.equal(C.why(R.find(r => r.id === 'tofu-curry'), T), '');
  const no = C.tastes(days, { skip: { 'salmon-tray': 1 } }, R, D0); assert.equal(at(no, 'salmon-tray'), -1);
  for (let i = 0; i < 30; i++) { const p = C.makeDay(R, mid, no, 'x' + i); assert.ok(![p.b, p.l, p.d, p.s].includes('salmon-tray')); }
  assert.equal(C.why(R.find(r => r.id === 'light-ragu'), C.tastes({}, { love: { 'light-ragu': 1 } }, R, D0)), 'One you love');
});
test('a dish from yesterday is not suggested again today', () => {
  const days = { [back(1)]: { d: [C.recipeEntry(R.find(r => r.id === 'light-ragu'), 1, 1)] } }, T = C.tastes(days, {}, R, D0), l = C.ideas(R, T, 'd', 600, D0);
  assert.ok(l.findIndex(r => r.id === 'light-ragu') > l.length - 4);
});
test('an idea always fits into what is left, and later meals keep their share', () => {
  const T = C.tastes({}, {}, R, D0), noon = at(12), t = C.dayTotals({ b: [e(400)] }, mid), n = C.nextMeal(t, mid, noon);
  assert.equal(n.slot, 'l'); assert.ok(n.room <= t.left - mid.share.d); for (const r of C.ideas(R, T, 'l', n.room, '')) assert.ok(r.k <= n.room);
  assert.equal(C.nextMeal(C.dayTotals({ b: [e(300)], l: [e(500)], d: [e(400, 80)] }, mid), mid, at(20)), null, 'protein is in, nothing more is offered');
  assert.equal(C.nextMeal(C.dayTotals({ b: [e(300)], l: [e(500)], d: [e(400, 10)] }, mid), mid, at(20)).slot, 's');
  assert.equal(C.nextMeal(t, mid, at(1)), null); assert.deepEqual(C.ideas(R, T, 'd', 200, ''), []);
});
test('a whole day stays inside the number, for many people and many days', () => {
  const T = C.tastes({}, {}, R, D0), seen = new Set();
  for (const [k, p] of [[1200, 80], [1300, 90], [1500, 95], [1600, 90], [1800, 110], [2100, 130], [2600, 150], [3300, 160], [4000, 200]]) for (let i = 0; i < 25; i++) {
    const s = C.makeSettings(k, p), plan = C.makeDay(R, s, T, D0 + i), es = ['b', 'l', 'd', 's'].map(x => C.planEntry(plan, x, R, 1)), sum = es.reduce((a, x) => a + x.k, 0), pr = es.reduce((a, x) => a + x.p, 0);
    assert.ok(sum <= k, k + ': ' + sum); assert.ok(sum >= k * 0.8, k + ' too little: ' + sum); assert.ok(pr >= p, k + ' protein ' + pr); assert.notEqual(plan.l, plan.d); if (k === 1500) seen.add([plan.b, plan.l, plan.d, plan.s].join());
    assert.deepEqual(C.cleanPlan({ ...plan, day: D0 }), { day: D0, c: plan.c, b: plan.b, l: plan.l, d: plan.d, s: plan.s });
  }
  assert.ok(seen.size > 15, 'another day is another day: ' + seen.size);
  const every = Object.fromEntries(R.map(r => [r.id, 1])); assert.ok(C.makeDay(R, mid, C.tastes({}, { skip: every }, R, D0), 'a'), 'also when nothing is wanted');
});
test('the shopping list adds up and says nothing about the person', () => {
  const a = R.find(r => r.id === 'eggs-toast'), b = R.find(r => r.id === 'spinach-omelet'), l = C.shopping([[a, 2], [b, 2]]);
  assert.deepEqual(l.buy.find(x => x[0] === 'Egg').slice(0, 2), ['Egg', '8 eggs']); assert.ok(l.home.includes('Olive oil')); assert.doesNotMatch(JSON.stringify(l), /kcal|calor|protein"/i);
  const all = C.shopping(R.map(r => [r, 1])), names = new Set(R.flatMap(r => r.ing.map(i => i[0]))); assert.equal(all.buy.length + all.home.length, names.size, 'nothing is lost');
});
test('the usual meal is found only when it is usual', () => {
  const days = {}; for (const i of [1, 2, 4]) days[back(i)] = dayOf(['b', ate('skyr'), ate('banana')]); assert.equal(C.usualMeal(days, 'b', D0).n, 3);
  delete days[back(4)]; assert.equal(C.usualMeal(days, 'b', D0), null); assert.equal(C.usualMeal({}, 'b', D0), null);
});
test('what it has learned adds up', () => {
  const days = { [back(0)]: dayOf(['b', ate('boiled-egg', 143, 12)], ['l', ate('chicken-breast', 193, 36)]), [back(1)]: dayOf(['l', ate('chicken-breast', 193, 36)], ['d', C.recipeEntry(R.find(r => r.id === 'chicken-rice'), 1, 1)]), [back(40)]: dayOf(['b', ate('banana', 100, 1)]) };
  const l = C.likes(days, { love: { edamame: 1 }, skip: { 'cod-beans': 1, gone: 1 } }, R, D0); assert.equal(l.days, 2); assert.equal(l.sources[0].n, 'Chicken'); assert.equal(Math.round(l.sources[0].g * 2), 36 + 36 + R.find(r => r.id === 'chicken-rice').p); assert.equal(l.meals.l.top[0].c, 2);
  assert.equal(l.love.length, 1); assert.equal(l.skip.length, 1); assert.equal(l.meals.b.times, 1, 'only the last four weeks');
});
test('the week to send says what it holds, and holds no target', () => {
  const days = { [D0]: dayOf(['l', ate('chicken-breast')]) }, mem = { uses: { 'red-wine': 214 }, portion: {}, words: {}, own: {}, seen: {}, love: { edamame: 1 }, skip: {} }, t = C.exportText({ set: mid, days, mem, miss: {} }, back(6), D0, 'x', false, C.likes(days, mem, R, D0));
  assert.match(t, /Most often, lunch: Chicken breast \(1\)/); assert.match(t, /Recipes to love: Edamame/); assert.doesNotMatch(t, /1500|1,500|red-wine/); assert.equal(C.importText(t).days[D0].l.length, 1); assert.deepEqual(C.importText(t).mem.love, {});
});
test('hostile tastes and plans are cleaned', () => {
  const m = C.cleanMem(JSON.parse('{"love":{"edamame":1,"__proto__":1,"toString":1,"a b":1,"x":2},"skip":"no"}')); assert.deepEqual(m.love, { edamame: 1 }); assert.deepEqual(m.skip, {});
  for (const p of [null, 1, {}, { day: D0, c: 1 }, { day: 'x', c: 1, b: 'a', l: 'a', d: 'a', s: 'a' }, { day: D0, c: 99, b: 'a', l: 'a', d: 'a', s: 'a' }, { day: D0, c: 1, b: '../x', l: 'a', d: 'a', s: 'a' }, { day: D0, c: 1, b: 'constructor', l: 'a', d: 'a', s: 'a' }]) assert.equal(C.cleanPlan(p), null);
  const T = C.tastes({ [D0]: { b: [{ i: 'a', n: 'constructor __proto__ toString', k: 1, p: 1, r: 'constructor', c: 1 }] } }, {}, R, D0); assert.ok(Number.isFinite(C.rate(R[0], T, ''))); assert.deepEqual(C.kin('constructor toString'), []);
});
test('a meal that is not written down comes before anything free', () => {
  const t = C.dayTotals({ b: [e(300)] }, mid); assert.match(C.guide(t, mid, at(17), true), /Keep \d+ for dinner\. If you had lunch, a rough guess is enough\./); assert.match(C.guide(t, mid, at(12), true), /free for something in between/);
});
test('the running day is shown but not averaged', () => {
  const w = C.week({ '2026-12-28': { b: [e(100)] }, '2026-12-29': { b: [e(1000)] } }, mid, '2026-12-28', '2026-12-29'); assert.equal(w.n, 1); assert.equal(w.kcal, 100); assert.equal(w.days[1].used, 1000);
});
test('the week to send holds no clock times, and comes back without doubling', () => {
  const T = new Date(2026, 11, 27, 21, 43, 12).getTime(), days = { '2026-12-27': { d: [{ ...C.guessEntry('Pizza', 900, 30, T) }] } }, st = { set: mid, days, mem: {}, miss: {} };
  const t = C.exportText(st, back(6), D0, 'x', false, C.likes(days, {}, R, D0)), e = JSON.parse(t.split(C.MARK)[1]).days['2026-12-27'].d[0];
  assert.equal(e.t, undefined); assert.match(e.i, /^w-[a-z0-9]+$/); assert.ok(!t.includes(T.toString(36)) && !t.includes(String(T)));
  const once = C.merge(st, C.importText(t)); assert.equal(once.days['2026-12-27'].d.length, 1);
  const empty = C.merge({ set: mid, days: {}, mem: {}, miss: {} }, C.importText(t)), full = C.exportText(st, '0000-00-00', '9999-99-99', 'x', true); assert.equal(empty.days['2026-12-27'].d.length, 1);
  assert.equal(C.merge(empty, C.importText(full)).days['2026-12-27'].d.length, 1); assert.equal(C.importText(full).days['2026-12-27'].d[0].t, T, 'the copy to keep stays whole');
});
test('nobody\'s week or copy lies in this folder', () => {
  const root = path.join(__dirname, '..'), bad = [], look = d => { for (const x of fs.readdirSync(d, { withFileTypes: true })) { if (x.name === '.git' || x.name === 'node_modules') continue; const f = path.join(d, x.name); if (x.isDirectory()) look(f); else if (/^calorie-jar-(week|copy)/.test(x.name) || new RegExp(C.MARK + '\\s*\\{').test(fs.readFileSync(f, 'utf8'))) bad.push(x.name); } }; look(root);
  assert.deepEqual(bad, []); assert.match(fs.readFileSync(path.join(root, '.gitignore'), 'utf8'), /^calorie-jar-\*\.txt$/m);
});
test('a recipe is never loved and unwanted at once, and the phone decides', () => {
  const f = m => ({ days: {}, mem: { uses: {}, portion: {}, words: {}, own: {}, seen: {}, love: {}, skip: {}, ...m }, miss: {}, set: null }), go = (phone, file) => { const m = C.merge({ set: mid, days: {}, mem: phone, miss: {} }, f(file)).mem; return [Object.keys(m.love), Object.keys(m.skip)]; };
  assert.deepEqual(go({ love: { edamame: 1 } }, { skip: { edamame: 1 } }), [['edamame'], []]); assert.deepEqual(go({ skip: { edamame: 1 } }, { love: { edamame: 1 } }), [[], ['edamame']]); assert.deepEqual(go({}, { love: { edamame: 1 }, skip: { edamame: 1 } }), [[], ['edamame']]);
});
