#!/usr/bin/env python3
"""Every number in the recipes and foods is computed again here, straight from source.json, and compared."""
import json, os, re, sys, unittest
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, os.path.join(ROOT, 'build'))
import build
from recipes import R
J = lambda n: json.load(open(os.path.join(ROOT, n), encoding='utf8'))
SRC, FOODS, REC, MORE = J('build/source.json'), J('foods.json'), J('recipes.json'), J('more.json')
ROWS = {n: (code, por) for _, _, n, _, code, por in build.lines()}
BAND = {'b': (320, 380, 20), 'l': (400, 460, 28), 'd': (420, 470, 26), 's': (120, 170, 3)}

class Data(unittest.TestCase):
    def test_recipes_are_computed(self):
        self.assertEqual(len(REC), len(R))
        for r, out in zip(R, REC):
            k = p = 0
            for ing in r['ing']:
                s = SRC[ROWS[ing[0]][0]]; k += s['kcal'] * ing[1] / 100; p += s['protein'] * ing[1] / 100
            self.assertEqual((round(k), round(p)), (out['k'], out['p']), r['name'])
            lo, hi, prot = BAND[r['meal']]; self.assertTrue(lo <= out['k'] <= hi and out['p'] >= prot, (r['name'], out['k'], out['p']))
    def test_no_number_typed_by_hand(self):
        for r in R:
            self.assertFalse(set(r) & {'k', 'p', 'kcal', 'protein'}); self.assertFalse(re.search(r'kcal|calorie|g of protein', ' '.join(r['steps']), re.I))
    def test_counted_things_match_their_grams(self):
        for r in R:
            for i in r['ing']:
                if len(i) > 2: self.assertLess(abs(i[1] / i[4] * 4 - round(i[1] / i[4] * 4)), 0.35, (r['name'], i))
    def test_foods_match_their_source(self):
        for f in FOODS:
            code = ROWS[f['n']][0]
            if code.startswith('mix:'): continue
            self.assertEqual((f['k'], f['p']), (round(SRC[code]['kcal'], 1), round(SRC[code]['protein'], 1)), f['n'])
            self.assertTrue(0 <= f['k'] <= 902 and 0 <= f['p'] <= 90 and all(0 < g <= 800 for _, g in f['u']), f['n'])
    def test_no_name_means_two_foods(self):
        seen = {}
        for f in FOODS:
            for w in {f['n'].lower(), *map(str.lower, f['a'])}: self.assertNotIn(w, seen, (w, f['n'], seen.get(w))); seen[w] = f['n']
    def test_long_list(self):
        self.assertGreater(len(MORE), 4000)
        for c, n, k, p, u in MORE: self.assertTrue(n and 0 <= k <= 902 and 0 <= p <= 100 and u and all(g > 0 for _, g in u), n)
    def test_writing(self):
        text = json.dumps([REC, FOODS], ensure_ascii=False); self.assertNotRegex(text, '[\u2013\u2014]')
if __name__ == '__main__': unittest.main()
