#!/usr/bin/env python3
"""Builds shop.json: packaged products sold at REWE, from Open Food Facts (Open Database License 1.0).

1. Download https://static.openfoodfacts.org/data/en.openfoodfacts.org.products.csv.gz (about 1.6 GB) somewhere outside this folder.
2. gunzip -c products.csv.gz | python3 build/shop.py        (a few minutes; it reads the stream once)
   With --report it also says what was left out and why.

The data comes from volunteers. A product is taken only if its numbers hold together: calories have to fit fat, carbohydrates,
and protein. Nothing is corrected by hand: a product either passes or stays out."""
import collections, html, json, os, re, sys, unicodedata
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HOUSE = ['ja!', 'REWE', 'REWE Bio', 'REWE Beste Wahl', 'REWE Feine Welt', 'REWE to go', 'REWE Bio + vegan', 'REWE Regional', 'REWE frei von', 'Wilhelm Brandenburg']  # REWE's own
CHAINS = {'hofer': 'aldi', 'marktkauf': 'edeka', **{c: c for c in 'aldi lidl edeka kaufland penny netto dm rossmann norma alnatura tegut globus denns carrefour leclerc spar billa migros coop auchan intermarche real ikea tesco'.split()}}
NOT_THEIRS = {'schwartau', 'bonduelle', 'freche-freunde', 'zwergenwiese', 'boklunder', 'ironmaxx', 'lien-ying'}  # sold everywhere, only tagged that way
COMPANY = {'ferrero', 'mondelez', 'nestle', 'unilever', 'savencia', 'danone', 'storck', 'mars', 'kraft-foods', 'mondelez-europe-se', 'danone-belux-nv', 'pepsico'}  # the product's own brand says more
LEGAL = re.compile(r'[ ,]*\b(gmbh|ag|kg|co\.? kg|sa/nv|s\.?p\.?a|s\.?r\.?l|srl|sarl|ltd|limited|b\.?v|inc|plc|se|services|deutschland|incorporated|sp[oó][lł]ka|wrigley confectionery|group|food as|international)\b.*$', re.I)  # "Ehrmann GmbH" is Ehrmann
JUNK = re.compile(r'\b(do not|barcode|test|unknown|unbekannt|n/?a|todo|example|xxx|hund|katze|dog|cat|bullshit|shit|fuck\w*|scheiss\w*|scheiß\w*|editing|deleted|taschent\w*|reinigungssch\w*|shampoo|zahnpasta)\b', re.I)
NOTHING = re.compile(r'wasser|water|\beau\b|a[cq]+ua|agua|quelle|brunn|sprudel|zero|null|\b0\b|light|\bdiet|max\b|ohne zucker|zuckerfrei|sugar ?free|(no|zero) sugar|\w*tee\b|\btea\b|infusion|tisane|krauter|kamille|minze|rooibos|kaffee|coffee|\bcaf+e|espresso|salz|\bsalt\b|\bsel\b|bruhe|bou?ill?on|essig|vinegar|sussstoff|stevi|zerup|evian|volvic|pellegrino')  # what really has none: water, tea, coffee, salt, sweetener, sugar-free drinks
SCANS = {'house': 0, 'german': 4, 'other': 10}  # how often a product was scanned before it is taken; german: a barcode given out in Germany (400 to 440)

def num(s, lo, hi):
    try: v = float(s)
    except ValueError: return None
    return v if lo <= v <= hi else None

def clean(s):
    s = html.unescape(html.unescape(s)); s = unicodedata.normalize('NFC', s); s = re.sub(r'\b\d{5,7}\b', ' ', re.sub(r'(?<=\w)\s+\d{8,14}\b.*$', '', s))  # some names carry the barcode, with a description after it
    s = re.sub(r'<[^>]*>', ' ', s); s = re.sub(r"[^\w\s!&%+'’.,/()-]", ' ', s).replace('_', ' ').replace('’', "'")
    s = re.sub(r'[\u2010-\u2015]', '-', s)
    s = re.sub(r'\(?\b\d+([.,]\d+)?\s?([x×]\s?\d+([.,]\d+)?\s?)?(g|gr|kg|ml|cl|l|liter|stk|stück|st)\b\.?\s?e?\b\)?', ' ', s, flags=re.I)  # the size is in its own column
    s = re.sub(r'\(\s*\)', ' ', s); return re.sub(r'\s+', ' ', s).strip(' -,./&+(')

def title(s): return s if any(c.islower() for c in s) else ' '.join(w if len(w) < 4 else w.capitalize() for w in s.split(' '))
flat = lambda s: re.sub(r'[^a-z0-9]+', ' ', unicodedata.normalize('NFKD', s.lower().replace('ß', 'ss')).encode('ascii', 'ignore').decode()).strip()
slug = lambda s: flat(s).replace(' ', '-')

def rows(stream):
    head = stream.readline().rstrip('\n').split('\t'); I = {n: i for i, n in enumerate(head)}; need = ['code', 'product_name', 'brands', 'stores', 'countries_en', 'quantity', 'product_quantity', 'serving_size', 'serving_quantity', 'energy-kcal_100g', 'proteins_100g', 'fat_100g', 'carbohydrates_100g', 'fiber_100g', 'alcohol_100g', 'polyols_100g', 'unique_scans_n']
    ix = [I.get(n) for n in need]
    for line in stream:
        if 'ermany' not in line: continue
        c = line.rstrip('\n').split('\t')
        if len(c) != len(head): continue
        r = {n: (c[i] if i is not None else '') for n, i in zip(need, ix)}
        if 'Germany' in r['countries_en'].split(','): yield r

def main():
    why = collections.Counter(); every = list(rows(sys.stdin)); print('sold in Germany', len(every))
    bs = lambda r: [b for b in dict.fromkeys(LEGAL.sub('', b.strip()).strip() for b in r['brands'].split(',')) if slug(b)]; house = {slug(b): b for b in HOUSE}
    chain, tagged, spelled = collections.defaultdict(collections.Counter), collections.Counter(), collections.defaultdict(collections.Counter)
    for r in every:  # which brands are found in one other chain only? those are that chain's own
        w = set(flat(r['stores']).split()); shops = {CHAINS[x] for x in w if x in CHAINS} | ({'rewe'} if 'rewe' in w else set())
        for b in bs(r):
            spelled[slug(b)][title(clean(b))] += 1
            if shops: tagged[slug(b)] += 1; chain[slug(b)].update(shops)
    def theirs(b):
        if b in NOT_THEIRS or b in house or b.startswith('rewe'): return False
        if b in CHAINS or re.match(r'(aldi|lidl|edeka|kaufland|k|netto|penny|dm|spar|billa|migros|coop|globus|tegut|alnatura|real|norma)-', b): return True
        top = chain[b].most_common(1); return tagged[b] >= 3 and top[0][0] != 'rewe' and top[0][1] >= 0.75 * tagged[b] and chain[b]['rewe'] < 0.1 * tagged[b]
    others = {b for b in spelled if theirs(b)}; out, seen = [], set()
    def own_brand(S, name):
        n = ' ' + flat(name) + ' '; s = ' '.join(S).replace('-', ' ')
        if not any(x in house or x.startswith('rewe') for x in S): return None
        fit = [h for h in HOUSE if ' ' + flat(h) + ' ' in n or slug(h) in S or (len(flat(h)) > 6 and flat(h).replace(' ', '') in s.replace(' ', ''))]
        return 'ja!' if 'ja!' in fit else max(fit, key=len) if fit else 'REWE'
    for r in every:
        B = bs(r); S = [slug(b) for b in B]; raw = title(clean(r['product_name'])); mine = own_brand(S, raw); scans = int(num(r['unique_scans_n'] or '0', 0, 1e9) or 0)
        if not B: why['no brand'] += 1; continue
        if not mine and any(s in others for s in S): why["another shop's own brand"] += 1; continue
        if scans < SCANS['house' if mine else 'german' if re.match(r'4[0-3]\d{11}$|440\d{10}$', r['code']) else 'other']: why['hardly ever scanned'] += 1; continue
        k, p = num(r['energy-kcal_100g'], 0, 902), num(r['proteins_100g'], 0, 90)
        if k is None or p is None: why['no calories or no protein'] += 1; continue
        f, c = num(r['fat_100g'], 0, 100), num(r['carbohydrates_100g'], 0, 100)
        if f is None or c is None: why['cannot be checked: no fat or carbohydrates'] += 1; continue
        e = 9 * f + 4 * c + 4 * p + 2 * (num(r['fiber_100g'], 0, 90) or 0) + 7 * (num(r['alcohol_100g'], 0, 90) or 0) * 0.79 - 1.6 * (num(r['polyols_100g'], 0, 100) or 0)
        if f + c + p > 104 or abs(e - k) > max(18, 0.14 * max(e, k)): why['calories do not fit the rest'] += 1; continue
        if k < 5 and not NOTHING.search(flat(raw)): why['next to no calories, and the name does not say why'] += 1; continue
        if mine:  # "Rewe Beste Wahl Gnocchi", "Ja! Bauernbrot": the brand stands in front once
            b = mine; name = re.sub(r'\b(rewe( beste wahl| bio \+ vegan| bio| feine welt| to go| regional| frei von)?|ja!|wilhelm brandenburg)(?!\w)', ' ', raw, flags=re.I); name = re.sub(r'\s+', ' ', name).strip(' -,./&+!')
            if b.startswith('REWE Bio'): name = re.sub(r'^bio[ -]', '', name, flags=re.I)
        else:
            name = raw; known = [x for x in B if flat(x) in flat(name)] or [x for x in B if slug(x) not in COMPANY] or B; b = spelled[slug(known[0])].most_common(1)[0][0]
        name = re.sub(r'\b([\w-]{4,})(,? \1\b)+', r'\1', name, flags=re.I); name = name[:1].upper() + name[1:]
        if len(flat(name)) < 3 or not re.search(r'[^\W\d_]{3}', name) or re.search(r'\d{8}', name) or JUNK.search(name): why['no usable name'] += 1; continue
        n = name if flat(b) in flat(name) else b + ' ' + name
        if len(n) > 64: n = n[:64].rsplit(' ', 1)[0].rstrip(' -,./&+(')
        key = (flat(n), round(k / 12))
        if not re.fullmatch(r'\d{8,14}', r['code']): why['no usable barcode'] += 1; continue
        q = num(r['product_quantity'], 5, 1500) or 0; s = num(r['serving_quantity'], 5, 500) or 0
        if s and (s == 100 or (q and abs(s - q) < 1)): s = 0
        out.append((scans, key, [r['code'], n, b, round(k), round(p, 1), round(s), round(q)]))
    out.sort(key=lambda x: (-x[0], x[2][0])); items, named = [], collections.defaultdict(list)
    for scans, key, x in out:
        if key in seen or (key[0], key[1] + 1) in seen or (key[0], key[1] - 1) in seen: why['same product again'] += 1; continue
        if any(abs(k - x[3]) <= max(15, 0.12 * k) for k in named[flat(x[1])]): why['same name, about the same calories'] += 1; continue
        seen.add(key); items.append(x); named[flat(x[1])].append(x[3])  # clearly different ones both stay (a cocoa powder and the drink made of it)
    names = sorted({x[2] for x in items}, key=str.lower); at_ = {b: i for i, b in enumerate(names)}
    for x in items: x[2] = at_[x[2]]
    json.dump({'license': 'Contains information from Open Food Facts (https://world.openfoodfacts.org), which is made available here under the Open Database License 1.0 (https://opendatacommons.org/licenses/odbl/1-0/)', 'house': HOUSE, 'brands': names, 'items': items}, open(os.path.join(ROOT, 'shop.json'), 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
    print('shop.json', len(items), 'products,', len(names), 'brands')
    if '--report' in sys.argv:
        for w, n in why.most_common(): print(f'  {n:>7}  {w}')
if __name__ == '__main__': main()
