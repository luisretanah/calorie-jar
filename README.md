# Calorie Jar

What is left of the day, in one number. A small calorie and protein tracker for the phone: say or type what you ate, and the day pours from a jar into four glasses.

- **No server, no account, no tracking.** Everything a person writes stays in the storage of that phone. The page is not allowed to contact any other address (content security policy: `default-src 'none'`, `connect-src 'self'`), and a test holds that rule.
- **Works offline** once opened, and installs to the home screen.
- **No library, no framework, no AI.** Plain JavaScript: `core.js` does the arithmetic and reads sentences, `art.js` draws, `app.js` shows the screens.
- It does arithmetic and gives no medical advice.

## How it learns

- It counts, on the phone, which foods and dishes are written down, and recent weeks count more than old ones. From that come the usual breakfast in one tap, the order of the recipes, the idea for the next meal, and a whole day worked out inside the number.
- "I love this" and "Not for me" on a recipe count more than any habit, and both can be taken back.
- Nothing is sent by itself. "Send my last 7 days" opens the share sheet with one readable text file, and the person can read it on the screen first and chooses who gets it. The targets and photos are not in it.
- `node tools/learn.js <that file>` turns such a file into a list for the next release: unknown words, guessed meals, foods from packets, loved and unwanted recipes. It stores nothing. Files like that never belong in this repository.

## Where the numbers come from

| Source | License | Used for |
| --- | --- | --- |
| Max Rubner-Institut (2025): Bundeslebensmittelschlüssel (BLS), Version 4.0, Deutsche Nährstoffdatenbank, Karlsruhe. DOI [10.25826/Data20251217-134202-0](https://doi.org/10.25826/Data20251217-134202-0) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | German foods and dishes |
| U.S. Department of Agriculture, Agricultural Research Service: FoodData Central, FNDDS 2021-2023 | Public domain, CC0 1.0 | Prepared foods, the long list |
| U.S. Department of Agriculture, Agricultural Research Service: FoodData Central, SR Legacy | Public domain, CC0 1.0 | Raw ingredients |
| The pack label as REWE and Open Food Facts list it (61 kcal and 1.1 g of protein in 100 ml, December 2026) | Facts from a label | Oatly Barista |
| [Open Food Facts](https://world.openfoodfacts.org) and its volunteers, daily export | [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/) | `shop.json`, packaged products sold at REWE |

Changes made to the data: a selection of foods, short English names and everyday words added, energy and protein per 100 g only, values rounded, some foods mixed into dishes, household portions added by hand.

Every number shown for a recipe is computed from its ingredients by `build/build.py`. None is typed in, and `tests/test_data.py` computes them all again.

## Products from the store

`shop.json` holds packaged products that Open Food Facts lists for Germany and that are the store's own brands, or brands that are not another chain's own and that people in Germany scan now and then. `build/shop.py` makes it from the public export (this one: December 29, 2026) and says in its first lines how. It is a database derived from Open Food Facts, so `shop.json` itself is under the Open Database License 1.0: anyone may use it, with credit and under the same license. Nothing is read from a store's website.

Volunteers enter the data, so a product is taken only if its calories fit its fat, carbohydrates, and protein, and only if it has a brand, a name, and a barcode. Next to no calories count only for what really has none (water, tea, sweetener). Wrong but consistent numbers can still slip through. The pack is always right.

A plain word stays plain: "skyr" is the general one from our own list. With a brand in front ("ja skyr", "Barilla spaghetti") the product is used, and under every food the store's products are offered as a choice. One ordinary word that happens to stand in a product's name ("friends", "love") is never a product.

Packs of pasta and rice show the calories of the dry food. Such a product says "dry" and starts with a cooked plate.

## Change something

1. Foods live in `build/foods.txt` (name, other words, source code, portions), recipes in `build/recipes.py` (grams for one portion).
2. `python3 build/build.py` writes `foods.json`, `more.json`, and `recipes.json`.
3. Test: `node --test tests/`, `python3 tests/test_data.py`, then `python3 -m http.server 8794 --bind 127.0.0.1` and `python3 tools/walk.py` (needs Playwright).
4. Last step before a release: `node tools/stamp.js`. It gives the offline copy a new version, so phones fetch the new files. A test fails when it was forgotten.
