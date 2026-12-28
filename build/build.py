#!/usr/bin/env python3
"""Builds foods.json, more.json and recipes.json.

foods.txt    our food names, the words people use for them, and household portions
recipes.py   the recipes, in grams
source.json  the rows we use from the three open databases (name, kcal and protein per 100 g), and pack labels (code l...)
more_src     the whole FNDDS table (only needed to rebuild more.json; pass the extract with --extract)

Every calorie and protein number in the app comes from source.json through this script."""
import json, os, re, sys, unicodedata
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
from recipes import R
SRC = {'f': 'fndds', 's': 'sr', 'b': 'bls'}

def slug(s):
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')

def lines():
    cat = ''
    for line in open(os.path.join(HERE, 'foods.txt'), encoding='utf8'):
        line = line.strip()
        if not line or line[0] == '#': continue
        if line[0] == '@': cat = line[1:].strip(); continue
        raw = line[0] == '!'
        n, al, code, por = [x.strip() for x in line.lstrip('! ').split(';')]
        yield raw, cat, n, [a.strip() for a in al.split(',') if a.strip()], code, [(a.strip(), float(b)) for a, b in (p.split('=') for p in por.split(','))]

def load_source(extract):
    p = os.path.join(HERE, 'source.json')
    if not extract: return json.load(open(p, encoding='utf8'))
    d = json.load(open(extract, encoding='utf8')); out = {c: v for c, v in json.load(open(p, encoding='utf8')).items() if c[0] == 'l'} # labels are typed in source.json, the databases do not have them
    for _, _, n, _, code, _ in lines():
        if code.startswith('mix:') or code[0] == 'l': continue
        v = d[SRC[code[0]]][code[1:]]
        out[code] = {'name': v.get('n') or v['en'], 'kcal': v['k'], 'protein': v['p']}
    json.dump(dict(sorted(out.items())), open(p, 'w', encoding='utf8'), ensure_ascii=False, indent=0)
    more(d['fndds'], {c[1:] for c in out if c[0] == 'f'}); return out

def more(f, used):
    skip = re.compile(r'\bns as to\b|baby|toddler|infant|as ingredient|for use (on|with)|human milk|\bformula\b|puerto rican|from school lunch', re.I)
    out = []
    for c, v in sorted(f.items()):
        if c in used or skip.search(v['n']): continue
        por = []
        for a, g in v['por']:
            if g < 1 or re.search(r'not specified|surface inch|cubic inch|\boz\b|guideline|yields', a, re.I): continue
            a = re.sub(r'^1 ', '', a.replace(', NFS', '').replace(', any size', '')).replace('"', ' in')
            if all(abs(g - x[1]) > 1 for x in por): por.append([a, round(g)])
        por = sorted(por, key=lambda x: abs(x[1] - 150))[:3] or [['100 g', 100]]
        n = re.sub(r',? (NFS|NS)\b', '', v['n']); out.append([c, n[0].upper() + n[1:], round(v['k']), round(v['p'], 1), por])
    json.dump(out, open(os.path.join(ROOT, 'more.json'), 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
    print('more.json', len(out))

def main():
    extract = sys.argv[sys.argv.index('--extract') + 1] if '--extract' in sys.argv else None
    src = load_source(extract); per = {}; foods = []; ids = set()
    rows = list(lines())
    for raw, cat, n, al, code, por in rows:
        if not code.startswith('mix:'): per[n] = (src[code]['kcal'], src[code]['protein'])
    for raw, cat, n, al, code, por in rows:
        if code.startswith('mix:'):
            parts = [(a, float(b)) for a, b in (x.split('*') for x in code[4:].split('+'))]; tot = sum(g for _, g in parts)
            per[n] = tuple(sum(per[a][i] * g for a, g in parts) / tot for i in (0, 1))
        if raw: continue
        i = slug(n); assert i not in ids, i; ids.add(i)
        foods.append({'id': i, 'n': n, 'a': al, 'k': round(per[n][0], 1), 'p': round(per[n][1], 1), 'u': [[a, g if g % 1 else int(g)] for a, g in por], 'c': cat})
    rec = []
    for r in R:
        k = sum(per[i[0]][0] * i[1] / 100 for i in r['ing']); p = sum(per[i[0]][1] * i[1] / 100 for i in r['ing'])
        rec.append({'id': r['id'], 'meal': r['meal'], 'n': r['name'], 'min': r['min'], 'k': round(k), 'p': round(p), 'g': round(sum(i[1] for i in r['ing'])),
                    'ing': [[re.sub(r', (raw|dry|rolled)$', '', i[0]) if i[0] != 'Beef, lean ground, raw' else 'Lean ground beef', *i[1:]] for i in r['ing']], 'steps': r['steps'], 'art': r['art']})
    json.dump(foods, open(os.path.join(ROOT, 'foods.json'), 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
    json.dump(rec, open(os.path.join(ROOT, 'recipes.json'), 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
    print('foods.json', len(foods), 'recipes.json', len(rec))
    if '-v' in sys.argv:
        for r in rec: print(r['meal'], r['k'], r['p'], r['n'])
if __name__ == '__main__': main()
