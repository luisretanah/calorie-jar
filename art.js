/* Calorie Jar: the drawings. The jar and its four glasses, and every plate, drawn from the recipe's own ingredients. */
(function (root) {
'use strict';
const NS = 'http://www.w3.org/2000/svg';
function s(tag, at, ...kids) {
  const el = document.createElementNS(NS, tag);
  for (const k in at) if (at[k] !== undefined && at[k] !== null) el.setAttribute(k, at[k]);
  for (const c of kids.flat()) if (c) el.append(c);
  return el;
}
let ids = 0;
const uid = p => p + (++ids);

/* ---------- the jar ---------- */
const TOP = 78, BOTTOM = 312; // the liquid stands between these two heights
const half = y => { // half width of the inside at a height: wide mouth, round shoulder, a soft belly, rounded foot
  if (y < 64) return 78;
  const belly = 122 - Math.pow((y - 200) / 112, 2) * 5;
  if (y < 136) return 78 + Math.sqrt(1 - Math.pow((136 - y) / 72, 2)) * (belly - 78);
  if (y < 268) return belly;
  return belly - (1 - Math.sqrt(Math.max(0, 1 - Math.pow((y - 268) / 44, 2)))) * 42;
};
const LEVELS = (() => { // the picture is honest: half of the day is half of the drink, not half of the height
  const a = []; let sum = 0;
  for (let y = BOTTOM; y >= TOP; y--) { sum += half(y); a.push([y, sum]); }
  return a.map(([y, v]) => [y, v / sum]);
})();
function levelY(f) { f = Math.max(0, Math.min(1, f)); if (f <= 0) return BOTTOM + 14; for (const [y, v] of LEVELS) if (v >= f) return y; return TOP; }
function outline(grow) {
  const L = [], R = [];
  for (let y = 40; y <= 312; y += 2) { const w = half(y) + grow; L.push((160 - w).toFixed(1) + ' ' + y); R.unshift((160 + w).toFixed(1) + ' ' + y); }
  return 'M' + L.join('L') + 'L' + R.join('L') + 'Z';
}
/* ---------- one clock for everything that pours: the level goes first, the surface settles after it ---------- */
const POUR = 850, SETTLE = 1500, still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function flow(step, wait, sway, pour) { // step gets how far the pour is (0 to 1) and the tilt of the surface; returns a stop
  if (still()) { step(1, 0); return () => {}; }
  let raf = 0; const t0 = performance.now() + (wait || 0), len = pour || POUR; step(0, 0);
  const tick = now => { const t = Math.max(0, now - t0), p = Math.min(1, t / len), end = t >= SETTLE; step(1 - Math.pow(1 - p, 3), end ? 0 : sway * Math.sin(t / 1000 * 11) * Math.exp(-t / 1000 * 3.2)); if (!end) raf = requestAnimationFrame(tick); };
  raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf);
}

function jar() {
  const id = uid('c'), clip = id + 'i', liq = id + 'l', wet = id + 'w', dry = id + 'd';
  const liquid = s('rect', { x: 20, width: 280, height: 330, fill: `url(#${liq})` });
  const surface = s('ellipse', { cx: 160, ry: 7, class: 'surface' });
  const drink = s('g', {}, liquid, surface);
  const wetR = s('rect', { x: 0, width: 320, height: 400 }), dryR = s('rect', { x: 0, y: -10, width: 320 });
  const text = c => s('g', { class: c, 'text-anchor': 'middle' }, s('text', { x: 160, y: 226, class: 'big' }), s('text', { x: 160, y: 254, class: 'cap' }));
  const inWet = text('wet'), inDry = text('dry');
  /* the mint grows with the protein: one leaf for each third */
  const leaves = [[184, 48, 0, 'M184 48c10-8 21-9 32-3-9 9-21 10-32 3z'], [190, 34, 1 / 3, 'M190 34c-14-2-22-10-24-22 13 0 22 8 24 22z'], [196, 24, 2 / 3, 'M196 24c2-13 10-21 23-23 0 13-9 22-23 23z']].map(([x, y, from, d]) => [x, y, from, s('path', { d })]);
  const glow = s('ellipse', { cx: 196, cy: 324, rx: 138, ry: 15, fill: `url(#${id}g)` });
  const el = s('svg', { viewBox: '0 0 320 344', class: 'jar', 'aria-hidden': 'true' },
    s('defs', {},
      s('clipPath', { id: clip }, s('path', { d: outline(-3) })),
      s('clipPath', { id: wet }, wetR), s('clipPath', { id: dry }, dryR),
      s('linearGradient', { id: liq, x1: 0, y1: 0, x2: 0.25, y2: 1 }, s('stop', { offset: 0, class: 'q1' }), s('stop', { offset: 0.55, class: 'q2' }), s('stop', { offset: 1, class: 'q3' })),
      s('radialGradient', { id: id + 'g' }, s('stop', { offset: 0, class: 'q2', 'stop-opacity': 0.75 }), s('stop', { offset: 1, class: 'q1', 'stop-opacity': 0 })),
      s('linearGradient', { id: id + 'h', x1: 0, x2: 1 }, s('stop', { offset: 0, 'stop-color': '#fff', 'stop-opacity': 0.85 }), s('stop', { offset: 1, 'stop-color': '#fff', 'stop-opacity': 0 }))),
    glow, s('ellipse', { cx: 160, cy: 321, rx: 108, ry: 8, class: 'shade' }),
    s('path', { d: outline(0), class: 'glassfill' }),
    s('g', { 'clip-path': `url(#${clip})` }, drink,
      s('path', { d: 'M56 150c-5 36-4 80 5 112', class: 'shine wide' }), s('path', { d: 'M267 156c4 32 4 62 0 90', class: 'shine' })),
    s('g', { 'clip-path': `url(#${wet})` }, inWet), s('g', { 'clip-path': `url(#${dry})` }, inDry),
    s('path', { d: outline(0), class: 'glassline' }),
    s('path', { d: 'M84 44c34 9 118 11 152 3M84 56c34 9 118 11 152 3', class: 'glassline thread' }), // the thread of a screw top is what makes it a jar
    s('path', { d: 'M78 22v11c0 11 164 11 164 0V22', class: 'glassline lip' }),
    s('ellipse', { cx: 160, cy: 22, rx: 82, ry: 8, class: 'glassline rim' }),
    s('g', { class: 'sprig', transform: 'translate(24 4)' }, s('path', { d: 'M168 82C178 54 188 32 204 10', class: 'stem' }), leaves.map(l => l[3])));
  let now = null, stop = () => {};
  const put = (f, n, m, tilt) => {
    const y = levelY(f); now = [f, n, m]; drink.setAttribute('transform', tilt ? `rotate(${tilt.toFixed(2)} 160 ${y.toFixed(1)})` : '');
    leaves.forEach(([x, z, from, leaf]) => { const k = 0.3 + 0.75 * Math.max(0, Math.min(1, (m - from) * 3)); leaf.setAttribute('transform', `translate(${x} ${z}) scale(${k.toFixed(3)}) translate(${-x} ${-z})`); });
    liquid.setAttribute('y', y); surface.setAttribute('cy', y); surface.setAttribute('rx', f > 0 ? half(Math.min(y, 311)) - 3 : 0);
    wetR.setAttribute('y', y); dryR.setAttribute('height', Math.max(0, y + 10)); glow.setAttribute('opacity', (0.15 + 0.85 * Math.max(0, Math.min(1, f))).toFixed(3));
    for (const g of [inWet, inDry]) g.firstChild.textContent = root.Core.fmt(Math.abs(n));
  };
  const set = (f, n, cap, quiet, m = 1, wait = 0) => {
    for (const g of [inWet, inDry]) g.lastChild.textContent = cap;
    stop(); if (!now || quiet || (now[0] === f && now[1] === n)) return put(f, n, m);
    const [f0, n0, m0] = now, mix = (a, b, p) => a + (b - a) * p;
    stop = flow((p, tilt) => put(mix(f0, f, p), Math.round(mix(n0, n, p)), mix(m0, m, p), tilt), wait, Math.min(3.2, 1 + Math.abs(f - f0) * 9));
  };
  return { el, set };
}

/* ---------- a glass: filled to what was used, with a mark at the suggested amount ---------- */
function glass(used, share, opt) {
  opt = opt || {};
  const id = uid('g'), MARKED = 0.66, H = 78, y0 = 88, w = v => 23 + (y0 - v) / H * 6, ym = y0 - MARKED * H;
  const shape = 'M10.5 8L16.5 86Q17 91 22 91H58Q63 91 63.5 86L69.5 8';
  const foot = s('ellipse', { cx: 43, cy: 92, rx: 25, ry: 3.4 }), rect = s('rect', { x: -10, width: 100, height: 100, fill: `url(#${id}l)` }), top = s('ellipse', { cx: 40, ry: 2.6, class: 'surface' }), drink = s('g', {}, rect, top), juice = s('g', { 'clip-path': `url(#${id})`, class: 'juice' }, drink);
  const el = s('svg', { viewBox: '0 0 80 98', class: 'glass' + (opt.cls ? ' ' + opt.cls : ''), 'aria-hidden': 'true' },
    s('defs', {}, s('clipPath', { id }, s('path', { d: shape + 'Z' })), s('linearGradient', { id: id + 'l', x1: 0, y1: 0, x2: 0, y2: 1 }, s('stop', { offset: 0, class: 'q1' }), s('stop', { offset: 1, class: 'q2' }))),
    foot, s('path', { d: shape + 'Z', class: 'glassfill' }), juice,
    share > 0 && !opt.nomark && s('path', { d: `M${40 - w(ym)} ${ym}h9M${40 + w(ym)} ${ym}h-9`, class: 'mark' }),
    s('path', { d: shape, class: 'glassline' }), s('ellipse', { cx: 40, cy: 8, rx: 29.5, ry: 3, class: 'glassline' }), s('path', { d: 'M20 22l3.6 46', class: 'shine' }),
    opt.leaf && s('g', { class: 'mint' }, s('path', { d: 'M58 12C60 6 63 2 67-1', class: 'stem' }), s('path', { d: 'M61 5c-8 0-13-4-15-10 8-1 13 3 15 10z' }), s('path', { d: 'M64 2c3-7 8-10 15-9-2 7-8 10-15 9z' })));
  const put = (u, tilt) => {
    const f = Math.max(0, Math.min(1, share > 0 ? u / share * MARKED : u > 0 ? 1 : 0)), y = y0 - f * H; el.at = u;
    foot.setAttribute('class', f > 0 ? 'puddle' : 'shade'); juice.setAttribute('visibility', f > 0 ? 'visible' : 'hidden'); rect.setAttribute('y', y); top.setAttribute('cy', y); top.setAttribute('rx', w(y)); drink.setAttribute('transform', tilt ? `rotate(${tilt.toFixed(2)} 40 ${y.toFixed(1)})` : '');
  };
  let stop = () => {};
  el.pour = (to, o = {}) => { stop(); const a = el.at; stop = flow((p, tilt) => { put(a + (to - a) * p, tilt); if (o.each) o.each(p); }, o.wait, o.sway === undefined ? 5 : o.sway, o.ms); };
  put(used); return el;
}

/* ---------- a tall glass in layers: where the protein comes from ---------- */
const LAYER = ['#2A5DA8', '#7FB2E0', '#FF9A5C', '#F7C6D3', '#D3E3F2'];
function layers(shares) { // shares: numbers that add up to 1, the biggest at the bottom
  const id = uid('y'), y0 = 226, H = 176, w = y => 34 + (y0 - y) / H * 12, all = [], at = []; let y = y0 + 4;
  shares.forEach((q, i) => { const b = y; y = i === shares.length - 1 ? y0 - H : Math.max(y0 - H, y - q * H); at.push((b + y) / 2); all.push(s('path', { d: `M0 ${y}q30 ${i % 2 ? 6 : -6} 60 0t60 0V${b + 8}H0Z`, fill: LAYER[i] })); });
  const shape = 'M12 14L24 226Q25 234 33 234H87Q95 234 96 226L108 14';
  const el = s('svg', { viewBox: '0 0 120 246', class: 'layers', 'aria-hidden': 'true' }, s('defs', {}, s('clipPath', { id }, s('path', { d: shape + 'Z' }))),
    s('ellipse', { cx: 64, cy: 236, rx: 46, ry: 6, class: 'shade' }), s('path', { d: shape + 'Z', class: 'glassfill' }), s('g', { 'clip-path': `url(#${id})` }, ...all.reverse(), s('ellipse', { cx: 60, cy: y0 - H, rx: w(y0 - H), ry: 5, fill: '#FFFFFF', opacity: .5 })),
    s('path', { d: shape, class: 'glassline' }), s('ellipse', { cx: 60, cy: 14, rx: 48, ry: 5, class: 'glassline' }), s('path', { d: 'M27 34l9 158', class: 'shine' }), s('path', { d: 'M78 52L92 2', stroke: '#F3B13C', 'stroke-width': 6, 'stroke-linecap': 'round' }));
  return { el, at: at.map(v => v / 246), colors: LAYER };
}

/* ---------- the back of a packet, with the two lines that count ---------- */
function label() {
  const t = (x, y, c, v, end) => { const e = s('text', { x, y, class: c, 'text-anchor': end ? 'end' : 'start' }); e.textContent = v; return e; };
  const row = (y, n, v, hit) => [hit && s('rect', { x: 14, y: y - 19, width: 272, height: 27, rx: 7, class: 'pen' }), t(24, y, hit ? 'lb hit' : 'lb', n), t(276, y, hit ? 'lb hit' : 'lb', v, true), s('path', { d: `M24 ${y + 10}H276`, class: 'lr' })];
  const dot = (y, n) => [s('circle', { cx: 300, cy: y - 5, r: 12, class: 'ld' }), Object.assign(s('text', { x: 300, y, class: 'ln', 'text-anchor': 'middle' }), { textContent: n })];
  return s('svg', { viewBox: '0 0 320 172', class: 'label', role: 'img', 'aria-label': 'The table on the back of a packet. Brennwert, the number before kcal, and Eiweiß, both in the column for 100 grams.' },
    s('path', { d: 'M8 6H292V160l-8 6-8-6-8 6-8-6-8 6-8-6-8 6-8-6-8 6-8-6-8 6-8-6-8 6-8-6-8 6-8-6-8 6-8-6-8 6-8-6-8 6-8-6-8 6-8-6-8 6-8-6-8 6-8-6-8 6-8-6-8 6-8-6-8 6-8-6-8 6-8-6-4 3Z', class: 'paper' }),
    t(24, 30, 'lh', 'Nährwerte'), t(276, 30, 'lh', 'je 100 g', true), s('path', { d: 'M24 38H276', class: 'lr thick' }), ...row(61, 'Brennwert', '257 kJ / 61 kcal', true), ...row(89, 'Fett', '0,2 g'), ...row(117, 'Kohlenhydrate', '4,0 g'), ...row(145, 'Eiweiß', '11 g', true), ...dot(61, '1'), ...dot(145, '2'));
}

/* ---------- plates ---------- */
function rnd(seed) { let a = 0; for (const c of seed) a = (a * 31 + c.charCodeAt(0)) >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function mix(hex, to, k) { const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), a = p(hex), b = p(to); return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * k).toString(16).padStart(2, '0')).join(''); }
const dark = (c, k) => mix(c, '#3A1D12', k), light = (c, k) => mix(c, '#FFFFFF', k);

function plate(spec, name) {
  const [vessel, base, ...layers] = spec, r = rnd(name), R = (a, b) => a + r() * (b - a);
  const id = uid('p'), food = s('g', { 'clip-path': `url(#${id})` }), all = [];
  const flat = vessel === 'plate' || vessel === 'glaze', well = flat ? 70 : vessel === 'board' ? 82 : 75;
  const put = (group) => all.push(s('g', {}, s('g', { class: 'sh', transform: 'translate(1.4 3)' }, group.cloneNode(true)), group));
  const spread = layers.filter(l => !/^(pool|toast|pizza|dust|herbs|wrap|pasta|fillet|discs|egg|eggs|crumbs|pool-s|halfegg)$/.test(l[0])), turn = R(0, 6.28);
  const spot = l => { const i = spread.indexOf(l), n = spread.length, a = turn + i / n * 6.283; return n === 1 ? [100, 100, 46] : [100 + Math.cos(a) * 36, 100 + Math.sin(a) * 36, n === 2 ? 38 : 31]; };
  const near = (cx, cy, rad, n, gap) => { const out = []; for (let t = 0; t < 400 && out.length < n; t++) { const a = R(0, 6.28), d = Math.sqrt(r()) * rad, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d; if (Math.hypot(x - 100, y - 100) < well - 7 && out.every(o => Math.hypot(o[0] - x, o[1] - y) > gap)) out.push([x, y]); } return out; };
  const rot = (x, y, a) => `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${a.toFixed(0)})`;
  const g = (...k) => s('g', {}, ...k);
  const M = {
    pool: (c) => all.push(s('circle', { cx: 100, cy: 100, r: well, fill: c }), s('path', { d: `M${100 - well * .7} ${100 - well * .35}a${well * .8} ${well * .8} 0 0 1 ${well * .9}-${well * .38}`, fill: 'none', stroke: light(c, .5), 'stroke-width': 4, 'stroke-linecap': 'round', opacity: .55 })),
    'pool-s': (c) => { const a = turn + 1, x = 100 + Math.cos(a) * 12, y = 100 + Math.sin(a) * 12, p = []; for (let i = 0; i < 9; i++) { const t = i / 9 * 6.283, q = R(29, 37); p.push([x + Math.cos(t) * q, y + Math.sin(t) * q]); } put(g(s('path', { d: blob(p), fill: c }), s('path', { d: `M${x - 18} ${y - 14}q14-13 32-7`, fill: 'none', stroke: light(c, .45), 'stroke-width': 3.4, 'stroke-linecap': 'round', opacity: .7 }))); },
    dip: (c, l) => { const [x, y] = spot(l), p = []; for (let i = 0; i < 9; i++) { const t = i / 9 * 6.283, q = R(24, 29); p.push([x + Math.cos(t) * q, y + Math.sin(t) * q]); } put(g(s('path', { d: blob(p), fill: c }), s('path', { d: `M${x - 13} ${y + 1}c2-13 20-15 25-4s-8 18-16 10`, fill: 'none', stroke: dark(c, .16), 'stroke-width': 3, 'stroke-linecap': 'round' }))); },
    berries: (c, l) => put(g(near(...spot(l), 8, 13).map(([x, y]) => { const q = R(7, 9.5); return g(s('circle', { cx: x, cy: y, r: q, fill: c }), s('circle', { cx: x - q * .3, cy: y - q * .35, r: q * .32, fill: light(c, .55) })); }))),
    oats: (c, l) => put(g(near(...spot(l), 30, 5).map(([x, y]) => s('ellipse', { rx: 5.2, ry: 3.2, fill: r() < .5 ? c : light(c, .35), transform: rot(x, y, R(0, 180)) })))),
    nuts: (c, l) => put(g(near(...spot(l), 8, 11).map(([x, y]) => g(s('path', { d: 'M-9 0Q-3-7 9 0Q-3 7-9 0Z', fill: c, transform: rot(x, y, R(0, 360)) }))))),
    toast: (c) => { const a = R(-14, 14); put(s('g', { transform: rot(100, 100, a) }, s('path', { d: 'M-46-30Q-54-54-26-52Q0-60 26-52Q54-54 46-30V40Q46 50 36 50H-36Q-46 50-46 40Z', fill: dark(c, .25) }), s('path', { d: 'M-39-28Q-46-46-24-45Q0-52 24-45Q46-46 39-28V36Q39 43 32 43H-32Q-39 43-39 36Z', fill: light(c, .38) }))); },
    egg: () => fried(100, 98, 1.25), eggs: () => { fried(76, 86, .92); fried(124, 114, .92); },
    halfegg: () => [[70, 74, -20], [84, 118, 30]].forEach(([x, y, a]) => put(s('g', { transform: rot(x, y, a) }, s('ellipse', { rx: 18, ry: 23, fill: '#FFFEFA' }), s('circle', { cy: 3, r: 10.5, fill: '#F7B52C' }), s('circle', { cx: -3, cy: 0, r: 3, fill: '#FFD980' })))),
    slices: (c, l) => put(g(near(...spot(l), 5, 15).map(([x, y]) => { const q = R(11.5, 14); return g(s('circle', { cx: x, cy: y, r: q, fill: dark(c, .18) }), s('circle', { cx: x, cy: y, r: q - 2, fill: light(c, .42) }), s('circle', { cx: x, cy: y, r: q * .42, fill: light(c, .12) })); }))),
    herbs: (c) => put(g(near(100, 100, well - 14, 11, 15).map(([x, y]) => s('path', { d: 'M-5 0Q0-4.5 6 0Q0 4.5-5 0Z', fill: r() < .5 ? c : dark(c, .2), transform: rot(x, y, R(0, 360)) })))),
    dust: (c) => all.push(g(near(100, 100, well - 12, 46, 5).map(([x, y]) => s('circle', { cx: x, cy: y, r: R(.8, 1.9), fill: c })))),
    chunks: (c, l) => put(g(near(...spot(l), 8, 12).map(([x, y]) => cube(x, y, R(6.5, 8.5), c)))),
    'chunks-l': (c, l) => put(g(near(...spot(l), 6, 18).map(([x, y]) => cube(x, y, R(11, 13.5), c)))),
    crumbs: (c) => put(g(near(100 + Math.cos(turn + 1) * 12, 100 + Math.sin(turn + 1) * 12, 32, 34, 6).map(([x, y]) => s('circle', { cx: x, cy: y, r: R(2.4, 4.4), fill: r() < .5 ? c : light(c, .18) })))),
    ribbons: (c, l) => { const [x, y] = spot(l); put(g([-1, 0, 1].map(i => { const a = 20, d = 'M-28 0q9-11 18 0t18 0t18 0'; return s('g', { transform: rot(x, y + i * 13, a) }, s('path', { d, fill: 'none', stroke: dark(c, .14), 'stroke-width': 13, 'stroke-linecap': 'round' }), s('path', { d, fill: 'none', stroke: light(c, .22), 'stroke-width': 7.5, 'stroke-linecap': 'round' })); }))); },
    discs: (c) => [[92, 112], [108, 102], [98, 92]].forEach(([x, y]) => put(g(s('circle', { cx: x, cy: y, r: 41, fill: dark(c, .2) }), s('circle', { cx: x - 1, cy: y - 1.5, r: 37.5, fill: c }), s('circle', { cx: x - 4, cy: y - 5, r: 25, fill: light(c, .16) })))),
    'discs-s': (c) => put(g(near(100, 100, 50, 7, 26).map(([x, y]) => g(s('circle', { cx: x, cy: y, r: R(11, 14), fill: c }), s('circle', { cx: x + 2, cy: y + 2, r: 6, fill: dark(c, .1) }))))),
    swirl: (c, l) => { const [x, y] = spread.length > 1 ? spot(l) : [100, 100], p = []; for (let i = 0; i < 9; i++) { const t = i / 9 * 6.283, q = R(23, 28); p.push([x + Math.cos(t) * q, y + Math.sin(t) * q]); } put(g(s('path', { d: blob(p), fill: c }), s('path', { d: `M${x} ${y}c5-5 11 2 7 8s-18 6-20-5s12-20 24-14`, fill: 'none', stroke: dark(c, .13), 'stroke-width': 3, 'stroke-linecap': 'round' }))); },
    leaves: (c, l) => put(g(near(...spot(l), 8, 11).map(([x, y]) => { const k = R(.85, 1.2); return s('g', { transform: rot(x, y, R(0, 360)) + ` scale(${k.toFixed(2)})` }, s('path', { d: 'M-15 0Q-4-12 15 0Q-4 12-15 0Z', fill: r() < .5 ? c : light(c, .18) }), s('path', { d: 'M-13 0H11', stroke: light(c, .45), 'stroke-width': 1.3 })); }))),
    grain: (c, l) => put(g(near(...spot(l).slice(0, 2), 42, 85, 4.4).map(([x, y]) => s('ellipse', { rx: 4, ry: 1.9, fill: r() < .5 ? light(c, .5) : c, stroke: dark(c, .12), 'stroke-width': .5, transform: rot(x, y, R(0, 180)) })))),
    'grain-s': (c, l) => { const [x, y] = spot(l); all.push(s('circle', { cx: x, cy: y, r: 27, fill: dark(c, .07) })); put(g(near(x, y, 27, 60, 3.9).map(([a, b]) => s('ellipse', { rx: 4, ry: 1.9, fill: r() < .5 ? '#FFFFFF' : c, stroke: dark(c, .14), 'stroke-width': .5, transform: rot(a, b, R(0, 180)) })))); },
    strips: (c, l) => { const [x, y] = spot(l), a = R(0, 180); put(g([-2, -1, 0, 1, 2].map(i => { const q = a * Math.PI / 180; return s('g', { transform: rot(x - Math.sin(q) * i * 9 + R(-3, 3), y + Math.cos(q) * i * 9 + R(-3, 3), a + R(-12, 12)) }, s('rect', { x: -19, y: -4.6, width: 38, height: 9.2, rx: 4.2, fill: c }), s('rect', { x: -15, y: -3, width: 27, height: 2.4, rx: 1.2, fill: light(c, .42) })); }))); },
    beans: (c, l) => put(g(near(...spot(l), 13, 12).map(([x, y]) => s('g', { transform: rot(x, y, R(0, 360)) }, s('path', { d: 'M-8 1C-9-6-3-7 0-5C4-7 9-5 8 1C7 7-7 7-8 1Z', fill: c }), s('path', { d: 'M-5-1q2-3 5-2', stroke: light(c, .6), 'stroke-width': 1.6, fill: 'none', 'stroke-linecap': 'round' }))))),
    shreds: (c, l) => put(g(near(...spot(l), 24, 5).map(([x, y]) => s('path', { d: 'M-11 0q11-6 22 0', fill: 'none', stroke: r() < .5 ? c : light(c, .25), 'stroke-width': 3, 'stroke-linecap': 'round', transform: rot(x, y, R(0, 180)) })))),
    wrap: (c) => [[82, 88, -32], [116, 116, -32]].forEach(([x, y, a]) => put(s('g', { transform: rot(x, y, a) }, s('rect', { x: -48, y: -17, width: 96, height: 34, rx: 15, fill: c }), s('path', { d: 'M-40-9q40-9 80 0', fill: 'none', stroke: light(c, .5), 'stroke-width': 3, 'stroke-linecap': 'round' }), ...[-26, -6, 14].map(q => s('ellipse', { cx: q, cy: 5, rx: 6, ry: 3, fill: dark(c, .28), opacity: .55 }))))),
    pasta: (c) => { const k = []; for (let i = 0; i < 34; i++) { const q = 12 + i * 1.45, a = R(0, 6.28), b = a + R(1.6, 3.4), x = 100 + R(-6, 6), y = 100 + R(-6, 6); k.push(s('path', { d: `M${x + Math.cos(a) * q} ${y + Math.sin(a) * q}A${q} ${q} 0 0 1 ${x + Math.cos(b) * q} ${y + Math.sin(b) * q}`, fill: 'none', stroke: [c, light(c, .3), dark(c, .1)][i % 3], 'stroke-width': 4.6, 'stroke-linecap': 'round' })); } all.push(s('circle', { cx: 100, cy: 101, r: 60, fill: dark(c, .2) })); put(g(k)); },
    fillet: (c) => put(s('g', { transform: rot(100, 92, -18) }, s('path', { d: 'M-52 6C-50-20-14-25 16-21C42-18 54-8 53 4C52 18 20 22-8 21C-34 20-53 20-52 6Z', fill: dark(c, .13) }), s('path', { d: 'M-48 2C-46-19-14-23 16-19C40-16 50-8 49 1C48 13 20 16-8 15C-32 14-49 13-48 2Z', fill: c }), ...[-26, -8, 10, 28].map(x => s('path', { d: `M${x}-15q9 13 0 27`, stroke: c === '#FFFFFF' ? '#E6DDCB' : light(c, .5), 'stroke-width': 2.4, fill: 'none', 'stroke-linecap': 'round' })))),
    trees: (c, l) => put(g(near(...spot(l), 4, 21).map(([x, y]) => s('g', { transform: rot(x, y, R(-60, 60)) }, s('path', { d: 'M-4 2h8l2 14h-12z', fill: light(c, .5) }), ...[[-9, 0, 8], [9, 0, 8], [0, -8, 9.5], [0, 1, 8]].map(([a, b, q], i) => s('circle', { cx: a, cy: b, r: q, fill: [c, dark(c, .1), light(c, .12), c][i] })), ...[[-4, -9], [5, -5], [-9, -1], [9, 2]].map(([a, b]) => s('circle', { cx: a, cy: b, r: 1.9, fill: light(c, .4) })))))),
    wedge: (c, l) => { const [x, y] = spot(l); put(s('g', { transform: rot(x, y, R(-40, 40)) }, s('path', { d: 'M-22-6A22 22 0 0 0 22-6Z', fill: c }), s('path', { d: 'M-18.5-4A18.5 18.5 0 0 0 18.5-4Z', fill: light(c, .72) }), ...[-50, 0, 50].map(a => s('path', { d: 'M0-3V13', stroke: c, 'stroke-width': 1.8, transform: `rotate(${a} 0 -4)` })))); },
    wedges: (c) => [0, 1, 2, 3, 4, 5].forEach(i => { const a = i * 60 + 10, q = a * Math.PI / 180; put(s('g', { transform: rot(100 + Math.cos(q) * 47, 100 + Math.sin(q) * 47, a + 90) }, s('path', { d: 'M-24 4Q0-25 24 4Q0 13-24 4Z', fill: '#C8463C' }), s('path', { d: 'M-22 4Q0-17 22 4Q0 13-22 4Z', fill: c }), s('ellipse', { cy: 3, rx: 2.2, ry: 3.6, fill: '#7A4A2A' }))); }),
    balls: (c, l) => put(g(near(...spot(l).slice(0, 2), 44, 5, 27).map(([x, y]) => g(s('circle', { cx: x, cy: y, r: 13.5, fill: c }), s('path', { d: `M${x - 7} ${y - 5}q5-6 12-3`, stroke: light(c, .4), 'stroke-width': 2.8, fill: 'none', 'stroke-linecap': 'round' }), s('circle', { cx: x + 3, cy: y + 4, r: 2, fill: dark(c, .3) }))))),
    shrimp: (c, l) => put(g(near(100, 100, 50, 6, 29).map(([x, y]) => s('g', { transform: rot(x, y, R(0, 360)) }, s('path', { d: 'M9 8A13 13 0 1 1 10-7', fill: 'none', stroke: c, 'stroke-width': 9.5, 'stroke-linecap': 'round' }), s('path', { d: 'M10-7l9-5-1 9z', fill: dark(c, .15) }), ...[-150, -100, 100, 150].map(a => s('path', { d: 'M8.6 0h8.6', stroke: light(c, .55), 'stroke-width': 1.8, transform: `rotate(${a})` })))))),
    pizza: (c) => { put(g(s('circle', { cx: 100, cy: 100, r: 74, fill: '#D9A860' }), s('circle', { cx: 100, cy: 100, r: 69, fill: '#EBCB94' }))); all.push(s('circle', { cx: 100, cy: 100, r: 62, fill: c })); },
    rolls: (c, l) => put(g([[72, 84], [102, 74], [130, 92], [86, 116], [118, 124]].map(([x, y]) => g(s('circle', { cx: x, cy: y, r: 15, fill: c }), s('circle', { cx: x, cy: y, r: 10.5, fill: '#FFFDF6' }), s('circle', { cx: x, cy: y, r: 6.5, fill: '#A9CF8E' }), s('circle', { cx: x, cy: y, r: 3, fill: '#DDEFC9' }))))),
  };
  function cube(x, y, q, c) { return s('g', { transform: rot(x, y, R(0, 90)) }, s('rect', { x: -q, y: -q, width: 2 * q, height: 2 * q, rx: q * .35, fill: dark(c, .13) }), s('rect', { x: -q, y: -q, width: 2 * q - 2, height: 2 * q - 2.4, rx: q * .32, fill: light(c, .14) })); }
  function blob(p) { let d = ''; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; d += i ? `Q${a[0].toFixed(1)} ${a[1].toFixed(1)} ${m[0].toFixed(1)} ${m[1].toFixed(1)}` : `M${((p[p.length - 1][0] + a[0]) / 2).toFixed(1)} ${((p[p.length - 1][1] + a[1]) / 2).toFixed(1)}Q${a[0].toFixed(1)} ${a[1].toFixed(1)} ${m[0].toFixed(1)} ${m[1].toFixed(1)}`; } return d + 'Z'; }
  function fried(x, y, k) { const p = []; for (let i = 0; i < 10; i++) { const t = i / 10 * 6.283, q = R(23, 30) * k; p.push([x + Math.cos(t) * q, y + Math.sin(t) * q]); } put(g(s('path', { d: blob(p), fill: '#FFFEFA' }), s('circle', { cx: x + 2, cy: y, r: 11.5 * k, fill: '#F7AE24' }), s('ellipse', { cx: x - 2 * k, cy: y - 4 * k, rx: 4 * k, ry: 2.6 * k, fill: '#FFE09A' }))); }

  if (vessel === 'glass') {
    const c = base, gid = uid('t');
    return s('svg', { viewBox: '0 0 200 200', class: 'plate', 'aria-hidden': 'true' }, s('defs', {}, s('linearGradient', { id: gid, x2: 0, y2: 1 }, s('stop', { offset: 0, 'stop-color': light(c, .35) }), s('stop', { offset: 1, 'stop-color': c }))),
      s('ellipse', { cx: 108, cy: 184, rx: 52, ry: 7, fill: c, opacity: .28 }), s('path', { d: 'M62 48L70 176Q71 184 80 184H120Q129 184 130 176L138 48Z', fill: `url(#${gid})` }), s('ellipse', { cx: 100, cy: 48, rx: 38, ry: 8, fill: light(c, .55) }),
      ...[[86, 44, '#7A2E5A'], [102, 47, '#3F4C8C'], [114, 42, '#7A2E5A'], [98, 38, '#3F4C8C']].map(([x, y, q]) => s('g', {}, s('circle', { cx: x, cy: y, r: 9, fill: q }), s('circle', { cx: x - 3, cy: y - 3, r: 2.8, fill: light(q, .55) }))),
      s('path', { d: 'M57 26L70 176Q71 186 80 186H120Q129 186 130 176L143 26', class: 'glassline' }), s('path', { d: 'M76 70l6 88', class: 'shine' }), s('path', { d: 'M122 62L136 8', stroke: '#F3B13C', 'stroke-width': 6, 'stroke-linecap': 'round' }));
  }
  for (const l of layers) M[l[0]](l[1], l);
  all.forEach(x => food.append(x));
  const back = vessel === 'board' ? [s('circle', { cx: 100, cy: 100, r: 95, fill: '#C89560' }), s('circle', { cx: 100, cy: 98, r: 93, fill: '#DDB07A' }), ...[52, 78, 104, 130, 150].map(y => s('path', { d: `M${100 - Math.sqrt(8600 - (y - 98) ** 2)} ${y}q45 ${y % 3 ? 5 : -5} ${2 * Math.sqrt(8600 - (y - 98) ** 2)} 0`, stroke: '#C89560', 'stroke-width': 1.2, fill: 'none', opacity: .6 }))]
    : vessel === 'pan' ? [s('rect', { x: 150, y: 150, width: 64, height: 18, rx: 9, fill: '#2B2F31', transform: 'rotate(45 150 159)' }), s('circle', { cx: 96, cy: 96, r: 90, fill: '#2B2F31' }), s('circle', { cx: 96, cy: 95, r: 84, fill: '#3C4245' })]
    : vessel === 'bowl' ? [s('circle', { cx: 100, cy: 100, r: 93, class: 'ware' }), s('circle', { cx: 100, cy: 100, r: 82, class: 'ware2' }), s('circle', { cx: 100, cy: 100, r: 75, fill: base })]
    : vessel === 'glaze' ? [s('circle', { cx: 100, cy: 100, r: 95, fill: dark(base, .16) }), s('circle', { cx: 100, cy: 99, r: 93, fill: light(base, .1) }), s('circle', { cx: 100, cy: 100, r: 72, fill: dark(base, .08) }), s('circle', { cx: 100, cy: 101, r: 69, fill: base }), s('path', { d: 'M22 70A84 84 0 0 1 62 25', fill: 'none', stroke: light(base, .55), 'stroke-width': 4, 'stroke-linecap': 'round', opacity: .7 })]
    : [s('circle', { cx: 100, cy: 100, r: 95, class: 'ware' }), s('circle', { cx: 100, cy: 100, r: 72, class: 'ware2' }), s('circle', { cx: 100, cy: 101, r: 69, class: 'ware' })];
  const inner = s('g', {}, ...back, food); if (vessel === 'pan') food.setAttribute('transform', 'translate(-4 -5)');
  return s('svg', { viewBox: '0 0 200 206', class: 'plate', 'aria-hidden': 'true' }, s('defs', {}, s('clipPath', { id }, s('circle', { cx: 100, cy: 100, r: flat ? 88 : vessel === 'board' ? 90 : 75 }))),
    s('ellipse', { cx: 104, cy: 110, rx: 94, ry: 93, class: 'shade soft' }), inner);
}
const ICON = {
  today: ['M7 3.500h10M8 3.500v3C6.300 7.200 5.500 8.500 5.500 10.200v7.300a3 3 0 0 0 3 3h7a3 3 0 0 0 3-3v-7.300c0-1.700-.8-3-2.500-3.700v-3', 'M5.500 12.500h13'], recipes: ['M4 12h16a8 8 0 0 1-5 7.400V20.500H9v-1.100A8 8 0 0 1 4 12z', 'M9 8.500c-1.500-1.500 1-2.500 0-4.500M14 8.500c-1.500-1.500 1-2.500 0-4.500'], weeks: ['M5 20V11M9.700 20V7M14.300 20v-6M19 20V4'],
  heart: ['M12 20C5 15.500 3.500 12 3.500 9.200A4.300 4.300 0 0 1 12 7.800a4.300 4.300 0 0 1 8.500 1.400C20.500 12 19 15.500 12 20z'], swap: ['M5 9.500h12.500M14.500 6l3.500 3.500-3.500 3.500', 'M19 15H6.500M9.500 11.800L6 15l3.500 3.500'], hide: ['M12 19.500a7.500 7.500 0 1 0 0-15 7.500 7.500 0 0 0 0 15z', 'M6.800 6.800l10.400 10.400'], list: ['M9.500 6.500H20M9.500 12H20M9.500 17.500H20M5 6.500h.1M5 12h.1M5 17.500h.1'],
  back: ['M15 5l-7 7 7 7'], next: ['M9 5l7 7-7 7'], plus: ['M12 5v14M5 12h14'], minus: ['M5 12h14'], camera: ['M4 8.500h3.500L9 6h6l1.500 2.500H20V19H4z', 'M12 16.500a3.300 3.300 0 1 0 0-6.600 3.300 3.300 0 0 0 0 6.600z'], guess: ['M12 19.500a7.500 7.500 0 1 0 0-15 7.500 7.500 0 0 0 0 15z', 'M9.500 10a2.500 2.500 0 1 1 3.600 2.300c-.8.400-1.100.900-1.100 1.700M12 16.300v.1'], bowl: ['M4 12h16a8 8 0 0 1-16 0z', 'M12 8.500V4M8.500 8.500L7 5.500M15.500 8.500L17 5.500'], close: ['M6 6l12 12M18 6L6 18'], leaf: ['M5 19C5 9 11 5 20 4.500 20 14 15 19 5 19z', 'M5 19L14 10.500'], share: ['M12 15V4M8 7.500L12 3.500l4 4', 'M6 11.500v8.500h12v-8.500'], check: ['M5 12.500l4.500 4.500L19 7.500'], mic: ['M12 14.500a3 3 0 0 0 3-3V6.500a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3z', 'M6 11.500a6 6 0 0 0 12 0M12 17.500V20.500'], packet: ['M6 4h12v16H6z', 'M9 8.500v7M11.500 8.500v7M15 8.500v7'], sliders: ['M4 8h9M17 8h3M4 16h3M11 16h9', 'M15 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM9 18a2 2 0 1 0 0-4 2 2 0 0 0 0 4z'], box: ['M4 8l8-4 8 4v8l-8 4-8-4z', 'M4 8l8 4 8-4M12 12v8'], in: ['M12 3.500V14M8 10.500l4 4 4-4', 'M5 13.500v6.500h14v-6.500'], info: ['M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16z', 'M12 11v5M12 8v.1'],
};
const icon = n => s('svg', { viewBox: '0 0 24 24', class: 'i', 'aria-hidden': 'true' }, ICON[n].map(d => s('path', { d })));
root.Art = { s, flow, still, jar, glass, layers, label, plate, icon };
})(globalThis);
