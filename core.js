/* Calorie Jar: all the arithmetic and all the word reading, without any screen.
   Runs in the browser and in Node (tests/core.test.js). No network, no storage. */
(function (root) {
'use strict';
const SLOTS = ['b', 'l', 'd', 's'];
const NAMES = { b: 'Breakfast', l: 'Lunch', d: 'Dinner', s: 'In between' };
const DAY_ENDS = 3; // a snack at 1 in the morning still belongs to the evening before
const LIMITS = { kcal: [1200, 4000], protein: [30, 250] };

/* ---------- days ---------- */
const pad = n => String(n).padStart(2, '0');
const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parseDay = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const isDay = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && iso(parseDay(s)) === s;
function today(now) { const d = new Date(now); d.setHours(d.getHours() - DAY_ENDS); return iso(d); }
function addDays(s, n) { const d = parseDay(s); d.setDate(d.getDate() + n); return iso(d); }
const monday = s => addDays(s, -((parseDay(s).getDay() + 6) % 7));
function slotNow(now) { const h = new Date(now).getHours(); return h < DAY_ENDS ? 's' : h < 11 ? 'b' : h < 16 ? 'l' : h < 22 ? 'd' : 's'; }

/* ---------- the numbers ---------- */
/* a starting split: a quarter, about a third, about a third, and the rest in between */
function suggestShares(kcal) {
  const r = x => Math.round(x / 10) * 10, b = r(kcal * 0.25), l = r(kcal * 0.32), d = r(kcal * 0.32);
  return { b, l, d, s: kcal - b - l - d };
}
function setShare(set, slot, value) { // what one meal gives up goes to "in between", so the sum always holds
  const sh = { ...set.share }, others = ['b', 'l', 'd'].filter(x => x !== slot).reduce((a, x) => a + sh[x], 0);
  sh[slot] = Math.max(0, Math.min(value, set.kcal - others)); sh.s = set.kcal - others - sh[slot];
  return { ...set, share: sh };
}
function makeSettings(kcal, protein) { return { kcal, protein, share: suggestShares(kcal) }; }

/* ---------- a day in numbers ---------- */
const real = e => !e.ph;
function sum(list, key) { return (list || []).filter(real).reduce((a, e) => a + e[key], 0); }
function dayTotals(day, set) {
  const out = { used: 0, protein: 0, meals: {}, photos: 0, logged: false };
  for (const s of SLOTS) {
    const list = (day && day[s]) || [], k = sum(list, 'k'), p = sum(list, 'p');
    out.meals[s] = { k, p, share: set.share[s], pShare: Math.round(set.protein * set.share[s] / set.kcal), has: list.some(real), photo: list.some(e => e.ph) };
    out.used += k; out.protein += p; out.photos += list.filter(e => e.ph).length;
    if (list.some(real)) out.logged = true;
  }
  out.left = set.kcal - out.used;
  return out;
}
const fmt = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const listWords = a => a.length < 2 ? a.join('') : a.length === 2 ? a.join(' and ') : a.slice(0, -1).join(', ') + ', and ' + a[a.length - 1];

/* One sentence that does the food math. */
function guide(t, set, now, isToday) {
  if (!isToday) return t.logged ? fmt(t.used) + ' that day, of ' + fmt(set.kcal) + '.' : 'Nothing written down that day. That is fine.';
  const h = new Date(now).getHours(), late = h < DAY_ENDS, ends = { b: 11, l: 16, d: 24 };
  const open = ['b', 'l', 'd'].filter(s => !t.meals[s].has && !late && h < ends[s]);
  const missed = ['b', 'l', 'd'].filter(s => !t.meals[s].has && (late || h >= ends[s]));
  const low = a => listWords(a.map(s => NAMES[s].toLowerCase()));
  if (!t.logged) return h >= DAY_ENDS && h < 11 ? 'The jar is full. Breakfast can be about ' + fmt(set.share.b) + '.'
    : 'Nothing written down yet. A rough guess is enough, tap a glass.';
  if (t.left < 0) return fmt(-t.left) + ' over for today. One day changes little, tomorrow the jar is full again.';
  if (open.length) {
    const keep = open.reduce((a, s) => a + set.share[s], 0), free = t.left - keep;
    if (missed.length) return 'Keep ' + fmt(Math.min(keep, Math.max(0, t.left))) + ' for ' + low(open) + '. If you had ' + low(missed) + ', a rough guess is enough.';
    if (free > 20) return 'Keep ' + fmt(keep) + ' for ' + low(open) + '. ' + fmt(free) + ' is free for something in between.';
    if (free >= -20) return 'What is left is for ' + low(open) + '.';
    return low(open).replace(/^./, c => c.toUpperCase()) + (open.length > 1 ? ' together' : '') + ' can be about ' + fmt(t.left) + '.';
  }
  if (missed.length) return 'No ' + low(missed).replace(' and ', ' or ') + ' written down. If you had it, a rough guess is enough.';
  return t.left < 20 ? 'That was the day, right on your number.' : fmt(t.left) + ' is still free today.';
}

/* ---------- words ---------- */
const bare = o => Object.assign(Object.create(null), o); // so that "constructor" is a word like any other
const NUM = bare({ a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, dozen: 12, half: 0.5, quarter: 0.25, couple: 2, few: 3, double: 2, ein: 1, eine: 1, zwei: 2, drei: 3 });
const FRAC = bare({ '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 });
const JOIN = new Set(['and', 'with', 'plus', 'then', 'also', 'on', 'in', 'or', '&', 'und', 'mit']);
const SKIP = new Set(['rote', 'roter', 'grune', 'gruner', 'gelbe', 'of', 'the', 'some', 'i', 'had', 'ate', 'drank', 'my', 'for', 'was', 'were', 'it', 'about', 'around', 'maybe', 'little', 'bit', 'homemade', 'fresh', 'warm', 'cold', 'today', 'breakfast', 'lunch', 'dinner', 'snack', 'just', 'x', 'at', 'to', 'from', 'more', 'another', 'plain', 'normal', 'regular', 'eat', 'eaten', 'have', 'having', 'didnt', 'much', 'only', 'really', 'very', 'like', 'drink', 'so', 'we', 'me', 'this', 'that', 'morning', 'evening', 'night', 'yes', 'ok', 'um', 'uh', 'delicious', 'nice', 'good', 'leftover', 'leftovers', 'organic', 'crispy', 'spicy', 'tasty', 'steamed', 'cooked', 'grilled', 'hot']);
const NOT = new Set(['no', 'without', 'not', 'ohne']);
const UNIT = bare({ slice: 1, piece: 1, cup: 1, glass: 1, bowl: 1, plate: 1, handful: 1, tablespoon: 1, teaspoon: 1, scoop: 1, can: 1, bottle: 1, portion: 1, pot: 1, bar: 1, row: 1, mug: 1, ball: 1, layer: 1, splash: 1, spoonful: 1, leg: 1, bag: 1, cone: 1, roll: 1 });
const UNITALIAS = bare({ tbsp: 'tablespoon', tbs: 'tablespoon', tsp: 'teaspoon', spoon: 'tablespoon', spoonful: 'tablespoon', pc: 'piece', pcs: 'piece', serving: 'portion', container: 'pot', tub: 'pot', dish: 'plate', scheibe: 'slice', scheiben: 'slice', mug: 'cup', tin: 'can', shot: 'espresso' });
const SIZE = bare({ small: 'small', big: 'large', large: 'large', medium: 'medium', thick: 'thick', thin: 'thin', mini: 'small', huge: 'large' });
const plain = s => s.toLowerCase().replace(/ß/g, 'ss').normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
const ONE = new Set(['snickers', 'mars', 'keks', 'gyros', 'pils', 'schnapps']); // these end in s, but one is one
function stem(w) {
  if (ONE.has(w)) return w;
  if (w === 'yoghurt' || w === 'joghurt' || w === 'yoghurts') return 'yogurt';
  if (w.length > 4 && w.endsWith('ies')) return w.slice(0, -3) + 'y';
  if (w.length > 4 && /(oes|shes|ches|sses|xes)$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}
const toks = s => plain(s).replace(/['’]s\b/g, '').replace(/['’.]/g, '').split(/[^a-z0-9%&½¼¾⅓⅔]+/).filter(Boolean);
const keyOf = s => toks(s).map(stem).join(' ');
function near(a, b, max) { // small edit distance, for typing slips
  if (Math.abs(a.length - b.length) > max) return false;
  let p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const c = [i]; let best = i;
    for (let j = 1; j <= b.length; j++) { c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); best = Math.min(best, c[j]); }
    if (best > max) return false; p = c;
  }
  return p[b.length] <= max;
}

/* The word book: food names, other names, own foods, and what was corrected before. */
function makeBook(foods, mem) {
  mem = mem || {};
  const byId = new Map(), phrase = new Map(), single = [];
  const add = (k, id, force) => { if (k && (force || !phrase.has(k))) { phrase.set(k, id); if (!k.includes(' ') && k.length > 3) single.push(k); } };
  const own = Object.values(mem.own || {});
  for (const f of [...own, ...foods]) byId.set(f.id, f);
  for (const f of foods) add(keyOf(f.n), f.id, true);
  for (const f of foods) for (const a of f.a || []) add(keyOf(a), f.id);
  for (const f of own) add(keyOf(f.n), f.id, true);
  for (const [k, id] of Object.entries(mem.words || {})) if (byId.has(id)) add(k, id, true);
  return { byId, phrase, single, foods, own, mem, more: [], moreById: new Map(), shop: null };
}
function addMore(book, rows) { // the long list, only used when the short one has no answer
  book.more = rows.map(r => ({ id: 'x' + r[0], n: r[1], k: r[2], p: r[3], u: r[4], key: ' ' + keyOf(r[1]) + ' ' }));
  book.moreById = new Map(book.more.map(f => [f.id, f]));
}
const food = (book, id) => book.byId.get(id) || (book.mem.seen || {})[id] || book.moreById.get(id) || (book.shop && asFood(book, book.shop.byId.get(id))) || null;
const far = f => /^(x\d|off-)/.test(f.id); // from one of the two long lists, not from our own

/* ---------- products with a brand, from Open Food Facts ----------
   { house: [store brands], brands: [names], items: [[barcode, name, brand, kcal, protein, portion on the label or 0, pack or 0], ...] }, the most scanned first */
const AFTER = new Set(['mit', 'in', 'im', 'aus', 'auf', 'with']);
function makeShop(data) { // made once, it does not change
  const house = new Set(data.house.map(keyOf)), brands = data.brands.map(keyOf), first = new Map(), items = [], byId = new Map();
  const common = w => w in NUM || SKIP.has(w) || JOIN.has(w) || NOT.has(w) || UNIT[w] || SIZE[w] || PLAINLY.has(w) || w.length < 2; // "two", "a", and "light" are brands somewhere, but here they are words
  data.items.forEach((r, i) => {
    const b = brands[r[2]] || '', key = keyOf(r[1]), x = { id: 'off-' + r[0], n: r[1], b: b.split(' '), w: key.split(' '), key, k: r[3], p: r[4], s: r[5], q: r[6], at: i / data.items.length, house: house.has(b) };
    const cut = x.w.findIndex((t, j) => j > 0 && AFTER.has(t)); x.h = cut > 0 ? x.w.slice(0, cut) : x.w; x.mit = cut > 0; // "Thunfisch Filets | in eigenem Saft": what it is stands before the small word
    items.push(x); byId.set(x.id, x); if (!b || common(x.b[0])) return;
    const l = first.get(x.b[0]); if (l) l.push(x); else first.set(x.b[0], [x]);
  });
  return { items, byId, first, house: new Set([...house].flatMap(b => b.split(' '))), memo: new Map() };
}
const PLAINLY = new Set(['natur', 'natural', 'nature', 'original', 'klassisch', 'classic', 'pur', 'fein', 'deutsche', 'frische', 'die', 'der', 'das', 'mit', 'und', 'aus', 'in', 'im', 'bio', 'g', 'ml']); // words that make no other product of it
const heads = x => x.h.filter(w => !PLAINLY.has(w) && !x.b.includes(w) && w.length > 2 && !/^\d/.test(w)).slice(-2);
const headFood = (book, x) => { const l = heads(x); return l.length ? (l[1] && (book.phrase.get(l.join(' ')) || book.phrase.get(l.join('')))) || book.phrase.get(l[l.length - 1]) : null; }; // "körniger Frischkäse", "Milch Reis": two words can be one food
const DRY = 'Rice, pasta, potatoes'; // the packs of these show the calories dry, a plate of them is cooked
const PASTA = /nudel|spaghett|pasta|penne|fusilli|linguin|tagliatell|rigaton|farfall|tortiglion|makkaron|maccheron|conchigl|spirell|orecchiett/, NOTDRY = /waffel|schupfnudel|cake|kuchen|cracker|chip|riegel|crisp|snack|mehl|flour|knusper|puff|drink|musli|sauce|sosse|suppe|chicken|hahnchen|kase|paste/;
const VEGAN = /\b(vegan|veggie|vegetari|pflanzlich|plant)/;
const fits = (t, words) => { let best = 9; for (const x of words) { if (x === t) return 0; if (t.length > 3 && x.endsWith(t)) best = Math.min(best, 0.3); else if (t.length > 2 && x.startsWith(t)) best = Math.min(best, 1); } return best; }; // German puts the thing itself at the end: "Markenbutter" is a butter, "Butterkäse" is not
const allFit = (ts, x) => { let s = 0; for (const t of ts) { if (!x.key.includes(t)) return 9; s += fits(t, x.w); if (s > 8) return 9; } return s; };
function shopHits(book, list, q, own) { // every word has to fit; a food may also stand under its German name ("milk", "milch")
  const out = [], names = new Map(), german = rest => {
    const k = rest.join(' '); if (!names.has(k)) { const f = book.byId.get(book.phrase.get(k)); names.set(k, f && f.a && f.k > 0 ? { f, as: f.a.map(a => keyOf(a).split(' ')).filter(a => a.every(t => t.length > 2)) } : null); } return names.get(k);
  };
  for (const x of list) {
    const rest = q.filter(t => !x.b.includes(t)); let s = 0, by = rest;
    if (rest.length && !(x.house && rest.every(t => PLAINLY.has(t)))) {
      s = allFit(rest, x); const g = german(rest), near = g && x.k > g.f.k * 0.5 && x.k < g.f.k * (g.f.c === DRY ? 3.2 : 2); if (s > 0 && near) for (const a of g.as) { const v = allFit(a, { w: x.h, key: x.h.join(' ') }) + 2.2; if (v < s) { s = v; by = a; } } if (s > 8) continue;
      if (g) { // the numbers of the plain food, and the last word before "mit" or "in", say whether it is that food at all: "Eier Spätzle" are not eggs
        const off = !(near || Math.abs(x.k - g.f.k) < 15) || (g.f.c !== DRY && Math.abs(x.p - g.f.p) > Math.max(3, 0.45 * Math.max(x.p, g.f.p))), id = headFood(book, x), other = id && id !== g.f.id;
        if (off && other) continue; s += (off ? 2 : 0) + (other ? 1.5 : 0) + (g.f.c === DRY && x.k > 300 && NOTDRY.test(x.key) ? 2 : 0);
      }
    } else if (x.house) continue;
    out.push([s + x.h.filter(w => !x.b.includes(w) && !PLAINLY.has(w) && !/^\d+$/.test(w) && !by.some(t => w.includes(t))).length * 0.6 + (x.mit && !q.some(t => AFTER.has(t)) ? 1.2 : 0) + x.at * 1.5 - (x.house ? own || 1.5 : 0) + (VEGAN.test(x.key) && !VEGAN.test(q.join(' ')) ? 2 : 0), x]);
  }
  return out.sort((a, b) => a[0] - b[0]).map(o => o[1]);
}
const best = (book, id, list, q) => { const m = book.shop.memo, k = id + '|' + q.join(' '); if (!m.has(k)) { if (m.size > 2000) m.clear(); m.set(k, shopHits(book, list, q)[0] || null); } return m.get(k); }; // the same words are read again with every letter
const named = (q, x) => x.w.every(t => x.b.includes(t) || q.includes(t) || PLAINLY.has(t)); // the word is the product ("toffifee"), not one word of its name ("friends", "love", "mama")
function branded(book, w, i, before) { // the longest run of words from here on that names a product of a brand
  const list = book.shop && book.shop.first.get(w[i]); if (!list) return null;
  for (let n = Math.min(7, w.length - i); n > 0; n--) {
    const run = w.slice(i, i + n); if (!runs(run, w[i + n])) continue;
    const q = [...before, ...run].filter(t => !JOIN.has(t) && !SKIP.has(t)), known = list.filter(x => (w[i].length > 6 || x.b.every(t => run.includes(t))) && (n === w.length || named(q, x) || q.some(t => !x.b.includes(t)))), x = known.length && q.length && best(book, 'b' + (n === w.length ? '!' : '') + (w[i].length > 6 ? '' : run.length + run.join(' ')), known, q);
    if (x && w[i + n] && !/^\d/.test(w[i + n]) && !JOIN.has(w[i + n]) && !SKIP.has(w[i + n])) { // another word follows: fine after a whole food ("ja skyr banana"), else the two belong together and only a part was understood ("ja rote linsen")
      const rest = q.filter(t => !x.b.includes(t) && !PLAINLY.has(t)), l = heads(x), end = l[l.length - 1] || ''; const two = rest[rest.length - 1] + ' ' + w[i + n], turned = w[i + n] + ' ' + rest[rest.length - 1];
      if (!rest.length || book.phrase.has(two) || book.phrase.has(turned) || !(end.endsWith(rest[rest.length - 1]) || book.phrase.has(rest.join(' ')))) continue;
    }
    if (x) return { x, n };
  }
  return null;
}
const runs = (run, next) => !JOIN.has(run[run.length - 1]) && !SKIP.has(run[run.length - 1]) && !run.some((t, j) => /^\d/.test(t) && /^(g|gr|gram|ml|kg|l)$/.test(run[j + 1] || (j === run.length - 1 && next) || '')); // "200 g" is an amount, not a part of the name
const exact = (q, x) => allFit(q, x) <= 0.3 * q.length && (q.length > 1 || q[0].length > 4 || x.w.includes(q[0])); // for words without a brand: whole words only, never "best" for "beste"
function unbranded(book, w, i) { // "ristorante pizza salami": no brand, no plain food, but a name on a pack
  if (!book.shop || w[i].length < 4 || book.shop.house.has(w[i])) return null;
  for (let n = Math.min(5, w.length - i); n > 1; n--) { const run = w.slice(i, i + n); if (run.some(t => JOIN.has(t) || SKIP.has(t) || t.length < 3) || !runs(run, w[i + n])) continue; const x = best(book, 'u', book.shop.items, run), next = w[i + n]; if (x && exact(run, x) && (!next || JOIN.has(next) || SKIP.has(next) || (heads(x).pop() || '').endsWith(run[n - 1]))) return { x, n }; }
  return null;
}
function shopSearch(book, text, n, strict, sole) { // for the choices under a food, the store's own first, then one per brand; strict: when nothing else knows the word
  if (!book.shop) return [];
  const q = toks(text).filter(t => !SKIP.has(t) && !JOIN.has(t) && !/^\d/.test(t)).map(stem); if (!q.length || q.every(t => book.shop.house.has(t))) return [];
  const k = 's|' + q.join(' '), m = book.shop.memo; if (!m.has(k)) { const f = book.byId.get(book.phrase.get(q.join(' '))), hits = shopHits(book, book.shop.items, q, 3).filter(x => !f || Math.abs(x.k - f.k) < 15 || (x.k > f.k * 0.5 && x.k < f.k * (f.c === DRY ? 3.2 : 2))), seen = new Set(), one = hits.filter(x => { const b = x.b.join(' '); return !seen.has(b) && seen.add(b); }); m.set(k, [...new Set([...one, ...hits])].slice(0, 12)); }
  return m.get(k).filter(x => !strict || (exact(q, x) && (sole || q.length > 1 || named(q, x)))).slice(0, n).map(x => asFood(book, x));
}
const RAW = new Set(['Bread and breakfast', 'Spreads and sweet things', 'Milk, cheese and eggs', 'Meat, fish and protein', 'Snacks and sweets', 'For cooking']);
function asFood(book, x) { // portions: the one on the label, then those of the plain food it is, then the pack
  if (!x) return null; let base = null, place = 99, len = 0; const own = x.w.filter(t => !x.b.includes(t)), words = own.length ? own : x.w; // "Bürger" makes maultaschen, not burgers
  const cooked = x.k > 300 && x.k < 390 && x.p >= 5 && !NOTDRY.test(x.key) && [headFood(book, x), PASTA.test(x.h.join(' ')) && book.phrase.get('pasta'), ...x.h.map(w => book.phrase.get(w))].map(i => i && book.byId.get(i)).find(f => f && f.c === DRY && f.k > 90 && f.k < 200);
  if (cooked) { const u = cooked.u.slice(0, 2).map(([a, g]) => [a + ', cooked', Math.round(g * cooked.k / x.k)]); return { id: x.id, n: x.n + ', dry', k: x.k, p: x.p, u: [...u, ['100 g', 100], ...(x.q && Math.abs(x.q - 100) > 1 ? [['whole pack', x.q]] : [])] }; }
  for (const f of book.foods) if (Math.abs(x.k - f.k) < 4 || (x.k > f.k * 0.55 && x.k < f.k * 1.6)) for (const nm of [f.n, ...(f.a || [])]) {
    const ws = keyOf(nm).split(' '), l = ws.join('').length; if (l < 3) continue; const at = ws.map(t => words.findIndex(y => y === t || (t.length > 3 && y.endsWith(t)))); if (at.some(i => i < 0)) continue;
    const first = Math.min(...at); if (first < place || (first === place && l > len)) { base = f; place = first; len = l; }
  }
  const u = [], add = (a, g) => { if (g > 0 && u.length < 5 && !u.some(y => y[0] === a || Math.abs(y[1] - g) < 1)) u.push([a, g]); };
  const pack = base && x.s > 150 && x.s > 1.6 * base.u[0][1] && RAW.has(base.c); // a "portion" of 250 g of feta is the pack
  const powder = base && x.k < 120 && x.s < 0.25 * base.u[0][1]; // 25 g of cocoa powder, but the calories of the cup made of it
  if (x.s && !pack && !powder) add('portion', x.s); if (base) for (const [a, g] of base.u.slice(0, 3)) add(a, g); if (!u.length && x.k > 400) add('30 g', 30); if (!u.length) add('100 g', 100); if (x.q || pack) add('whole pack', x.q || x.s); add('100 g', 100);
  return { id: x.id, n: x.n, k: x.k, p: x.p, u };
}
function search(book, text, n, sole) {
  const q = toks(text).filter(w => !SKIP.has(w) && !JOIN.has(w) && !NOT.has(w) && !(w in NUM) && !/^\d/.test(w)).map(stem);
  if (!q.length) return [];
  const uses = book.mem.uses || {}, out = [];
  const rate = (f, names, base) => {
    let best = 0;
    for (const nm of names) {
      const w = nm.split(' ');
      const hit = q.every((t, i) => w.some(x => x === t || (x.startsWith(t) && (i === q.length - 1 || t.length > 3))));
      if (hit) best = Math.max(best, 10 - Math.min(6, w.length - q.length) + (w[0].startsWith(q[0]) ? 3 : 0) + (nm === q.join(' ') ? 6 : 0));
    }
    if (best) out.push([best + base + Math.min(6, uses[f.id] || 0), f]);
  };
  for (const f of book.own) rate(f, [keyOf(f.n)], 5);
  for (const f of book.foods) rate(f, [keyOf(f.n), ...(f.a || []).map(keyOf)], 2);
  if (out.length < n) for (const f of book.more) if (q.every((t, i) => f.key.includes(' ' + t + (i < q.length - 1 ? ' ' : '')))) rate(f, [f.key.trim()], -8);
  if (!out.length) shopSearch(book, text, n, true, sole).forEach((f, i) => out.push([n - i, f]));
  if (!out.length && q.length === 1 && q[0].length > 3) {
    for (const k of book.single) if (!ONE.has(k) && near(q[0], k, q[0].length > 7 ? 2 : 1)) out.push([1, food(book, book.phrase.get(k))]);
  }
  const seen = new Set();
  return out.sort((a, b) => b[0] - a[0] || a[1].n.length - b[1].n.length).map(x => x[1]).filter(f => f && !seen.has(f.id) && seen.add(f.id)).slice(0, n);
}

/* portion for a food from what was said, or from the last time, or the usual one */
function choosePortion(book, f, said) {
  const pref = (book.mem.portion || {})[f.id];
  if (said.c >= 50 && !said.unit && !said.g) said = { ...said, g: Math.min(said.c, 3000), gu: 'g' }; // "chicken 200" means grams, nobody eats 200 pieces
  if (said.g) return { g: said.g, c: 1, u: fmt(said.g) + ' ' + said.gu, free: true };
  const lab = f.u.map(u => u[0].toLowerCase().split(/[^a-z]+/).map(stem));
  let i = -1; const want = [said.size, said.unit].filter(Boolean);
  if (want.length) {
    i = lab.findIndex(l => want.every(w => l.includes(w)));
    if (i < 0 && said.unit) i = lab.findIndex(l => l.includes(said.unit));
    if (i < 0 && said.size) i = lab.findIndex(l => l.includes(said.size));
    if (i < 0 && said.unit === 'tablespoon') return { g: 15, c: said.c || 1, u: 'tablespoon' };
    if (i < 0 && said.unit === 'teaspoon') return { g: 5, c: said.c || 1, u: 'teaspoon' };
  }
  if (said.c === 0.5 && !want.length) { const h = lab.findIndex(l => l[0] === 'half'); if (h >= 0) return { g: f.u[h][1], c: 1, u: f.u[h][0] }; }
  if (i < 0 && !want.length && pref) return { g: pref.g, c: said.c || pref.c, u: pref.u };
  if (i < 0) i = 0;
  let c = said.c;
  const n = keyOf(f.n).split(' ').pop();
  const m = /^(two|three|five|six|eight|ten)\b/.exec(f.u[i][0]);
  if (!c) c = said.plural && !m && lab[i].includes(n) ? 2 : 1;
  // "scrambled eggs: two eggs" said with a number
  if (m && said.c) { const one = f.u[i][1] / NUM[m[1]]; return { g: one * said.c, c: 1, u: said.c === 1 ? 'one ' + single(f.u[i][0].slice(m[1].length + 1)) : fmt2(said.c) + f.u[i][0].slice(m[1].length) }; }
  return { g: f.u[i][1], c, u: f.u[i][0] };
}
const fmt2 = c => { const w = Math.floor(c), r = Math.round((c - w) * 100) / 100, s = r === 0.5 ? '½' : r === 0.25 ? '¼' : r === 0.75 ? '¾' : r ? String(r).slice(1) : ''; return (w || !s ? String(w) : '') + s; };

const DISH = new Set(['sandwich', 'salad', 'burger', 'soup', 'pie', 'pudding', 'wrap', 'taco', 'burrito', 'curry', 'stew', 'risotto', 'casserole', 'omelet', 'cake', 'muffin', 'cookie', 'smoothie', 'noodle']);

/* Reads "two eggs, a slice of bread with butter and a coffee with milk". */
function read(book, text) {
  const out = [];
  const words = Object.keys(NUM).filter(k => NUM[k] >= 1 && k.length > 2).join('|');
  const clean = text
    .replace(new RegExp('\\b(\\d+|' + words + ')\\s+and\\s+a\\s+half\\b', 'gi'), (m, a) => String((NUM[a.toLowerCase()] || Number(a)) + 0.5))
    .replace(/\b(an?|one|two|three)\s+([a-z]+)\s+and\s+a\s+half\s*(?=$|[,;.\n])/gi, (m, a, x) => (NUM[a.toLowerCase()] + 0.5) + ' ' + x) // "an egg and a half"
    .replace(/\b(\d+)\s+(\d)\/(\d)\b/g, (m, a, x, y) => String(Number(a) + x / y)).replace(/\b(\d)\/([2-9])\b/g, (m, x, y) => String(Math.round(x / y * 100) / 100))
    .replace(/(\d)[.,](\d)/g, '$1·$2').replace(/(^|\W)ja!/gi, '$1ja'); // the brand is written with its mark
  for (const seg of clean.split(/[,;\n.!?]+/)) {
    const raw = plain(seg.replace(/·/g, '.')).replace(/\bmillilit(er|re)s?\b/g, 'ml').replace(/\bgramm\b/g, 'g').replace(/\b(liters?|litres?)\b/g, 'l').replace(/(\d)\s*(g|gr|gram|grams|ml|kg|l)\b/g, '$1 $2').replace(/(\d)\s*[x×]\s*/g, '$1 ').replace(/['’]/g, '').split(/[^a-z0-9.%&½¼¾⅓⅔]+/).filter(Boolean);
    const w = raw.map(stem);
    let said = {}, unknown = [], neg = false, i = 0, group = [], before = '';
    const late = () => { // "pasta 200 g": an amount that came after its food
      const last = out[out.length - 1];
      if ((said.c || said.g) && last && last.food && group.length && !last.said.c && !last.said.g) { Object.assign(last, line(book, last.food, { ...last.said, ...said }, last.phrase)); said = {}; }
    };
    const flush = () => { // words nobody knew: try the whole group once in the long list, else keep them as one open line
      if (unknown.length) {
        const all = unknown.join(' '), whole = group.length ? null : search(book, all, 1, !out.length && unknown.length === w.length)[0];
        if (whole) out.push(line(book, whole, said, all));
        else if (!group.length) out.push({ phrase: all, food: null, said });
        else out[out.length - 1].lost = [out[out.length - 1].lost, all].filter(Boolean).join(', '); // a word after a known food: shown, never dropped without a word
        said = {};
      }
      unknown = []; group = [];
    };
    while (i < w.length) {
      let len = 0, id = null;
      for (let n = Math.min(6, w.length - i); n > 0 && !id; n--) {
        const k = w.slice(i, i + n).join(' ');
        if (n === 1 && (JOIN.has(raw[i]) || SKIP.has(raw[i]) || raw[i] in NUM || NOT.has(raw[i]))) break;
        if (book.phrase.has(k)) { id = book.phrase.get(k); len = n; }
      }
      // a brand with its product, when that explains more words than the plain food does; also the other way round: "skyr from ja"
      const last = out[out.length - 1], beside = group.length && last && last.food && last.seg === seg && !unknown.length && !said.c && !said.g && !said.unit && w.slice(last.to, i).every(x => SKIP.has(x));
      const both = beside && branded(book, w, i, last.phrase.split(' ')), brand = both || branded(book, w, i, []) || (!id && !unknown.length && unbranded(book, w, i));
      if (brand && !neg && (both || brand.n > len)) {
        const k = w.slice(i, i + brand.n).join(' ');
        if (unknown.length) { if (group.length) last.lost = [last.lost, unknown.join(' ')].filter(Boolean).join(', '); else before = unknown.join(' '); unknown = []; }
        i += brand.n; if (both) out.pop(); else group.push(1);
        out.push({ ...line(book, asFood(book, brand.x), both ? last.said : said, both ? last.phrase + ' ' + k : k), end: seg + '|' + i, seg, to: i, ...(before && { lost: before }) }); before = ''; said = {}; continue;
      }
      const t = raw[i], u = UNITALIAS[w[i]] || w[i], next = raw[i + 1];
      const unitFirst = len === 1 && UNIT[u] && (next === 'of' || (i + 1 < w.length && book.phrase.has(w[i + 1])));
      if (id && !unitFirst) {
        const k = w.slice(i, i + len).join(' '); i += len;
        if (neg) { neg = false; said = {}; unknown = []; continue; }
        // an unknown word right before a known one: is the pair a dish of its own? ("pumpkin risotto")
        if (unknown.length) {
          const f2 = book.more.length ? search(book, [...unknown, k].join(' '), 1)[0] : null;
          if (f2 && !(f2.key && f2.key.trim().split(' ').length > 6)) { out.push(line(book, f2, said, [...unknown, k].join(' '))); unknown = []; group.push(1); said = {}; continue; }
          if (group.length) out[out.length - 1].lost = [out[out.length - 1].lost, unknown.join(' ')].filter(Boolean).join(', '); else before = unknown.join(' '); // shown with its neighbor, never dropped without a word
          unknown = [];
        }
        said.plural = said.plural || (raw[i - 1] !== w[i - 1]);
        const prev = out[out.length - 1];
        if (group.length && prev && prev.food && prev.end === seg + '|' + (i - len) && !said.c && !said.g && !said.unit) { // two foods side by side: one dish? ("chicken salad")
          const f2 = search(book, prev.phrase + ' ' + k, 1)[0];
          const dish = DISH.has(k.split(' ').pop()); // from the long list only when the last word names a dish: spoken text has no commas, "eggs toast" is two foods
          if (f2 && (!far(f2) || dish) && keyOf(f2.n).split(' ').length < 6) { out[out.length - 1] = { ...line(book, f2, { ...prev.said, plural: said.plural }, prev.phrase + ' ' + k), end: seg + '|' + i }; said = {}; continue; }
        }
        out.push({ ...line(book, food(book, id), said, k), end: seg + '|' + i, seg, to: i, ...(before && { lost: before }) }); before = ''; group.push(1); said = {}; continue;
      }
      if (JOIN.has(t)) { late(); flush(); i++; continue; }
      if (NOT.has(t)) { neg = true; i++; continue; }
      const num = t in FRAC ? FRAC[t] : /^\d+(\.\d+)?[½¼¾⅓⅔]?$/.test(t) ? (parseFloat(t) || 0) + (FRAC[t.slice(-1)] || 0) : t in NUM ? NUM[t] : null;
      if (num !== null) {
        if ((next === 'g' || next === 'gr' || next === 'gram' || next === 'grams' || next === 'ml') && num > 0) { said.g = Math.min(num, 3000); said.gu = next === 'ml' ? 'ml' : 'g'; i += 2; }
        else if ((next === 'kg' || next === 'l') && num > 0) { said.g = Math.min(num * 1000, 3000); said.gu = next === 'l' ? 'ml' : 'g'; i += 2; }
        else { said.c = t === 'half' && said.c >= 1 && raw[i - 1] !== 'a' && raw[i - 1] !== 'an' ? said.c + 0.5 : (t === 'couple' || t === 'few' || t === 'dozen' || t === 'half' || t === 'quarter') ? num : said.c && num === 1 && t.length < 3 ? said.c : num; i++; }
        continue;
      }
      if (SIZE[t]) { said.size = SIZE[t]; i++; continue; }
      if (UNIT[u] || u === 'espresso') { said.unit = u; i++; continue; }
      if (SKIP.has(t) || t.length < 2) { i++; continue; }
      let slip = null;
      if (w[i].length > 3) for (const k of book.single) if (!ONE.has(k) && near(w[i], k, w[i].length > 7 ? 2 : 1)) { slip = k; break; }
      if (slip && !neg) { out.push(line(book, food(book, book.phrase.get(slip)), said, w[i])); group.push(1); said = {}; unknown = []; }
      else if (neg) neg = false; else unknown.push(w[i]);
      i++;
    }
    late(); flush();
  }
  return out.filter(x => x.food || x.phrase).slice(0, 20);
}
function line(book, f, said, phrase) { const p = choosePortion(book, f, said); return { phrase, food: f, said, g: p.g, c: p.c, u: p.u }; }

/* ---------- entries ---------- */
let counter = 0;
const uid = now => (now || Date.now()).toString(36) + '-' + (counter++).toString(36) + Math.random().toString(36).slice(2, 6);
const kcalOf = (f, g, c) => Math.round(f.k * g * c / 100);
const protOf = (f, g, c) => Math.round(f.p * g * c / 100);
function entry(f, g, c, u, now) { return { i: uid(now), n: f.n, k: kcalOf(f, g, c), p: protOf(f, g, c), f: f.id, g: Math.round(g * 10) / 10, c, u, t: now }; }
function recipeEntry(r, c, now) { return { i: uid(now), n: r.n, k: Math.round(r.k * c), p: Math.round(r.p * c), r: r.id, c, u: 'portion', t: now }; }
function guessEntry(name, k, p, now) { return { i: uid(now), n: name, k: Math.round(k), p: Math.round(p), e: 1, c: 1, t: now }; }
/* a rough guess has no protein number of its own: 15 percent of the energy, a usual mixed meal */
const guessProtein = k => Math.round(k * 0.15 / 4);
function rescale(e, c, book, recipes) {
  const f = e.f && food(book, e.f), r = e.r && recipes.find(x => x.id === e.r);
  if (f) return { ...e, c, k: kcalOf(f, e.g, c), p: protOf(f, e.g, c) };
  if (r) return { ...e, c, k: Math.round(r.k * c), p: Math.round(r.p * c) };
  return { ...e, c, k: Math.round(e.k / e.c * c), p: Math.round(e.p / e.c * c) };
}
const describe = e => /^half( |$)/.test(e.u || '') ? (e.c === 1 ? e.u : fmt2(e.c / 2) + (e.c > 2 && e.u[4] ? many(e.u.slice(4)) : e.u.slice(4))) : e.e ? (e.c === 1 ? 'a guess' : fmt2(e.c) + ' × a guess') : e.r ? (e.c === 1 ? 'one portion' : fmt2(e.c) + ' portions') : !e.u ? (e.c === 1 ? '' : '× ' + fmt2(e.c)) : /^(\d|half |one |two |three |five |six |eight |ten )/.test(e.u) || e.u === 'g' ? (e.c === 1 ? e.u : fmt2(e.c) + ' × ' + e.u) : fmt2(e.c) + ' ' + (e.c > 1 ? many(e.u) : e.u);
function many(u) {
  const [a, ...rest] = u.split(/(?= of |, )/); // "cube of cheese" becomes "cubes of cheese"
  const m = /(s|x|sh|ch)$/.test(a) ? (/(ss|x|sh|ch)$/.test(a) ? a + 'es' : a) : /f$/.test(a) && a.endsWith('half') ? a.slice(0, -1) + 'ves' : /[^aeiou]y$/.test(a) ? a.slice(0, -1) + 'ies' : /(tomato|potato)$/.test(a) ? a + 'es' : a + 's';
  return m + rest.join('');
}

const single = u => { const [a, ...rest] = u.split(/(?= of |, )/); return a.replace(/(tomato|potato)es$/, '$1').replace(/([^s])s$/, '$1') + rest.join(''); };
/* One more or one less of the same: 1 cup, 2 cups; "two eggs" become 3 eggs; a weight moves by 10. Nothing (null) when none would be left. */
function step(e, by) {
  const to = n => by > 0 ? Math.floor(n) + 1 : Math.ceil(n) - 1, u = e.u || '', w = e.g > 0 && e.c === 1 && /^[\d,.]+ (g|ml)$/.exec(u), m = e.g > 0 && e.c === 1 && !/^double |^\d+ calorie /.test(u) && /^(\d+[¼½¾]?|[a-z]+) (.+)$/.exec(u);
  if (w) { const g = by > 0 ? e.g + 10 : e.g > 10 ? Math.max(10, e.g - 10) : 0; return g ? { g, c: 1, u: fmt(g) + ' ' + w[1] } : null; }
  const had = m && (/^\d/.test(m[1]) ? parseInt(m[1], 10) + ({ '¼': 0.25, '½': 0.5, '¾': 0.75 }[m[1].slice(-1)] || 0) : NUM[m[1]]);
  if (had >= 1) { const n = to(had); return n < 1 ? null : { g: Math.round(e.g / had * n * 10) / 10, c: 1, u: n === 1 ? '1 ' + single(m[2]) : n + ' ' + (had === 1 ? many(m[2]) : m[2]) }; }
  const c = to(e.c); return c < 1 ? null : { g: e.g, c, u: e.u };
}
function more(e, by, book, recipes) { // the same for an entry, with its calories
  const x = step(e, by); if (!x) return null; if (x.c !== e.c) return rescale(e, x.c, book, recipes);
  const f = food(book, e.f); return { ...e, ...x, k: f ? kcalOf(f, x.g, 1) : Math.round(e.k / e.g * x.g), p: f ? protOf(f, x.g, 1) : Math.round(e.p / e.g * x.g) };
}

/* ---------- learning, without any AI ---------- */
function learn(mem, phrase, e, corrected) {
  const m = { ...mem };
  if (e.f) {
    m.uses = { ...m.uses, [e.f]: ((m.uses || {})[e.f] || 0) + 1 };
    if (!/^\d/.test(e.u || '')) m.portion = { ...m.portion, [e.f]: { g: e.g, c: e.c, u: e.u } };
    if (corrected && phrase) m.words = { ...m.words, [phrase]: e.f };
  }
  return m;
}
const sameKey = e => e.f ? 'f' + e.f + '|' + e.u + '|' + e.c : e.r ? 'r' + e.r + '|' + e.c : 'n' + keyOf(e.n) + '|' + e.k;
const what = e => e.f ? 'f' + e.f : e.r ? 'r' + e.r : 'n' + keyOf(e.n) + '|' + Math.round(e.k / (e.c || 1)); // the thing itself, whatever the amount
function again(days, slot, day, n) { // what is usually eaten at this meal, newest and most often first: each thing once, in its most usual amount
  const score = new Map(), have = new Set((((days[day] || {})[slot]) || []).map(what));
  for (let i = 0; i < 60; i++) {
    const list = (days[addDays(day, -i)] || {})[slot]; if (!list) continue;
    for (const e of list) { if (!real(e) || have.has(what(e))) continue; const k = what(e), s = score.get(k) || { v: 0, ways: new Map() }, w = s.ways.get(sameKey(e)) || { v: 0, e }, add = Math.pow(0.5, i / 14); s.v += add; w.v += add; s.ways.set(sameKey(e), w); score.set(k, s); }
  }
  return [...score.values()].sort((a, b) => b.v - a.v).slice(0, n).map(x => [...x.ways.values()].sort((a, b) => b.v - a.v)[0].e);
}
function lastMeal(days, slot, day) { // the whole meal from last time, if it was more than one thing
  for (let i = 1; i < 15; i++) {
    const list = (((days[addDays(day, -i)] || {})[slot]) || []).filter(real);
    if (list.length > 1) return { day: addDays(day, -i), list };
    if (list.length) return null;
  }
  return null;
}
/* ---------- tastes: what the days say about what is liked, worked out on the phone ---------- */
/* One word per ingredient family, so that "boiled egg", "omelet" and a recipe with eggs count together. */
const KIN = {};
for (const line of ['chicken', 'turkey', 'beef burger steak bolognese ragu meatball goulash', 'pork schnitzel', 'ham bacon salami prosciutto', 'salmon', 'cod fish pollock trout halibut', 'tuna', 'shrimp prawn', 'egg omelet shakshuka', 'yogurt skyr quark', 'cottage', 'cheese parmesan mozzarella gouda emmental', 'feta', 'lentil', 'bean chili', 'chickpea hummus falafel', 'tofu edamame', 'pasta spaghetti penne noodle lasagna macaroni', 'rice risotto', 'potato', 'bread toast roll baguette sandwich wrap', 'oat porridge muesli granola', 'berry blueberry strawberry raspberry', 'banana', 'apple', 'avocado', 'tomato', 'cucumber', 'broccoli', 'spinach', 'pepper', 'mushroom', 'zucchini', 'chocolate cocoa', 'milk cappuccino latte macchiato', 'almond nut walnut peanut hazelnut cashew'])
  for (const w of line.split(' ')) KIN[w] = line.split(' ')[0];
const KIN_SAY = { cod: 'white fish', egg: 'eggs', yogurt: 'yogurt or skyr', cottage: 'cottage cheese', bean: 'beans', lentil: 'lentils', chickpea: 'chickpeas', potato: 'potatoes', oat: 'oats', berry: 'berries', apple: 'apples', banana: 'bananas', tomato: 'tomatoes', mushroom: 'mushrooms', pepper: 'peppers', almond: 'nuts' };
const QUIET = new Set(['bread', 'tomato', 'cucumber', 'pepper', 'cheese', 'milk']); // in so many dishes that they explain nothing
const kin = name => [...new Set(keyOf(name).split(' ').map(w => Object.hasOwn(KIN, w) ? KIN[w] : null).filter(Boolean))];
const RANK = [...new Set(Object.values(KIN))]; // meat, fish, eggs, dairy, and beans come first: they carry the protein
const source = (e, byId) => { const r = e.r && byId.get(e.r), f = (r ? [...parts(r)].filter(x => x[1] >= 0.5).map(x => x[0]) : kin(e.n)).sort((a, b) => RANK.indexOf(a) - RANK.indexOf(b))[0]; return f ? (KIN_SAY[f] || f).replace(/^./, c => c.toUpperCase()) : e.n; };
const parts = r => { const out = new Map(); r.ing.forEach((i, n) => { for (const f of kin(i[0])) out.set(f, Math.max(out.get(f) || 0, [1, 0.7, 0.5][n] || 0.2)); }); return out; }; // the first ingredients make the dish
function tastes(days, mem, recipes, day) {
  const fam = {}, last = {}, byId = new Map(recipes.map(r => [r.id, r]));
  for (let i = 0; i < 60; i++) {
    const d = days[addDays(day, -i)]; if (!d) continue; const w = Math.pow(0.5, i / 21);
    for (const s of SLOTS) for (const e of d[s] || []) {
      if (!real(e)) continue; const r = e.r && byId.get(e.r);
      if (r) { if (!(r.id in last)) last[r.id] = i; for (const [f, x] of parts(r)) fam[f] = (fam[f] || 0) + w * x; } else for (const f of kin(e.n)) fam[f] = (fam[f] || 0) + w;
    }
  }
  return { fam, last, love: (mem && mem.love) || {}, skip: (mem && mem.skip) || {}, day };
}
const liking = (T, f) => { const x = Object.hasOwn(T.fam, f) ? T.fam[f] : 0; return x / (x + 2); };
function dice(text) { let a = 2166136261; for (const c of text) a = Math.imul(a ^ c.charCodeAt(0), 16777619); a ^= a >>> 13; a = Math.imul(a, 1540483477); return ((a ^ (a >>> 15)) >>> 0) / 4294967296; } // the same day always gives the same ideas
function rate(r, T, seed) {
  let a = 0, b = 0; for (const [f, y] of parts(r)) { const x = QUIET.has(f) ? y * 0.3 : y; a += x * liking(T, f); b += x; }
  const ago = Object.hasOwn(T.last, r.id) ? T.last[r.id] : 99;
  return (b ? a / b : 0) + (T.love[r.id] ? 0.7 : 0) + Math.min(r.p, 45) / 45 * 0.3 + dice((seed || '') + r.id) * 0.4 - (ago < 2 ? 1.2 : ago < 4 ? 0.6 : ago < 7 ? 0.25 : 0);
}
function why(r, T) { // one short, true reason, or none
  if (T.love[r.id]) return 'One you love';
  const top = [...parts(r)].filter(([f, x]) => x >= 0.5 && !QUIET.has(f)).map(([f, x]) => [liking(T, f), f, x]).sort((a, b) => b[0] * b[2] - a[0] * a[2])[0];
  return top && top[0] >= 0.5 ? 'You often have ' + (KIN_SAY[top[1]] || top[1]) : '';
}
const suits = (r, s) => r.meal === s || (s === 'l' && r.meal === 'd') || (s === 'd' && r.meal === 'l');
function ideas(recipes, T, slot, room, seed) { // what fits into what is left, the best first
  return recipes.filter(r => suits(r, slot) && !T.skip[r.id] && r.k <= room).map(r => [rate(r, T, seed) - (r.meal === slot ? 0 : 0.2), r]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
}
/* The next meal that is still open today, and how much may go into it while the later ones keep their share. */
function nextMeal(t, set, now) {
  const h = new Date(now).getHours(), sl = slotNow(now); if (h < DAY_ENDS) return null;
  const from = sl === 's' ? 3 : SLOTS.indexOf(sl), open = ['b', 'l', 'd'].filter((s, i) => i >= from && !t.meals[s].has);
  if (open.length) { const s = open[0], room = t.left - open.slice(1).reduce((a, x) => a + set.share[x], 0); return { slot: s, room: Math.min(room, Math.max(set.share[s] * 1.15, set.share[s] + 40)) }; }
  return t.logged && t.left >= 120 && set.protein - t.protein >= 10 ? { slot: 's', room: t.left } : null;
}
/* A whole day out of the recipes: under the number, with the protein, and close to what is liked. */
function makeDay(recipes, set, T, seed) {
  const pool = s => { const all = recipes.filter(r => suits(r, s)), ok = all.filter(r => !T.skip[r.id]); return (ok.length ? ok : all).map(r => ({ r, v: rate(r, T, seed + s) - (r.meal === s ? 0 : 0.25), f: [...parts(r).keys()][0] })); };
  const B = pool('b'), L = pool('l'), D = pool('d'), S = pool('s'), full = [B, L, D, S].reduce((a, x) => a + x.reduce((n, y) => n + y.r.k, 0) / Math.max(1, x.length), 0) || 1; // what four average dishes come to
  const sizes = [0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3].filter(c => Math.abs(c - set.kcal / full) <= 0.3); let best = null;
  for (const c of sizes.length ? sizes : [1]) for (const l of L) for (const d of D) {
    if (l.r === d.r) continue; const base = l.v + d.v - (l.f === d.f ? 0.8 : 0);
    for (const b of B) for (const s of S) {
      const k = Math.round(b.r.k * c) + Math.round(l.r.k * c) + Math.round(d.r.k * c) + s.r.k, p = Math.round(b.r.p * c) + Math.round(l.r.p * c) + Math.round(d.r.p * c) + s.r.p;
      const v = base + b.v + s.v - (k > set.kcal ? 5 + (k - set.kcal) * 0.05 : 0) - Math.max(0, set.kcal - k - 60) * 0.002 - Math.max(0, set.protein - p) * 0.08;
      if (!best || v > best.v) best = { v, c, b: b.r.id, l: l.r.id, d: d.r.id, s: s.r.id };
    }
  }
  if (!best) return null; const { v, ...plan } = best; return plan;
}
const planEntry = (plan, slot, recipes, now) => { const r = recipes.find(x => x.id === plan[slot]); return r ? recipeEntry(r, slot === 's' ? 1 : plan.c, now) : null; };
function cleanPlan(p) {
  if (!p || typeof p !== 'object' || !isDay(p.day) || num(p.c, 0.5, 3) === null) return null; const o = { day: p.day, c: p.c };
  for (const s of SLOTS) { if (typeof p[s] !== 'string' || !/^[a-z0-9-]{1,40}$/.test(p[s]) || !safeKey(p[s])) return null; o[s] = p[s]; } return o;
}
/* What to buy: the same thing from several dishes becomes one line. No calories and no names of days in it. */
function shopping(list) { // [[recipe, portions], ...]
  const sums = new Map(); for (const [r, c] of list) for (const i of r.ing) { const x = sums.get(i[0]) || { n: i[0], g: 0, u: null }; x.g += i[1] * c; if (i.length > 2) x.u = [i[2], i[3], i[4]]; sums.set(i[0], x); }
  const buy = [], home = []; for (const x of sums.values()) {
    const one = x.u && !/spoon/.test(x.u[0]);
    if (!one && x.g / Math.max(1, list.length / 4) <= 16) home.push(x.n);
    else if (one) { const q = Math.ceil(x.g / x.u[2] - 0.05); buy.push([x.n, q + ' ' + (q > 1 ? x.u[1] : x.u[0]), x.n.toLowerCase() === x.u[0]]); }
    else buy.push([x.n, fmt(Math.ceil(x.g / 10) * 10) + ' g']);
  }
  return { buy, home };
}
/* The same meal again and again: worth one tap. */
function usualMeal(days, slot, day) {
  const seen = new Map(); let had = 0;
  for (let i = 1; i < 29; i++) {
    const l = (((days[addDays(day, -i)] || {})[slot]) || []).filter(real); if (!l.length) continue; had++;
    const k = l.map(sameKey).sort().join('#'), x = seen.get(k) || { n: 0, list: l }; x.n++; seen.set(k, x);
  }
  const top = [...seen.values()].sort((a, b) => b.n - a.n)[0]; return top && top.n >= 3 && top.n * 3 >= had ? top : null;
}
/* For the page "What the jar has learned" and for the week that is sent. */
function likes(days, mem, recipes, day) {
  const byId = new Map(recipes.map(r => [r.id, r])), top = {}, prot = new Map(), meal = {}; let n = 0, all = 0;
  for (const s of SLOTS) { top[s] = new Map(); meal[s] = [0, 0]; }
  for (let i = 0; i < 28; i++) {
    const d = days[addDays(day, -i)]; if (!d) continue; let any = false;
    for (const s of SLOTS) { const l = (d[s] || []).filter(real); if (!l.length) continue; any = true; meal[s][0]++; meal[s][1] += sum(l, 'k'); for (const e of l) { const k = keyOf(e.n), x = top[s].get(k) || { n: e.n, c: 0 }; x.c++; top[s].set(k, x); const o = source(e, byId), q = prot.get(o) || { n: o, p: 0 }; q.p += e.p; prot.set(o, q); all += e.p; } }
    if (any) n++;
  }
  const names = o => recipes.filter(r => (o || {})[r.id]).map(r => r.n), src = [...prot.values()].filter(x => x.p > 0).sort((a, b) => b.p - a.p).slice(0, 4).map(x => ({ n: x.n, g: n ? x.p / n : 0 }));
  return { days: n, protein: n ? all / n : 0, sources: src, meals: Object.fromEntries(SLOTS.map(s => [s, { times: meal[s][0], k: meal[s][0] ? Math.round(meal[s][1] / meal[s][0]) : 0, top: [...top[s].values()].sort((a, b) => b.c - a.c).slice(0, 5) }])), love: names(mem.love), skip: names(mem.skip) };
}
const copyEntry = (e, now) => { const c = { ...e, i: uid(now), t: now }; return c; };

/* ---------- weeks ---------- */
function week(days, set, start, open) { // open: the day that is still running, shown but not averaged
  const list = []; let n = 0, k = 0, p = 0;
  for (let i = 0; i < 7; i++) {
    const d = addDays(start, i), t = dayTotals(days[d], set); list.push({ day: d, used: t.used, protein: t.protein, logged: t.logged });
    if (t.logged && d !== open) { n++; k += t.used; p += t.protein; }
  }
  return { start, days: list, n, kcal: n ? Math.round(k / n) : 0, protein: n ? Math.round(p / n) : 0 };
}

/* ---------- the file to send or keep ---------- */
const veil = i => /^w-/.test(i) ? i : 'w-' + Math.floor(dice(i) * 4294967296).toString(36); // the same entry, without the time that an id starts with
const MARK = '--- for the app, please leave this part as it is ---';
function exportText(state, from, to, title, whole, like) { // whole: the copy to keep; without it only these days and the unknown words leave the phone
  const days = {}; const L = [title, ''];
  for (const d of Object.keys(state.days).sort()) {
    if (d < from || d > to) continue;
    const clean = {}; let any = false;
    for (const s of SLOTS) { const l = ((state.days[d] || {})[s] || []).filter(real); if (l.length) { clean[s] = whole ? l : l.map(({ t, ...e }) => ({ ...e, i: veil(e.i) })); any = true; } }
    if (!any) continue; days[d] = clean; const t = dayTotals(clean, state.set);
    L.push(parseDay(d).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }) + ': ' + fmt(t.used) + ' kcal, ' + t.protein + ' g protein');
    for (const s of SLOTS) if (clean[s]) L.push('  ' + NAMES[s] + ' (' + fmt(sum(clean[s], 'k')) + '): ' + clean[s].map(e => e.n + (describe(e) ? ', ' + describe(e) : '')).join('; '));
  }
  if (like) {
    if (SLOTS.some(s => like.meals[s].top.length)) L.push('', 'In the last four weeks:');
    for (const s of SLOTS) if (like.meals[s].top.length) L.push('Most often, ' + NAMES[s].toLowerCase() + ': ' + like.meals[s].top.map(x => x.n + ' (' + x.c + ')').join(', '));
    if (like.love.length) L.push('Recipes to love: ' + like.love.join(', ')); if (like.skip.length) L.push('Recipes not to suggest: ' + like.skip.join(', '));
  }
  const miss = Object.keys(state.miss || {});
  if (miss.length) L.push('', 'Words the list did not know: ' + miss.join(', '));
  const data = { app: 'carafe', v: 1, from, to, days, miss: state.miss || {}, ...(like ? { like: { meals: Object.fromEntries(SLOTS.map(s => [s, like.meals[s].top])), love: like.love, skip: like.skip } } : {}), ...(whole ? { set: state.set, mem: state.mem } : {}) };
  return L.join('\n') + '\n\n' + MARK + '\n' + JSON.stringify(data) + '\n';
}
const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
const num = (v, a, b) => typeof v === 'number' && isFinite(v) && v >= a && v <= b ? v : null;
const safeKey = k => typeof k === 'string' && k.length <= 80 && !(k in {});
function cleanEntry(e) {
  if (!e || typeof e !== 'object') return null;
  const k = num(e.k, 0, 9999), p = num(e.p, 0, 999), n = str(e.n, 80); if (k === null || p === null || !n) return null;
  const o = { i: typeof e.i === 'string' && /^[a-z0-9-]{1,40}$/.test(e.i) ? e.i : uid(), n, k: Math.round(k), p: Math.round(p), c: num(e.c, 0.1, 100) || 1, t: num(e.t, 0, 1e14) || 0 };
  if (e.f) { const g = num(e.g, 0.1, 5000); if (g !== null && safeKey(e.f)) { o.f = str(e.f, 80); o.g = g; } }
  if (e.r && safeKey(e.r)) o.r = str(e.r, 80);
  if (e.u) o.u = str(e.u, 40); if (e.e) o.e = 1;
  return o;
}
function cleanFood(f) {
  const n = str(f && f.n, 80), k = num(f && f.k, 0, 950), p = num(f && f.p, 0, 100), id = str(f && f.id, 80);
  const u = (Array.isArray(f && f.u) ? f.u : []).slice(0, 6).map(x => Array.isArray(x) && str(x[0], 40) && num(x[1], 0.1, 5000) !== null ? [str(x[0], 40), x[1]] : null).filter(Boolean);
  return n && k !== null && p !== null && safeKey(id) && id && u.length ? { id, n, k, p, u } : null;
}
function cleanSettings(s) {
  const k = num(s && s.kcal, LIMITS.kcal[0], LIMITS.kcal[1]), p = num(s && s.protein, LIMITS.protein[0], LIMITS.protein[1]); if (k === null || p === null) return null;
  const sh = s.share || {}, ok = SLOTS.every(x => num(sh[x], 0, k) !== null) && SLOTS.reduce((a, x) => a + sh[x], 0) === k;
  return { kcal: k, protein: p, share: ok ? { b: sh.b, l: sh.l, d: sh.d, s: sh.s } : suggestShares(k) };
}
function cleanMem(m) {
  const o = { uses: {}, portion: {}, words: {}, own: {}, seen: {}, love: {}, skip: {} }; m = m && typeof m === 'object' ? m : {};
  const each = (x, fn) => { if (x && typeof x === 'object') for (const [k, v] of Object.entries(x).slice(0, 3000)) if (safeKey(k)) fn(k, v); };
  each(m.uses, (k, v) => { if (num(v, 0, 1e6) !== null) o.uses[k] = v; });
  each(m.portion, (k, v) => { if (v && num(v.g, 0.1, 5000) !== null && num(v.c, 0.1, 100) !== null) o.portion[k] = { g: v.g, c: v.c, u: str(v.u, 40) }; });
  each(m.words, (k, v) => { if (safeKey(v)) o.words[k] = v; });
  for (const part of ['love', 'skip']) each(m[part], (k, v) => { if (v === 1 && /^[a-z0-9-]{1,40}$/.test(k)) o[part][k] = 1; });
  for (const part of ['own', 'seen']) each(m[part], (k, v) => { const f = cleanFood(v); if (f && f.id === k) o[part][k] = f; });
  return o;
}
function cleanDays(days) {
  const out = {};
  if (days && typeof days === 'object') for (const [d, v] of Object.entries(days).slice(0, 5000)) {
    if (!isDay(d) || !v || typeof v !== 'object') continue; const o = {};
    for (const s of SLOTS) { const l = (Array.isArray(v[s]) ? v[s] : []).slice(0, 60).map(cleanEntry).filter(Boolean); if (l.length) o[s] = l; }
    if (Object.keys(o).length) out[d] = o;
  }
  return out;
}
function importText(text) { // everything in the file is checked again, line by line; nothing is taken over as it is
  if (text.length > 2e7) return null; const all = '\n' + text, at = all.lastIndexOf('\n' + MARK); if (at < 0) return null; // the mark counts only at the start of a line, a food may be called like it
  let d; try { d = JSON.parse(all.slice(at + 1 + MARK.length)); } catch (e) { return null; }
  if (!d || d.app !== 'carafe' || d.v !== 1) return null;
  const miss = {}; if (d.miss && typeof d.miss === 'object') for (const [k, v] of Object.entries(d.miss).slice(0, 500)) if (safeKey(k) && num(v, 0, 1e6) !== null) miss[k] = v;
  return { set: cleanSettings(d.set), days: cleanDays(d.days), mem: cleanMem(d.mem), miss };
}
function merge(state, file) { // bringing a copy back never removes anything that is on the phone
  const days = { ...state.days };
  for (const [d, v] of Object.entries(file.days)) {
    const o = { ...(days[d] || {}) };
    for (const s of SLOTS) if (v[s]) { const have = new Set((o[s] || []).map(e => veil(e.i))); o[s] = [...(o[s] || []), ...v[s].filter(e => !have.has(veil(e.i)))]; }
    days[d] = o;
  }
  const mem = {}; for (const k of ['uses', 'portion', 'words', 'own', 'seen', 'love', 'skip']) mem[k] = { ...file.mem[k], ...((state.mem || {})[k] || {}) };
  for (const k in mem.love) if (mem.skip[k]) delete mem[((state.mem || {}).love || {})[k] ? 'skip' : 'love'][k]; // never both, and what the phone says wins
  return { ...state, set: state.set || file.set, days, mem, miss: { ...file.miss, ...(state.miss || {}) } };
}

const Core = { SLOTS, NAMES, LIMITS, today, addDays, monday, parseDay, isDay, slotNow, suggestShares, setShare, makeSettings, dayTotals, guide, fmt, fmt2, listWords, keyOf, makeBook, addMore, makeShop, shopSearch, far, food, search, read, line, choosePortion, entry, recipeEntry, guessEntry, guessProtein, rescale, step, more, describe, many, learn, again, lastMeal, copyEntry, week, exportText, importText, merge, cleanSettings, cleanDays, cleanMem, cleanFood, cleanEntry, cleanPlan, kin, tastes, rate, why, suits, ideas, nextMeal, makeDay, planEntry, shopping, usualMeal, likes, kcalOf, protOf, uid, MARK };
if (typeof module !== 'undefined' && module.exports) module.exports = Core; else root.Core = Core;
})(typeof globalThis !== 'undefined' ? globalThis : this);
