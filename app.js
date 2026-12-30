/* Calorie Jar: the screens. State lives in localStorage on this phone, photos in IndexedDB.
   Text is only ever placed as text (textContent), never as markup. */
(function () {
'use strict';
const C = Core, A = Art, VERSION = '1.5', KEY = 'carafe.v1';
const $ = s => document.querySelector(s), view = $('#view'), tabs = $('#tabs');
function h(tag, at, ...kids) {
  const el = document.createElement(tag);
  for (const k in at || {}) {
    const v = at[k]; if (v === undefined || v === null || v === false) continue;
    if (k === 'on') for (const ev in v) el.addEventListener(ev, v[ev]);
    else if (k === 'cls') el.className = v; else if (k === 'value') el.value = v; else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(3)) if (c !== null && c !== undefined && c !== false) el.append(c);
  return el;
}
const btn = (cls, label, fn, ...kids) => h('button', { type: 'button', cls, 'aria-label': label || undefined, on: { click: fn } }, ...kids);

/* ---------- state ---------- */
const EMPTY = { set: null, days: {}, mem: { uses: {}, portion: {}, words: {}, own: {}, seen: {}, love: {}, skip: {} }, miss: {}, draft: {}, look: false, plan: null, sent: null, later: null };
let state = load(), saved = true;
function load() {
  for (const k of [KEY, KEY + '.bak']) {
    try {
      const raw = localStorage.getItem(k); if (!raw) continue; const d = JSON.parse(raw);
      if (d && typeof d === 'object') return { ...EMPTY, set: C.cleanSettings(d.set), days: keepPhotos(d.days), mem: C.cleanMem(d.mem), miss: d.miss || {}, draft: d.draft || {}, look: !!d.look, bak: d.bak, plan: C.cleanPlan(d.plan), sent: C.isDay(d.sent) ? d.sent : null, later: C.isDay(d.later) ? d.later : null };
    } catch (e) { /* the copy from the day before is tried next */ }
  }
  return structuredClone(EMPTY);
}
function keepPhotos(days) {
  const out = C.cleanDays(days);
  for (const [d, v] of Object.entries(days || {})) if (C.isDay(d)) for (const s of C.SLOTS) for (const e of (v && v[s]) || []) if (e && e.ph && typeof e.i === 'string') { out[d] = out[d] || {}; out[d][s] = [...(out[d][s] || []), { i: e.i.slice(0, 40), ph: 1, n: 'Photo', k: 0, p: 0, t: +e.t || 0 }]; }
  return out;
}
/* On an iPhone only the app on the home screen keeps anything: a Safari tab shares its storage with other pages
   of this address, and Safari may clear it after a week without a visit. */
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const iphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const keeps = () => !iphone() || standalone();
function save() {
  if (!keeps()) { saved = true; return; }
  try {
    const t = C.today(Date.now());
    if (state.bak !== t) { const old = localStorage.getItem(KEY); if (old) localStorage.setItem(KEY + '.bak', old); state.bak = t; }
    localStorage.setItem(KEY, JSON.stringify(state)); saved = true;
  } catch (e) { saved = false; toast(''); }
}
const photos = { // small pictures, waiting to be written down
  open() { return this.db = this.db || new Promise((ok, no) => { const r = indexedDB.open('carafe', 1); r.onupgradeneeded = () => r.result.createObjectStore('photos'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); },
  async run(mode, fn) { const db = await this.open(); return new Promise((ok, no) => { const t = db.transaction('photos', mode), r = fn(t.objectStore('photos')); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => no(t.error); }); },
  put(i, blob) { return this.run('readwrite', s => s.put(blob, i)); }, get(i) { return this.run('readonly', s => s.get(i)); },
  async tidy() { // pictures whose entry is gone are deleted for good at the next start
    try { const keys = await this.run('readonly', s => s.getAllKeys()), have = new Set(); for (const v of Object.values(state.days)) for (const s of C.SLOTS) for (const e of v[s] || []) if (e.ph) have.add(e.i); for (const k of keys) if (!have.has(k)) await this.run('readwrite', s => s.delete(k)); } catch (e) { /* no pictures, nothing to tidy */ }
  },
};
let FOODS = [], RECIPES = [], MORE = null, SHOP = null, book = null;
function rebook() { book = C.makeBook(FOODS, state.mem); if (MORE) C.addMore(book, MORE); book.shop = SHOP; }
const now = () => Date.now(), today = () => C.today(now());
const dayOf = d => state.days[d] || {}, listOf = (d, s) => dayOf(d)[s] || [];
function setList(d, s, list) { const v = { ...dayOf(d), [s]: list }; if (!list.length) delete v[s]; state.days = { ...state.days, [d]: v }; if (!Object.keys(v).length) delete state.days[d]; }
function addEntries(d, s, list, msg, cleared) { // cleared: photos this entry has replaced, they come back with Undo
  setList(d, s, [...listOf(d, s), ...list]); save();
  toast(msg || 'Added to ' + C.NAMES[s].toLowerCase() + ': ' + C.fmt(list.reduce((a, e) => a + e.k, 0)), () => { const gone = new Set(list.map(e => e.i)); setList(d, s, [...listOf(d, s).filter(e => !gone.has(e.i)), ...(cleared || [])]); save(); render(true); });
}

/* ---------- toast ---------- */
let toastT = 0;
function toast(msg, undo) {
  if (!saved) { msg = 'This phone could not save that. Please free some space and try again.'; undo = null; } // no good news may cover this up
  const el = $('#toast'); clearTimeout(toastT);
  el.replaceChildren(h('span', {}, msg), undo ? btn('undo', null, () => { el.classList.remove('on'); const f = undo; undo = null; if (f) f(); }, 'Undo') : '');
  el.classList.add('on'); toastT = setTimeout(() => el.classList.remove('on'), undo ? 6000 : 4000);
}

/* ---------- places ---------- */
const go = p => { location.hash = '#/' + p; };
const route = () => location.hash.replace(/^#\/?/, '').split('/').map(x => { try { return decodeURIComponent(x); } catch (e) { return ''; } });
const okDay = d => C.isDay(d) && d <= today() ? d : today(), okSlot = s => C.SLOTS.includes(s) ? s : C.slotNow(now());
const dayPath = d => d === today() ? '' : 'day/' + d;
function dayName(d) { const t = today(); return d === t ? 'Today' : d === C.addDays(t, -1) ? 'Yesterday' : C.parseDay(d).toLocaleDateString('en-US', { weekday: 'long' }); }
const dateText = (d, long) => C.parseDay(d).toLocaleDateString('en-US', { weekday: long ? 'long' : undefined, month: 'long', day: 'numeric' });
const shortDay = d => d >= C.addDays(today(), -1) ? dayName(d) : C.parseDay(d).toLocaleDateString('en-US', { weekday: 'short' });
function back(to, label) { return h('a', { cls: 'back', href: '#/' + to, 'aria-label': 'Back' }, A.icon('back'), h('span', {}, label)); }
function head(to, label, title, sub) { return h('header', { cls: 'head' }, back(to, label), h('h1', {}, title), sub && h('p', { cls: 'sub' }, sub)); }

/* ---------- first time ---------- */
function Welcome() {
  const pic = A.jar(); pic.set(1, 0, ''); pic.el.classList.add('mute');
  if (iphone() && !standalone() && !state.look) {
    return h('section', { cls: 'welcome' }, pic.el, h('h1', {}, 'Put Calorie Jar on your home screen first'),
      h('p', {}, 'Then it opens like an app, works without internet, and keeps what you write. In Safari, nothing you write is kept.'),
      h('ol', { cls: 'steps' }, h('li', {}, 'Tap the Share button ', A.icon('share'), h('span', { cls: 'soft' }, ' (on newer iPhones it is behind the three dots)')), h('li', {}, 'Choose “Add to Home Screen”', h('span', { cls: 'soft' }, ' and leave “Open as Web App” on, if you see it')), h('li', {}, 'Open Calorie Jar from there')),
      btn('quiet', null, () => { state.look = true; save(); render(); }, 'Only look around in Safari'));
  }
  const kcal = h('input', { id: 'wk', type: 'text', inputmode: 'numeric', autocomplete: 'off', maxlength: 5 }), prot = h('input', { id: 'wp', type: 'text', inputmode: 'numeric', autocomplete: 'off', maxlength: 3 }), note = h('p', { cls: 'note', role: 'alert' });
  const start = () => {
    const k = +kcal.value.replace(/\D/g, ''), p = +prot.value.replace(/\D/g, ''), bad = limitNote(k, p); if (bad) { note.textContent = bad; return; }
    state.set = C.makeSettings(k, p); save(); try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) { /* the phone decides */ } location.hash = '#/'; render();
  };
  return h('section', { cls: 'welcome' }, pic.el, h('h1', {}, 'Every day starts with a full jar'),
    h('p', {}, 'Each meal pours a glass from it. The big number is always what is left.'),
    h('form', { on: { submit: e => { e.preventDefault(); start(); } } }, h('label', { for: 'wk' }, h('span', {}, 'Calories a day'), kcal), h('label', { for: 'wp' }, h('span', {}, 'Protein a day, in grams'), prot), note, h('button', { cls: 'main', type: 'submit' }, 'Start')),
    btn('quiet', null, pickCopy, 'I have a copy to bring back'));
}
function limitNote(k, p) {
  const [a, b] = C.LIMITS.kcal, [x, y] = C.LIMITS.protein;
  if (!k || k > b) return 'Please enter calories between ' + C.fmt(a) + ' and ' + C.fmt(b) + '.';
  if (k < a) return 'Calorie Jar starts at ' + C.fmt(a) + '. A lower number is something to settle with a doctor.';
  if (!p || p < x || p > y) return 'Please enter protein between ' + x + ' and ' + y + ' grams.';
  return '';
}

/* ---------- today ---------- */
let main = null; // the jar stays the same drawing, so it can pour
let levels = null; // what the glasses showed last: the next pour starts there
let cup = null; // the glass on the meal page, on its way back to its place on the day
function Today(d) {
  const set = state.set, t = C.dayTotals(dayOf(d), set), isT = d === today(), sl = C.slotNow(now());
  if (!main) main = A.jar();
  const was = levels && levels.day === d ? levels : null, poured = was && C.SLOTS.some(s => was[s] !== t.meals[s].k), comes = poured && cup && cup.d === d && was[cup.s] !== t.meals[cup.s].k ? cup : null, hold = comes ? 240 : 0; cup = comes;
  main.set(t.left / set.kcal, t.left, t.left < 0 ? 'kcal over today' : isT ? 'kcal left today' : 'kcal left that day', main.day !== d, Math.min(1, t.protein / set.protein), hold); main.day = d;
  const live = levels = { day: d, protein: was ? was.protein : t.protein }; for (const s of C.SLOTS) live[s] = was ? was[s] : t.meals[s].k;
  const go = to => h('a', { href: '#/' + dayPath(to) }, shortDay(to)); // the days are named: an arrow here reads as "back"
  const fill = h('i'), grams = h('b'), protein = p => { live.protein = p; fill.style.clipPath = 'inset(0 ' + (1 - Math.min(1, p / set.protein)) * 100 + '% 0 0 round 4px)'; grams.textContent = String(Math.round(p)); }, p0 = live.protein; protein(p0);
  if (p0 !== t.protein) A.flow(k => protein(k === 1 ? t.protein : p0 + (t.protein - p0) * k), hold, 0);
  const glassOf = (s, m) => { const from = live[s], b = h('b', {}, C.fmt(from)), g = A.glass(comes && comes.s === s ? comes.u : from, m.share); if (comes && comes.s === s) comes.g = g;
    if (from !== m.k) g.pour(m.k, { wait: hold, each: p => { live[s] = p === 1 ? m.k : from + (m.k - from) * p; b.textContent = C.fmt(Math.round(live[s])); } }); return [g, b]; };
  const guide = h('p', { cls: 'guide' }, C.guide(t, set, now(), isT).replace(/(\d) is/, '$1\u00a0is')); if (poured && !A.still()) guide.animate([{ opacity: 0 }, { opacity: 0, offset: 0.6 }, { opacity: 1 }], hold + 950); // the sentence comes last
  const wait = C.SLOTS.filter(s => t.meals[s].photo), offer = isT && Offer(d, t);
  return h('section', { cls: 'today' + (offer ? ' offers' : '') },
    h('header', { cls: 'dayhead' }, h('h1', {}, isT ? 'Calorie Jar' : dayName(d), h('small', {}, dateText(d, isT || d === C.addDays(today(), -1)))), h('nav', { cls: 'days', 'aria-label': 'Other days' }, go(C.addDays(d, -1)), !isT && go(C.addDays(d, 1)))),
    h('div', { cls: 'hero' }, main.el, h('p', { cls: 'vh' }, C.fmt(Math.abs(t.left)) + (t.left < 0 ? ' calories over' : ' calories left') + ' of ' + C.fmt(set.kcal))),
    guide,
    !keeps() && btn('waiting', null, () => { state.look = false; state.set = null; render(); }, A.icon('info'), 'Only looking around: nothing is kept'),
    wait.length > 0 && h('a', { cls: 'waiting', href: '#/meal/' + d + '/' + wait[0] }, A.icon('camera'), 'A photo is waiting for ' + C.listWords(wait.map(s => C.NAMES[s].toLowerCase()))),
    h('div', { cls: 'glasses' }, C.SLOTS.map(s => {
      const m = t.meals[s], [g, b] = glassOf(s, m);
      return h('a', { cls: 'pour' + (isT && s === sl ? ' now' : ''), href: '#/meal/' + d + '/' + s, 'aria-label': C.NAMES[s] + ': ' + m.k + ' of about ' + m.share + '. Add food.' },
        h('span', { cls: 'gl' }, g, !m.has && h('span', { cls: 'add' }, A.icon('plus'))), h('span', { cls: 'nm' }, C.NAMES[s]), h('span', { cls: 'of' + (m.has ? '' : ' none') }, b, ' of\u00a0' + C.fmt(m.share)));
    })),
    h('div', { cls: 'protein' }, A.icon('leaf'), h('span', {}, 'Protein'), h('span', { cls: 'bar' }, fill), h('span', { cls: 'val' }, grams, ' of ' + set.protein + ' g')),
    offer);
}
/* One offer for the next meal, never a list: what was planned, the usual breakfast, or a dish that fits what is left. */
let turn = { day: '', n: 0 };
const taste = d => C.tastes(state.days, state.mem, RECIPES, d);
const planFor = d => state.plan && state.plan.day === d && C.SLOTS.every(s => RECIPES.some(r => r.id === state.plan[s])) ? state.plan : null;
function Offer(d, t) {
  const next = C.nextMeal(t, state.set, now()), wk = weekReady(d);
  if (wk && (!next || next.slot === 's' || (wk > 10 && new Date(now()).getHours() >= 17))) return h('div', { cls: 'offer' }, h('a', { href: '#/weeks/send' }, h('span', { cls: 'plus' }, A.icon('share')), h('span', {}, h('small', {}, 'Once a week'), h('b', {}, 'Your week is ready to send'))), btn('swap', 'Not this week', () => { state.later = d; save(); render(true); }, A.icon('close')));
  if (!next) return null; const s = next.slot, nm = C.NAMES[s].toLowerCase(), plan = planFor(d);
  const dish = (r, top, c, swap) => h('div', { cls: 'offer' }, h('a', { href: '#/recipe/' + r.id + '/' + s }, A.plate(r.art, r.id), h('span', {}, h('small', {}, top), h('b', {}, r.n), h('span', { cls: 'nums' }, h('strong', {}, C.fmt(r.k * c)), ' kcal', h('em', {}, Math.round(r.p * c) + ' g protein')))), swap);
  if (plan) return dish(RECIPES.find(r => r.id === plan[s]), 'Planned for ' + nm, s === 's' ? 1 : plan.c, null);
  const usual = s === 'b' ? C.usualMeal(state.days, s, d) : null, k = usual && usual.list.reduce((a, e) => a + e.k, 0);
  if (usual && k <= next.room) return h('div', { cls: 'offer' }, btn('', null, once(() => { for (const e of usual.list) state.mem = C.learn(state.mem, '', e); rebook(); addEntries(d, s, usual.list.map(e => C.copyEntry(e, now()))); render(true); }), h('span', {}, h('small', {}, 'Your usual ' + nm), h('b', {}, usual.list.map(e => e.n).join(', '))), h('span', { cls: 'k' }, C.fmt(k)), h('span', { cls: 'plus' }, A.icon('plus'))));
  const T = taste(d), list = C.ideas(RECIPES, T, s, next.room, d); if (!list.length) return null; if (turn.day !== d + s) turn = { day: d + s, n: 0 };
  const r = list[turn.n % list.length];
  return dish(r, C.why(r, T) ? C.NAMES[s] + ': ' + C.why(r, T).replace(/^./, c => c.toLowerCase()) : s === 's' ? 'Something small' : C.NAMES[s] + ' idea', 1, list.length > 1 && btn('swap', 'Another idea', () => { turn.n++; render(true); }, A.icon('swap')));
}
/* Once a week, when there is something to send, and after the meals of the day; from the tenth day on also before dinner. Says how many days have passed. */
function weekReady(d) {
  if (!keeps() || [state.sent, state.later].some(x => x && x > C.addDays(d, -7))) return false; let n = 0, first = d;
  for (const k of Object.keys(state.days)) if (C.dayTotals(state.days[k], state.set).logged) { if (k < first) first = k; if (k > C.addDays(d, -7) && k <= d) n++; }
  const since = [first, state.sent, state.later].filter(Boolean).sort().pop(), gone = Math.round((C.parseDay(d) - C.parseDay(since)) / 864e5);
  return gone >= 6 && n >= 3 ? gone : 0;
}

/* ---------- a meal ---------- */
let edits = {}, openRow = null;
const STARTERS = { // until there is a history: a drink, a few plain staples, nothing prepared that hides its amount
  b: ['cappuccino-with-oatly', 'coffee-with-milk', 'boiled-egg', 'whole-grain-bread', 'skyr', 'porridge', 'banana', 'bread-roll', 'cheese-slice', 'butter'],
  l: ['mixed-salad', 'chicken-breast', 'rice', 'lentil-soup', 'ham-and-cheese-sandwich', 'pasta-with-tomato-sauce', 'mixed-bread', 'tuna-in-water', 'apple', 'boiled-potatoes'],
  d: ['chicken-breast', 'boiled-potatoes', 'salmon', 'mixed-salad', 'spaghetti-bolognese', 'mixed-bread', 'broccoli', 'rice', 'cheese-omelet', 'red-wine'],
  s: ['apple', 'cappuccino-with-oatly', 'coffee-with-milk', 'natural-yogurt', 'banana', 'dark-chocolate', 'almonds', 'mandarin', 'cookie', 'carrot'] };
function Meal(d, s) {
  const list = listOf(d, s), t = C.dayTotals(dayOf(d), state.set), m = t.meals[s], dk = d + s, results = h('div', { cls: 'results' }), rest = h('div'), old = view.querySelector('.withglass .glass'), glass = A.glass(old && old.of === dk ? old.at : m.k, m.share); glass.of = dk;
  const input = h('textarea', { id: 'what', rows: 2, maxlength: 600, enterkeyhint: 'done', autocapitalize: 'none', autocomplete: 'off', placeholder: { b: 'two eggs, toast with butter, coffee with milk', l: 'chicken with rice and salad', d: 'pasta bolognese, a glass of wine', s: 'an apple and a cappuccino' }[s], value: state.draft[dk] || '', on: { input: () => { state.draft[dk] = input.value; if (!input.value) delete state.draft[dk]; save(); draw(); } } });
  const rows = () => C.read(book, input.value).map((r, i) => {
    const e = edits[r.phrase + '#' + i]; if (!e) return { ...r, key: r.phrase + '#' + i };
    const f = e.id ? C.food(book, e.id) : r.food; return { ...r, food: f, g: e.g || r.g, c: e.c || r.c, u: e.u || r.u, fixed: !!e.id, key: r.phrase + '#' + i };
  });
  const edit = (r, x) => { edits[r.key] = { ...(edits[r.key] || {}), g: r.g, c: r.c, u: r.u, ...x }; draw(); };
  let goal = glass.at;
  function draw() {
    const rs = input.value.trim() ? rows() : []; rest.hidden = !!input.value.trim();
    const sofar = m.k + rs.reduce((a, r) => a + (r.food ? C.kcalOf(r.food, r.g, r.c) : 0), 0); if (sofar !== goal) { goal = sofar; glass.pour(sofar, { ms: 420, sway: 3 }); } // it fills while the meal is typed
    if (!rs.length) { results.replaceChildren(); return; }
    const known = rs.filter(r => r.food), total = known.reduce((a, r) => a + C.kcalOf(r.food, r.g, r.c), 0), solo = rs.length === 1 && !/\d/.test(input.value) && !edits[rs[0].key];
    results.replaceChildren(h('ul', { cls: 'rows' }, rs.map(r => Row(r, solo && known.length === 1 || openRow === r.key))),
      known.length ? btn('main', null, once(() => addRows(rs)), 'Add to ' + C.NAMES[s].toLowerCase(), h('b', {}, C.fmt(total))) : '');
  }
  function Row(r, open) {
    if (!r.food) return h('li', { cls: 'row lost' }, h('p', {}, 'Not in the list: ', h('b', {}, r.phrase)), h('div', { cls: 'pair' }, h('a', { cls: 'chip', href: '#/guess/' + d + '/' + s + '/' + encodeURIComponent(r.phrase) }, 'Guess it'), h('a', { cls: 'chip', href: '#/packet/' + d + '/' + s + '/' + encodeURIComponent(r.phrase) }, 'Copy it from the packet')));
    const f = r.food, others = open ? C.search(book, r.phrase, 7).filter(x => x.id !== f.id && !x.id.startsWith('off-')).slice(0, 5) : [], shop = open ? C.shopSearch(book, r.phrase, 5).filter(x => x.id !== f.id && !(x.n === f.n && Math.abs(x.k - f.k) < 15)).slice(0, 3) : [];
    const pick = o => btn('chip', null, () => { openRow = 'none'; const l = C.line(book, o, {}, r.phrase); edits[r.key] = { id: o.id, g: l.g, c: l.c, u: l.u }; draw(); }, o.n, C.far(o) && o.id.startsWith('off-') && h('small', {}, String(o.k)));
    const move = by => { const x = C.step(r, by); if (x) edit(r, x); else if (r.c === 1 && !/\d/.test(r.u)) edit(r, { c: 0.5 }); };
    return h('li', { cls: 'row' }, h('div', { cls: 'line' },
      btn('what', f.n + ', ' + C.describe(r) + ', change it', () => { openRow = openRow === r.key ? 'none' : r.key; draw(); }, h('b', {}, f.n), h('span', {}, C.describe(r))),
      h('span', { cls: 'k' }, C.fmt(C.kcalOf(f, r.g, r.c))), Stepper(() => move(-1), () => move(1), f.n)),
      r.lost && h('p', { cls: 'soft small' }, 'I did not know “' + r.lost + '”, so it is not counted.'),
      open && h('div', { cls: 'more' }, f.u.length > 1 && h('div', { cls: 'chips' }, f.u.map(u => btn('chip' + (u[0] === r.u ? ' on' : ''), null, () => edit(r, { g: u[1], u: u[0], c: r.u === u[0] ? r.c : 1 }), u[0], !/^\d/.test(u[0]) && h('small', {}, u[1] + ' g')))),
        others.length > 0 && h('p', { cls: 'soft small' }, 'Or did you mean'), others.length > 0 && h('div', { cls: 'chips' }, others.slice(0, shop.length ? 2 : 5).map(pick)),
        shop.length > 0 && h('p', { cls: 'soft small' }, 'From the store, with kcal per 100 g'), shop.length > 0 && h('div', { cls: 'chips' }, shop.map(pick))));
  }
  function addRows(rs) {
    if (rs.some(r => r.food && tooBig(C.entry(r.food, r.g, r.c, r.u, now())))) return;
    const add = [], left = [];
    for (const r of rs) {
      for (const w of [r.food ? r.lost : r.phrase]) if (w && w.length <= 40 && Object.keys(state.miss).length < 300) state.miss[w] = (typeof state.miss[w] === 'number' ? state.miss[w] : 0) + 1;
      if (!r.food) { left.push(r.phrase); continue; }
      const e = C.entry(r.food, r.g, r.c, r.u, now()); add.push(e); state.mem = C.learn(state.mem, r.phrase, e, r.fixed);
      if (C.far(r.food)) state.mem.seen = { ...state.mem.seen, [r.food.id]: { id: r.food.id, n: r.food.n, k: r.food.k, p: r.food.p, u: r.food.u } };
    }
    if (left.length) state.draft[dk] = left.join(', '); else delete state.draft[dk];
    const ph = list.filter(e => e.ph), msg = ph.length && !left.length ? 'Added, and the photo is done: ' + C.fmt(add.reduce((a, e) => a + e.k, 0)) : null;
    if (msg) setList(d, s, list.filter(e => !e.ph));
    edits = {}; openRow = null; rebook(); addEntries(d, s, add, msg, msg ? ph : null); if (left.length) render(true); else go(dayPath(d));
  }
  function Had(e) { // tap the name for halves and other sizes, the two signs for one more or one less
    return h('li', { cls: 'row had' }, h('a', { cls: 'line', href: '#/entry/' + d + '/' + s + '/' + encodeURIComponent(e.i) }, h('span', { cls: 'what' }, h('b', {}, e.n), h('span', {}, C.describe(e))), h('span', { cls: 'k' }, C.fmt(e.k))), Stepper(ev => count(e, -1, ev), ev => count(e, 1, ev), e.n + ', now ' + (C.describe(e) || C.fmt(e.k) + ' calories')));
  }
  function count(e, by, ev) {
    if (performance.now() - gone < 450) { gone = performance.now(); return; } // the row under the finger has just changed
    const x = C.more(e, by, book, RECIPES), at = list.indexOf(e), held = document.activeElement === ev.currentTarget; if (x && tooBig(x)) return;
    setList(d, s, x ? list.map(y => y === e ? x : y) : list.filter(y => y !== e)); save(); render(true);
    if (!x) { gone = performance.now(); toast('Taken out: ' + e.n, () => { const l = listOf(d, s); setList(d, s, [...l.slice(0, at), e, ...l.slice(at)]); save(); render(true); }); }
    else if (held) { const b = view.querySelectorAll('.have .row')[at]; if (b) b.querySelectorAll('.step button')[by > 0 ? 1 : 0].focus({ preventScroll: true }); }
  }
  const usual = C.again(state.days, s, d, 6), most = C.usualMeal(state.days, s, d), last = most || C.lastMeal(state.days, s, d), quick = [...usual, ...STARTERS[s].map(i => C.food(book, i)).filter(f => f && ![...list, ...usual].some(e => e.f === f.id)).map(f => { const l = C.line(book, f, {}, ''); return C.entry(f, l.g, l.c, l.u, 0); })];
  const addOne = e => { const c = C.copyEntry(e, now()); state.mem = C.learn(state.mem, '', c); rebook(); addEntries(d, s, [c]); render(true); };
  rest.append(
    list.length > 0 ? h('div', { cls: 'have' }, h('h2', {}, 'Written down'), h('ul', { cls: 'rows' }, list.map(e => e.ph ? Photo(d, s, e) : Had(e)))) : '',
    last && !list.some(e => !e.ph) ? btn('same', null, once(() => { addEntries(d, s, last.list.map(e => C.copyEntry(e, now()))); go(dayPath(d)); }), h('span', {}, h('b', {}, most ? 'Your usual ' + C.NAMES[s].toLowerCase() : 'The same as ' + (last.day === C.addDays(d, -1) ? 'the day before' : 'last ' + C.parseDay(last.day).toLocaleDateString('en-US', { weekday: 'long' }))), h('span', {}, last.list.map(e => e.n).join(', '))), h('span', { cls: 'k' }, C.fmt(last.list.reduce((a, e) => a + e.k, 0)))) : '',
    h('h2', {}, usual.length > 2 ? 'Your usual' : 'Quick picks'),
    h('ul', { cls: 'quick' }, quick.slice(0, 6).map(e => h('li', {}, btn('q', 'Add ' + e.n + ', ' + C.describe(e), once(() => addOne(e)), h('span', {}, h('b', {}, e.n), h('span', {}, C.describe(e) + ', ', h('strong', {}, C.fmt(e.k)))), A.icon('plus'))))),
    h('h2', {}, 'Other ways'),
    h('div', { cls: 'ways' }, h('a', { href: '#/guess/' + d + '/' + s }, A.icon('guess'), 'Ate out? Guess'), h('label', {}, A.icon('camera'), 'Photo for later', h('input', { type: 'file', accept: 'image/*', capture: 'environment', cls: 'vh', on: { change: ev => takePhoto(ev.target, d, s) } })), h('a', { href: '#/recipes/' + s + '/' + d }, A.icon('bowl'), 'A recipe'), h('a', { href: '#/packet/' + d + '/' + s }, A.icon('packet'), 'From a packet')));
  draw();
  return h('section', { cls: 'meal' }, h('header', { cls: 'head withglass' }, back(dayPath(d), dayName(d)), h('h1', {}, C.NAMES[s]), h('p', { cls: 'sub' }, m.has ? C.fmt(m.k) + ' of about ' + C.fmt(m.share) + ', with ' + m.p + ' g of protein' : 'About ' + C.fmt(m.share) + ', with ' + m.pShare + ' g of protein'), glass),
    h('div', { cls: 'say' }, h('label', { for: 'what' }, 'What did you have?'), input, h('p', { cls: 'hint' }, A.icon('mic'), 'Type it, or tap the microphone on your keyboard and say it.')), results, rest);
}
/* A double tap acts once, also when the first tap has already put another button under the finger.
   Two quick taps in two different places are two wishes, and both count. */
let lastTap = [-1000, 0, 0], gone = -1000;
function twice(ev) { const t = performance.now(), x = (ev && ev.clientX) || 0, y = (ev && ev.clientY) || 0, [a, b, c] = lastTap; if (t - gone < 450) { gone = t; return true; } if (t - a < 450 && Math.hypot(x - b, y - c) < 32) return true; lastTap = [t, x, y]; return false; }
const once = fn => (...a) => { const ev = a.find(x => x instanceof Event); if (!twice(ev)) fn(...a); };
function Stepper(minus, plus, what) { return h('span', { cls: 'step' }, btn('', 'Less ' + what, minus, A.icon('minus')), btn('', 'More ' + what, plus, A.icon('plus'))); }

function Photo(d, s, e) {
  const img = h('img', { alt: 'Your photo of this meal' });
  photos.get(e.i).then(b => { if (b) { img.src = URL.createObjectURL(b); img.onload = () => URL.revokeObjectURL(img.src); } else img.replaceWith(h('p', { cls: 'soft' }, 'This picture is gone.')); }).catch(() => img.replaceWith(h('p', { cls: 'soft' }, 'This picture could not be opened.')));
  return h('li', { cls: 'row photo' }, img, h('div', {}, h('b', {}, 'Waiting to be written down'), h('p', { cls: 'soft small' }, 'Say above what it was, or guess.'), h('div', { cls: 'pair' }, h('a', { cls: 'chip', href: '#/guess/' + d + '/' + s }, 'Guess it'), btn('chip', null, () => { setList(d, s, listOf(d, s).filter(x => x.i !== e.i)); save(); render(true); toast('Photo removed', () => { setList(d, s, [...listOf(d, s), e]); save(); render(true); }); }, 'Remove'))));
}
async function takePhoto(inp, d, s) {
  const f = inp.files && inp.files[0]; if (!f) return;
  if (!keeps()) { inp.value = ''; toast('In Safari no photo is kept. Put Calorie Jar on your home screen first.'); return; }
  inp.value = '';
  try { // drawn again at a small size: that also drops the place and time stored inside the picture
    const bmp = await createImageBitmap(f), k = Math.min(1, 900 / Math.max(bmp.width, bmp.height)), cv = document.createElement('canvas');
    cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k); cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
    const blob = await new Promise(ok => cv.toBlob(ok, 'image/jpeg', 0.72)); if (!blob) throw new Error('empty');
    const e = { i: C.uid(now()), ph: 1, n: 'Photo', k: 0, p: 0, t: now() }; await photos.put(e.i, blob);
    setList(d, s, [...listOf(d, s), e]); save(); toast('Photo kept. Write it down whenever you like.'); go(dayPath(d));
  } catch (err) { toast('That picture could not be kept. You can still type or guess.'); }
}

/* ---------- a rough guess, a packet, one entry ---------- */
const tooBig = e => { const x = C.cleanEntry(e); if (x && x.c === e.c && x.g === e.g) return false; toast('That is a very large amount. Please check the number.'); return true; }; // what would not survive a restart is refused now, not lost later
const doneWith = (d, s, name) => { const dk = d + s; if (name && state.draft[dk]) { const left = state.draft[dk].split(/[,\n]/).map(x => x.trim()).filter(x => x && C.keyOf(x) !== C.keyOf(name)); if (left.length) state.draft[dk] = left.join(', '); else delete state.draft[dk]; } const ph = listOf(d, s).filter(e => e.ph); setList(d, s, listOf(d, s).filter(e => !e.ph)); return ph; };
function Guess(d, s, name) {
  const snack = s === 's', sizes = snack ? [['A bite', 80, .5], ['A small snack', 150, .65], ['A real snack', 250, .82], ['A big treat', 400, 1]] : [['Light', 350, .55], ['Normal', 600, .72], ['Big', 850, .87], ['Very big', 1150, 1]];
  const nm = h('input', { id: 'gn', type: 'text', maxlength: 60, autocomplete: 'off', placeholder: 'Pizza with friends', value: name || '' }), k = h('input', { id: 'gk', type: 'text', inputmode: 'numeric', maxlength: 5, autocomplete: 'off' }), p = h('input', { id: 'gp', type: 'text', inputmode: 'numeric', maxlength: 3, autocomplete: 'off' });
  const add = once((kc, pr) => { const title = nm.value.trim() || (snack ? 'A snack' : C.NAMES[s] + ', a guess'); const ph = doneWith(d, s, name); addEntries(d, s, [C.guessEntry(title, kc, pr, now())], null, ph); go(dayPath(d)); });
  return h('section', { cls: 'guess' }, head('meal/' + d + '/' + s, C.NAMES[s], 'A rough guess', 'Good enough beats an empty day. You can change it later.'),
    h('label', { cls: 'field', for: 'gn' }, h('span', {}, 'What was it? You can leave this empty.'), nm),
    h('div', { cls: 'sizes' }, sizes.map(([n, kc, z]) => { const art = A.plate(['glaze', '#6F9A86', ['pool-s', '#F3B544'], ...(z > .6 ? [['leaves', '#6FA85A']] : []), ...(z > .8 ? [['chunks-l', '#C98B55']] : []), ...(z === 1 ? [['strips', '#DE7F45']] : [])], n); art.style.width = z * 100 + '%'; return btn('', null, ev => add(kc, C.guessProtein(kc), ev), h('span', { cls: 'pl' }, art), h('b', {}, n), h('span', {}, 'about ' + C.fmt(kc))); })),
    h('form', { cls: 'exact', on: { submit: e => { e.preventDefault(); const v = +k.value.replace(/\D/g, ''); if (v < 1 || v > 5000) { toast('Please enter the calories first.'); return; } add(v, p.value ? Math.min(400, +p.value.replace(/\D/g, '')) : C.guessProtein(v)); } } }, h('h2', {}, 'Or you know the number'), h('div', { cls: 'two' }, h('label', { cls: 'field', for: 'gk' }, h('span', {}, 'Calories'), k), h('label', { cls: 'field', for: 'gp' }, h('span', {}, 'Protein, g'), p)), h('button', { cls: 'main', type: 'submit' }, 'Add to ' + C.NAMES[s].toLowerCase())));
}
function Packet(d, s, name) {
  const f = (id, label, at) => { const i = h('input', { id, type: 'text', autocomplete: 'off', ...at }); return [i, h('label', { cls: 'field', for: id }, h('span', {}, label), i)]; };
  const [n, nl] = f('pn', 'What is it?', { maxlength: 60, value: name || '', placeholder: 'My usual yogurt' }), [k, kl] = f('pk', [h('i', { cls: 'dot' }, '1'), 'kcal in 100 g'], { inputmode: 'decimal', maxlength: 6 }), [p, pl] = f('pp', [h('i', { cls: 'dot' }, '2'), 'Protein in 100 g'], { inputmode: 'decimal', maxlength: 5 }), [g, gl] = f('pg', 'How much you had, in g or ml', { inputmode: 'decimal', maxlength: 5 });
  const V = i => parseFloat(i.value.replace(',', '.')), out = h('p', { cls: 'guide', 'aria-live': 'polite' }), show = () => { const a = V(k) * V(g) / 100; out.textContent = isFinite(a) ? 'That is ' + C.fmt(a) + ' calories.' : ''; };
  for (const i of [k, g]) i.addEventListener('input', show);
  return h('section', { cls: 'packet' }, head('meal/' + d + '/' + s, C.NAMES[s], 'From a packet', 'Copy it once from the back of the packet. Next time Calorie Jar knows it.'), A.label(),
    h('form', { on: { submit: e => { e.preventDefault(); keep(); } } }, nl, h('div', { cls: 'two' }, kl, pl), gl, out, h('button', { cls: 'main', type: 'submit' }, 'Keep it and add it')));
  function keep() {
      const kc = V(k), pr = V(p) || 0, gr = V(g), title = n.value.trim(); if (!title) return toast('Please give it a name.'); if (!(kc >= 0 && kc <= 950)) return toast('The kcal in 100 g should be between 0 and 950.'); if (!(pr >= 0 && pr <= 100)) return toast('The protein in 100 g should be between 0 and 100.'); if (!(gr > 0 && gr <= 3000)) return toast('Please say how much you had, in grams.');
      if (tooBig(C.entry({ id: 'own', n: title, k: kc, p: pr }, gr, 1, 'portion', 0)) || twice()) return;
      const food = { id: 'own-' + C.keyOf(title).replace(/[^a-z0-9]+/g, '-').slice(0, 40) + '-' + now().toString(36), n: title, k: kc, p: pr, u: [['portion', gr]] }; state.mem = { ...state.mem, own: { ...state.mem.own, [food.id]: food } };
      const en = C.entry(food, gr, 1, 'portion', now()); state.mem = C.learn(state.mem, '', en); rebook(); const ph = doneWith(d, s, name); addEntries(d, s, [en], null, ph); go(dayPath(d));
  }
}
function Entry(d, s, id) {
  const e = listOf(d, s).find(x => x.i === id); if (!e || e.ph) { go('meal/' + d + '/' + s); return h('section'); }
  const f = e.f && C.food(book, e.f), put = x => { if (tooBig(x)) return; setList(d, s, listOf(d, s).map(y => y.i === id ? x : y)); if (x.f) { state.mem = C.learn(state.mem, '', x); } save(); render(true); };
  const steps = [0.5, 1, 1.5, 2, 3, 4];
  return h('section', { cls: 'entry' }, head('meal/' + d + '/' + s, C.NAMES[s], e.n, C.describe(e)),
    h('p', { cls: 'huge' }, C.fmt(e.k), h('small', {}, 'calories, ' + e.p + ' g of protein')),
    h('h2', {}, 'How much'), h('div', { cls: 'chips big' }, steps.map(c => btn('chip' + (c === e.c ? ' on' : ''), null, () => put(C.rescale(e, c, book, RECIPES)), C.fmt2(c)))),
    f && f.u.length > 1 && h('div', { cls: 'chips' }, f.u.map(u => btn('chip' + (u[0] === e.u ? ' on' : ''), null, () => put({ ...C.entry(f, u[1], e.c, u[0], e.t), i: e.i }), u[0], !/^\d/.test(u[0]) && h('small', {}, u[1] + ' g')))),
    h('div', { cls: 'pair wide' }, h('a', { cls: 'main', href: '#/meal/' + d + '/' + s }, 'Done'), btn('quiet', null, () => { setList(d, s, listOf(d, s).filter(x => x.i !== id)); save(); toast('Taken out: ' + e.n, () => { setList(d, s, [...listOf(d, s), e]); save(); render(true); }); go('meal/' + d + '/' + s); }, 'Take it out')));
}

/* ---------- recipes ---------- */
function Recipes(s, d) {
  const t = C.dayTotals(dayOf(d), state.set), left = t.left, T = taste(d), all = RECIPES.filter(r => r.meal === s || (s === 'l' && r.meal === 'd') || (s === 'd' && r.meal === 'l')).sort((a, b) => (T.love[b.id] || 0) - (T.love[a.id] || 0) || (a.meal !== s) - (b.meal !== s) || C.rate(b, T, '') - C.rate(a, T, '')), off = all.filter(r => T.skip[r.id]);
  const fits = all.filter(r => r.k <= left && !T.skip[r.id]), more = all.filter(r => r.k > left && !T.skip[r.id]), tail = d === today() ? '' : '/' + d;
  const card = r => h('a', { cls: 'card', href: '#/recipe/' + r.id + '/' + s + tail }, A.plate(r.art, r.id), h('span', {}, h('b', {}, r.n), h('span', { cls: 'nums' }, h('strong', {}, String(r.k)), ' kcal', h('em', {}, r.p + ' g protein')), h('span', { cls: 'soft small' }, r.min + ' minutes')), T.love[r.id] && h('span', { cls: 'loved' }, A.icon('heart')));
  const pd = planDay(), plan = planFor(pd) || C.makeDay(RECIPES, state.set, taste(pd), pd), whole = plan && planSum(plan);
  return h('section', { cls: 'recipes' }, h('header', { cls: 'head' }, h('h1', {}, 'Recipes'), h('p', { cls: 'sub' }, left > 0 ? 'You have ' + C.fmt(left) + ' left ' + (d === today() ? 'today.' : 'that day.') : 'Something light, or something for tomorrow.')),
    whole && h('a', { cls: 'wholeday', href: '#/plan' }, h('span', { cls: 'fan' }, C.SLOTS.map(x => { const r = RECIPES.find(y => y.id === plan[x]); return A.plate(r.art, r.id); })), h('b', {}, (pd === today() ? 'Today' : 'Tomorrow') + (planFor(pd) ? ', as planned' : ', worked out for you')), h('span', {}, C.fmt(whole.k) + ' calories, ' + whole.p + ' g of protein'), A.icon('next')),
    h('div', { cls: 'seg', role: 'tablist' }, C.SLOTS.map(x => h('a', { role: 'tab', 'aria-selected': String(x === s), cls: x === s ? 'on' : '', href: '#/recipes/' + x + tail }, C.NAMES[x]))),
    fits.length > 0 && h('div', { cls: 'cards' }, fits.map(card)), more.length > 0 && h('h2', {}, fits.length ? 'A little more than you have left' : 'For another day'), more.length > 0 && h('div', { cls: 'cards' }, more.map(card)),
    off.length > 0 && h('p', { cls: 'offlist' }, 'Not for you: ', off.map((r, i) => [i ? ', ' : '', h('a', { href: '#/recipe/' + r.id + '/' + s + tail }, r.n)])));
}
let people = 1;
function Recipe(id, s, d) {
  const r = RECIPES.find(x => x.id === id); if (!r) { go('recipes'); return h('section'); }
  const pl = planFor(d); let c = pl && pl[s] === id && s !== 's' ? pl.c : 1; const kEl = h('b'), pEl = h('b'), ing = h('ul', { cls: 'ing' }), add = h('span'), amount = h('span', { cls: 'amt' });
  const share = state.set.share[s];
  const qty = i => { const g = i[1] * people; if (i.length > 2) { const n = g / i[4], q = Math.round(n * 4) / 4; return [C.fmt2(q) + ' ' + (q > 1 ? i[3] : i[2]), C.fmt(g) + ' g']; } return [C.fmt(g) + ' g', '']; };
  const draw = () => {
    kEl.textContent = C.fmt(r.k * c); pEl.textContent = C.fmt(r.p * c); amount.textContent = c === 1 ? 'one portion' : C.fmt2(c) + (c < 1 ? ' portion' : ' portions'); add.textContent = 'I ate this';
    ing.replaceChildren(...r.ing.map(i => { const [q, sub] = qty(i); return h('li', {}, h('span', {}, i[0]), h('span', {}, q, sub && h('small', {}, sub))); }));
    seg.replaceChildren(...[1, 2, 4].map(n => btn(n === people ? 'on' : '', null, () => { people = n; draw(); }, 'For ' + n)));
  };
  const seg = h('div', { cls: 'seg small' }), M = state.mem, flip = (on, other) => { const a = { ...M[on] }, b = { ...M[other] }, was = !!a[id]; if (was) delete a[id]; else { a[id] = 1; delete b[id]; } state.mem = { ...M, [on]: a, [other]: b }; save(); render(true); if (on === 'skip' && !was) toast('It will not be suggested again.', () => { state.mem = { ...state.mem, love: M.love, skip: M.skip }; save(); render(true); }); };
  const el = h('section', { cls: 'recipe' }, back('recipes/' + s + (d === today() ? '' : '/' + d), 'Recipes'), h('div', { cls: 'dish' }, A.plate(r.art, r.id)), h('h1', {}, r.n),
    h('p', { cls: 'facts' }, h('span', {}, kEl, 'kcal'), h('span', {}, pEl, 'g protein'), h('span', {}, h('b', {}, String(r.min)), 'minutes')),
    h('div', { cls: 'pair mid' }, h('button', { type: 'button', cls: 'chip heart' + (M.love[id] ? ' on' : ''), 'aria-pressed': String(!!M.love[id]), on: { click: () => flip('love', 'skip') } }, A.icon('heart'), 'I love this'), h('button', { type: 'button', cls: 'chip' + (M.skip[id] ? ' on' : ''), 'aria-pressed': String(!!M.skip[id]), on: { click: () => flip('skip', 'love') } }, A.icon('hide'), 'Not for me')),
    h('p', { cls: 'soft center' }, Math.abs(r.k - share) <= 40 ? 'Fits your ' + C.NAMES[s].toLowerCase() + ' of about ' + C.fmt(share) + '.' : r.k < share ? C.fmt(share - r.k) + ' less than your ' + C.NAMES[s].toLowerCase() + ' share.' : C.fmt(r.k - share) + ' more than your ' + C.NAMES[s].toLowerCase() + ' share.'),
    h('div', { cls: 'ate' }, Stepper(() => { c = Math.max(0.5, c - 0.5); draw(); }, () => { c = Math.min(4, c + 0.5); draw(); }, 'of it'), amount, btn('main', null, once(() => { addEntries(d, s, [C.recipeEntry(r, c, now())]); go(dayPath(d)); }), add)),
    h('div', { cls: 'ingh' }, h('h2', {}, 'You need'), seg), ing, h('h2', {}, 'How to make it'), h('ol', { cls: 'how' }, r.steps.map(x => h('li', {}, x))), h('p', { cls: 'soft small' }, 'The numbers are for one portion, worked out from the ingredients.'));
  draw(); return el;
}

/* ---------- a whole day, worked out ---------- */
let again = 0;
const planDay = () => { const d = today(), used = C.dayTotals(dayOf(d), state.set).logged; return planFor(d) || (!used && new Date(now()).getHours() < 11 && new Date(now()).getHours() >= 3) ? d : C.addDays(d, 1); };
const planSum = p => C.SLOTS.map(s => C.planEntry(p, s, RECIPES, 0)).reduce((a, e) => ({ k: a.k + e.k, p: a.p + e.p }), { k: 0, p: 0 });
function Plan() {
  const d = planDay(), kept = planFor(d), plan = kept || C.makeDay(RECIPES, state.set, taste(d), d + (again ? '#' + again : '')); if (!plan) { go('recipes'); return h('section'); }
  const sum = planSum(plan), left = state.set.kcal - sum.k, word = d === today() ? 'today' : 'tomorrow', dishes = C.SLOTS.map(s => [s, RECIPES.find(r => r.id === plan[s])]), size = s => s === 's' ? 1 : plan.c;
  const list = C.shopping(dishes.map(([s, r]) => [r, size(s) * people])), seg = h('div', { cls: 'seg small' }, [1, 2, 4].map(n => btn(n === people ? 'on' : '', null, () => { people = n; render(true); }, 'For ' + n)));
  const text = 'Shopping list\n\n' + list.buy.map(([n, q, same]) => '- ' + (same ? q : n + ', ' + q)).join('\n') + (list.home.length ? '\n\nProbably at home: ' + list.home.join(', ') : '') + '\n';
  return h('section', { cls: 'plan' }, h('header', { cls: 'head' }, back('recipes', 'Recipes'), h('h1', {}, word === 'today' ? 'Today, worked out' : 'Tomorrow, worked out')),
    h('p', { cls: 'total' }, h('span', {}, h('b', {}, C.fmt(sum.k)), 'calories'), h('span', {}, h('b', {}, String(sum.p)), 'g of protein')),
    h('p', { cls: 'soft center' }, (sum.p >= state.set.protein ? 'Your protein is in it' : 'Protein comes close') + (left >= 30 ? ', and ' + C.fmt(left) + ' stays free.' : '.')),
    h('ol', { cls: 'table' }, dishes.map(([s, r]) => h('li', {}, h('a', { href: '#/recipe/' + r.id + '/' + s + (d === today() ? '' : '/' + d) }, A.plate(r.art, r.id), h('span', {}, h('small', {}, C.NAMES[s] + (size(s) !== 1 ? ', ' + C.fmt2(size(s)) + ' portions' : '')), h('b', {}, r.n), h('span', { cls: 'nums' }, h('strong', {}, C.fmt(r.k * size(s))), ' kcal')))))),
    kept ? h('p', { cls: 'kept' }, A.icon('leaf'), 'Kept. The first screen shows each dish when it is time.') : btn('main', null, once(() => { state.plan = { ...plan, day: d }; save(); render(true); toast('Kept for ' + word, () => { state.plan = null; save(); render(true); }); }), 'Keep this for ' + word),
    btn('quiet', null, once(() => { state.plan = kept ? null : state.plan; again++; save(); render(true); }), kept ? 'Make a different day' : 'Another day'),
    h('div', { cls: 'ingh' }, h('h2', {}, 'To buy'), seg), h('ul', { cls: 'ing' }, list.buy.map(([n, q]) => h('li', {}, h('span', {}, n), h('span', {}, q)))), list.home.length > 0 && h('p', { cls: 'soft small home' }, 'Probably at home: ' + list.home.join(', ') + '.'),
    btn('main second', null, once(async () => { try { if (navigator.share) { await navigator.share({ text }); return; } } catch (e) { if (e && e.name === 'AbortError') return; } try { await navigator.clipboard.writeText(text); toast('The list is copied.'); } catch (e) { toast('The list could not be copied.'); } }), A.icon('share'), 'Send the shopping list'));
}

/* ---------- what it has learned ---------- */
function Tastes() {
  const k = C.likes(state.days, state.mem, RECIPES, today()), hd = head('weeks', 'Weeks', 'What the jar has learned');
  const mine = on => RECIPES.filter(r => state.mem[on][r.id]), row = (title, on) => mine(on).length > 0 && [h('h2', {}, title), h('div', { cls: 'shelf' }, mine(on).map(r => h('a', { href: '#/recipe/' + r.id + '/' + r.meal }, A.plate(r.art, r.id), h('span', {}, r.n))))];
  if (k.days < 3) return h('section', { cls: 'tastes' }, hd, h('div', { cls: 'soon' }, A.glass(k.days || 0.4, 4.5, { nomark: true }), h('p', { cls: 'guide' }, 'Write down three days and this page fills up: what you eat most, and where your protein comes from.')), row('You love', 'love'), row('Not for you', 'skip'));
  const src = k.sources, rest = Math.max(0, k.protein - src.reduce((a, x) => a + x.g, 0)), all = [...src, ...(rest > 0.5 ? [{ n: 'Everything else', g: rest }] : [])], L = A.layers(all.map(x => x.g / k.protein));
  const lab = h('ul', { cls: 'sources' }, all.map((x, i) => { const dot = h('i'); dot.style.background = L.colors[i]; return h('li', {}, dot, h('b', {}, x.n), h('span', {}, 'about ' + Math.max(1, Math.round(x.g)) + ' g a day')); }).reverse());
  return h('section', { cls: 'tastes' }, hd,
    h('h2', {}, 'Where your protein comes from'), h('div', { cls: 'proteins' }, L.el, lab),
    h('h2', {}, 'What you have most'), h('ul', { cls: 'most' }, C.SLOTS.filter(s => k.meals[s].times > 0).map(s => h('li', {}, A.glass(k.meals[s].k, state.set.share[s]), h('span', {}, h('b', {}, C.NAMES[s]), h('span', {}, k.meals[s].top.slice(0, 3).map(x => x.n).join(', '))), h('span', { cls: 'k' }, C.fmt(k.meals[s].k), h('small', {}, 'usually'))))),
    row('You love', 'love'), row('Not for you', 'skip'),
    Object.keys(state.miss).length > 0 && [h('h2', {}, 'Words it does not know yet'), h('p', { cls: 'soft' }, Object.keys(state.miss).slice(-12).join(', ') + '. They go along when you send your week, so they can be added.')],
    h('p', { cls: 'soft small end' }, 'Worked out on this phone from your last four weeks. It chooses the ideas you see first.'));
}

/* ---------- weeks ---------- */
function Weeks() {
  const set = state.set, t = today(), mon = C.monday(t), w = C.week(state.days, set, mon, t), first = Object.keys(state.days).filter(d => C.dayTotals(state.days[d], set).logged).sort()[0], old = [];
  for (let m = C.addDays(mon, -7), i = 0; first && m >= C.monday(first) && i < 26; m = C.addDays(m, -7), i++) old.push(C.week(state.days, set, m));
  const letter = d => C.parseDay(d).toLocaleDateString('en-US', { weekday: 'short' }).slice(0, 2);
  const is = x => 'about ' + C.fmt(x.kcal) + ' a day, ' + (x.kcal <= set.kcal ? 'inside your ' : 'a little more than your ') + C.fmt(set.kcal) + ', with ' + x.protein + ' g of protein.';
  const say = w.n ? 'On the ' + (w.n === 1 ? 'day' : w.n + ' days') + ' you wrote down: ' + is(w) : old[0] && old[0].n ? 'The week has just begun. Last week was ' + is(old[0]) : w.days.some(x => x.logged) ? 'The first day is in. From tomorrow on, this line tells you how the week is going.' : 'Nothing written down this week yet. Any day is a good day to start.', leafy = x => x.logged && x.protein >= set.protein;
  const range = s => { const a = C.parseDay(s), b = C.parseDay(C.addDays(s, 6)), f = { month: 'short', day: 'numeric' }; return a.toLocaleDateString('en-US', f).replace(' ', '\u00a0') + ' to ' + (a.getMonth() === b.getMonth() ? b.getDate() : b.toLocaleDateString('en-US', f).replace(' ', '\u00a0')); };
  return h('section', { cls: 'weeks' }, h('header', { cls: 'head' }, h('h1', {}, 'This week')),
    h('div', { cls: 'week' }, w.days.map(x => x.day > t ? h('span', { cls: 'wd later' }, A.glass(0, 1, { nomark: true }), h('b', {}, letter(x.day)), h('small', {}, ' ')) : h('a', { cls: 'wd' + (x.day === t ? ' now' : ''), href: '#/' + dayPath(x.day), 'aria-label': C.parseDay(x.day).toLocaleDateString('en-US', { weekday: 'long' }) + ': ' + (x.logged ? C.fmt(x.used) : 'nothing written down') }, A.glass(x.used, set.kcal, { leaf: leafy(x) }), h('b', {}, letter(x.day)), h('small', {}, x.logged ? C.fmt(x.used) : ' ')))),
    h('p', { cls: 'soft center small' }, 'The mark is ' + C.fmt(set.kcal) + '. A leaf means your protein was in it.'), h('p', { cls: 'guide' }, say),
    old.length > 0 && h('h2', {}, 'Before that'), old.length > 0 && h('ul', { cls: 'old' }, old.map(o => h('li', {}, h('span', { cls: 'rng' }, range(o.start)), h('span', { cls: 'bars' }, o.days.map(x => { const i = h('i', { cls: x.logged ? '' : 'none' }); if (leafy(x)) i.append(h('u')); i.style.height = (x.logged ? Math.max(8, Math.min(100, x.used / set.kcal * 66)) : 6) + '%'; return h('a', { href: '#/' + dayPath(x.day), 'aria-label': dateText(x.day) + ': ' + (x.logged ? C.fmt(x.used) : 'nothing written down') }, i); })), h('span', { cls: 'avg' }, o.n ? [h('b', {}, C.fmt(o.kcal)), h('small', {}, o.protein + ' g protein')] : h('small', {}, 'a quiet week'))))),
    h('a', { cls: 'learned', href: '#/tastes' }, A.layers([0.4, 0.25, 0.15, 0.2]).el, h('span', {}, h('b', {}, 'What the jar has learned'), h('span', {}, 'What you eat most, and where your protein comes from.')), A.icon('next')),
    h('div', { cls: 'sharebox' }, h('h2', {}, 'Send your week'), h('p', {}, 'One file with the last 7 days and their totals, what you had most often in the last four weeks, the recipes you love or do not want, and every word Calorie Jar did not know so far. Better recipes and foods come from it. You choose who gets it. Your photos and your targets stay here.'), btn('main', null, once(() => shareFile(C.addDays(t, -6), t, 'My last 7 days', 'week')), A.icon('share'), 'Send my last 7 days'),
      h('details', {}, h('summary', {}, 'Look at it first'), h('pre', {}, weekText(t).split(C.MARK)[0].trim()))),
    h('nav', { cls: 'menu', 'aria-label': 'More' }, h('a', { href: '#/numbers' }, A.icon('sliders'), 'My numbers', A.icon('next')), btn('', null, once(() => shareFile('0000-00-00', '9999-99-99', 'Everything in Calorie Jar', 'copy')), A.icon('box'), 'Keep a copy of everything', A.icon('next')), btn('', null, pickCopy, A.icon('in'), 'Bring a copy back', A.icon('next')), h('a', { href: '#/about' }, A.icon('info'), 'About Calorie Jar', A.icon('next'))));
}
const weekText = t => C.exportText(state, C.addDays(t, -6), t, 'My last 7 days', false, C.likes(state.days, state.mem, RECIPES, t));
const sentNow = kind => { if (kind === 'week') { state.sent = today(); save(); } };
async function shareFile(from, to, title, kind) {
  const text = kind === 'copy' ? C.exportText(state, from, to, title, true) : weekText(to), name = 'calorie-jar-' + kind + '-' + today() + '.txt', file = new File([text], name, { type: 'text/plain' });
  try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file] }); sentNow(kind); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
  const u = URL.createObjectURL(file), a = h('a', { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 10000); sentNow(kind); toast('Saved as ' + name);
}
function pickCopy() {
  const i = h('input', { type: 'file', accept: '.txt,text/plain' });
  i.addEventListener('change', async () => { const f = i.files[0]; if (!f) return; let d = null; try { d = f.size < 2e7 ? C.importText(await f.text()) : null; } catch (e) { d = null; }
    if (!d) return toast('That is not a Calorie Jar copy, so nothing was changed.'); state = C.merge(state, d); save(); rebook(); render(); toast('Your copy is back. Nothing on this phone was removed.'); });
  i.click();
}
function Numbers() {
  const set = state.set, bump = (k, p) => { const bad = limitNote(k, p); if (bad) return toast(bad); state.set = k !== set.kcal ? C.makeSettings(k, p) : { ...set, protein: p }; save(); render(true); };
  const row = (name, val, unit, minus, plus) => h('div', { cls: 'num' }, h('span', {}, name), Stepper(minus, plus, name), h('b', {}, C.fmt(val), h('small', {}, unit)));
  const sh = (s, x) => { state.set = C.setShare(state.set, s, state.set.share[s] + x); save(); render(true); };
  return h('section', { cls: 'numbers' }, head('weeks', 'Weeks', 'My numbers'), row('Calories a day', set.kcal, '', () => bump(set.kcal - 50, set.protein), () => bump(set.kcal + 50, set.protein)), row('Protein a day', set.protein, ' g', () => bump(set.kcal, set.protein - 5), () => bump(set.kcal, set.protein + 5)),
    h('h2', {}, 'How the day is poured'), h('p', { cls: 'soft' }, 'A starting idea. What you take from one meal goes to “in between”.'),
    h('div', { cls: 'glasses still' }, C.SLOTS.map(s => h('span', { cls: 'pour' }, h('span', { cls: 'gl' }, A.glass(set.share[s], set.kcal / 2.4, { nomark: true })), h('span', { cls: 'nm' }, C.NAMES[s])))),
    ['b', 'l', 'd'].map(s => row(C.NAMES[s], set.share[s], '', () => sh(s, -10), () => sh(s, 10))), h('div', { cls: 'num' }, h('span', {}, 'In between'), h('span', { cls: 'soft small' }, 'the rest'), h('b', {}, C.fmt(set.share.s))));
}
let sure = false;
function About() {
  return h('section', { cls: 'about' }, head('weeks', 'Weeks', 'About Calorie Jar'),
    h('p', {}, 'Everything you write stays on this phone. Calorie Jar has no account and no server, and it cannot send anything by itself. If you delete the app, your days go with it, so keep a copy now and then.'),
    h('p', {}, 'Household portions are averages, so the numbers steer you well but are never exact. Calorie Jar does arithmetic. It does not give medical advice.'),
    h('h2', {}, 'Where the numbers come from'), h('p', {}, 'Max Rubner-Institut (2025): Bundeslebensmittelschlüssel (BLS), Version 4.0, Karlsruhe, DOI 10.25826/Data20251217-134202-0, license ', h('a', { href: 'https://creativecommons.org/licenses/by/4.0/', target: '_blank', rel: 'noopener noreferrer' }, 'CC BY 4.0'), '. Changes: a selection of foods, English names, values rounded, some mixed into dishes.'), h('p', {}, 'U.S. Department of Agriculture, Agricultural Research Service: FoodData Central, FNDDS 2021-2023 and SR Legacy, public domain (CC0). Selected, renamed, and rounded.'), h('p', {}, 'Oatly Barista: the pack label as the store and Open Food Facts list it, per 100 ml.'), h('p', {}, 'Products from the store: ', h('a', { href: 'https://world.openfoodfacts.org', target: '_blank', rel: 'noopener noreferrer' }, 'Open Food Facts'), ' and its volunteers, ', h('a', { href: 'https://opendatacommons.org/licenses/odbl/1-0/', target: '_blank', rel: 'noopener noreferrer' }, 'Open Database License'), '. A selection, names shortened, values rounded. If the pack says something else, the pack is right. The whole list is the file shop.json at this address, free to use under the same license.'),
    h('p', { cls: 'soft small' }, 'Version ' + VERSION),
    btn('quiet', null, () => { if (!sure) { sure = true; render(true); return; } sure = false; localStorage.removeItem(KEY); localStorage.removeItem(KEY + '.bak'); state = structuredClone(EMPTY); rebook(); photos.tidy(); turn = { day: '', n: 0 }; again = 0; location.hash = '#/'; render(); toast('Everything is erased.'); }, sure ? 'Yes, erase all my days for good' : 'Erase everything on this phone'), sure && btn('quiet', null, () => { sure = false; render(true); }, 'No, keep it'));
}

/* ---------- drawing the screen ---------- */
let lastPath = null;
function render(stay) {
  const g = view.querySelector('.withglass .glass'), at = g && g.getBoundingClientRect(); cup = g && at.bottom > 20 && at.top < innerHeight ? { d: g.of.slice(0, 10), s: g.of.slice(10), u: g.at, at } : null;
  const y = scrollY, [a, b, c, d] = route(), path = location.hash; if (a !== 'about') sure = false; let el, tab = 'today';
  if (path !== lastPath) { edits = {}; openRow = null; }
  if (!state.set) { el = Welcome(); tab = null; }
  else if (a === 'day') el = Today(okDay(b));
  else if (a === 'meal') el = Meal(okDay(b), okSlot(c)); else if (a === 'guess') el = Guess(okDay(b), okSlot(c), d); else if (a === 'packet') el = Packet(okDay(b), okSlot(c), d); else if (a === 'entry') el = Entry(okDay(b), okSlot(c), d);
  else if (a === 'recipes') { el = Recipes(okSlot(b), okDay(c)); tab = 'recipes'; } else if (a === 'recipe') { el = Recipe(b, okSlot(c), okDay(d)); tab = 'recipes'; } else if (a === 'plan') { el = Plan(); tab = 'recipes'; }
  else if (a === 'weeks') { el = Weeks(); tab = 'weeks'; } else if (a === 'tastes') { el = Tastes(); tab = 'weeks'; } else if (a === 'numbers') { el = Numbers(); tab = 'weeks'; } else if (a === 'about') { el = About(); tab = 'weeks'; }
  else el = Today(today());
  view.replaceChildren(el); tabs.hidden = !tab;
  tabs.replaceChildren(...[['today', '', 'Today'], ['recipes', 'recipes', 'Recipes'], ['weeks', 'weeks', 'Weeks']].map(([k, p, n]) => h('a', { href: '#/' + p, cls: k === tab ? 'on' : '', 'aria-current': k === tab ? 'page' : null }, A.icon(k), h('span', {}, n))));
  if (stay) scrollTo(0, y); else if (a === 'weeks' && b === 'send' && path !== lastPath && $('.sharebox')) $('.sharebox').scrollIntoView({ block: 'center' }); else if (path !== lastPath) { scrollTo(0, 0); if (lastPath !== null) view.focus({ preventScroll: true }); }
  lastPath = path; land();
}
/* The glass that was just filled is the one that lands in its place: same glass, shorter way than a new screen. */
function land() {
  const c = cup; cup = null; if (!c || !c.g || !c.g.isConnected || A.still()) return;
  const b = c.g.getBoundingClientRect(); if (!b.width) return; c.g.classList.add('lands');
  c.g.animate([{ transform: `translate(${c.at.left - b.left}px, ${c.at.top - b.top}px) scale(${c.at.width / b.width})` }, { transform: 'none' }], { duration: 340, easing: 'cubic-bezier(0.3, 0.9, 0.3, 1)' }).finished.catch(() => {}).then(() => c.g.classList.remove('lands'));
}
addEventListener('hashchange', () => render());
let shown = today();
document.addEventListener('visibilitychange', () => { if (document.hidden) return; if (fresh && ![...document.querySelectorAll('input[type=text]')].some(i => i.value)) { location.reload(); return; } if (shown !== today()) { shown = today(); if (/^#?\/?$/.test(location.hash)) render(); } });
addEventListener('storage', e => { if (e.key === KEY && e.newValue) { state = load(); rebook(); render(true); } });

/* ---------- start ---------- */
if (window.top !== window.self) { document.body.textContent = 'Please open Calorie Jar on its own page.'; return; } // never inside somebody else's page
let fresh = false;
const get = f => fetch(f).then(r => { if (!r.ok) throw new Error(f); return r.json(); });
view.replaceChildren(h('p', { cls: 'loading' }, 'Filling the jar'));
Promise.all([get('foods.json'), get('recipes.json')]).then(([f, r]) => {
  FOODS = f; RECIPES = r; rebook(); render(); photos.tidy();
  const again = () => { const w = $('#what'); if (w && w.value) w.dispatchEvent(new Event('input')); }; // what is typed already is read once more
  get('more.json').then(m => { MORE = m; C.addMore(book, m); again(); }).catch(() => {});
  get('shop.json').then(x => { SHOP = book.shop = C.makeShop(x); again(); }).catch(() => {});
}).catch(() => view.replaceChildren(h('section', { cls: 'welcome' }, h('h1', {}, 'The food list did not load'), h('p', {}, 'Your days are safe on this phone. Please check the connection once and try again.'), btn('main', null, () => location.reload(), 'Try again'))));
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === '127.0.0.1')) {
  const had = !!navigator.serviceWorker.controller; navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) fresh = true; });
}
})();
