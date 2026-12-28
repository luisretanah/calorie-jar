# Carafe

What is left of the day, in one number. A small calorie and protein tracker for the phone: say or type what you ate, and the day pours from a carafe into four glasses.

- **No server, no account, no tracking.** Everything a person writes stays in the storage of that phone. The page is not allowed to contact any other address (content security policy: `default-src 'none'`, `connect-src 'self'`), and a test holds that rule.
- **Works offline** once opened, and installs to the home screen.
- **No library, no framework, no AI.** Plain JavaScript: `core.js` does the arithmetic and reads sentences, `art.js` draws, `app.js` shows the screens.
- It does arithmetic and gives no medical advice.

## Where the numbers come from

| Source | License | Used for |
| --- | --- | --- |
| Max Rubner-Institut (2025): Bundeslebensmittelschlüssel (BLS), Version 4.0, Deutsche Nährstoffdatenbank, Karlsruhe. DOI [10.25826/Data20251217-134202-0](https://doi.org/10.25826/Data20251217-134202-0) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | German foods and dishes |
| U.S. Department of Agriculture, Agricultural Research Service: FoodData Central, FNDDS 2021-2023 | Public domain, CC0 1.0 | Prepared foods, the long list |
| U.S. Department of Agriculture, Agricultural Research Service: FoodData Central, SR Legacy | Public domain, CC0 1.0 | Raw ingredients |

Changes made to the data: a selection of foods, short English names and everyday words added, energy and protein per 100 g only, values rounded, some foods mixed into dishes, household portions added by hand.

Every number shown for a recipe is computed from its ingredients by `build/build.py`. None is typed in, and `tests/test_data.py` computes them all again.

## Change something

1. Foods live in `build/foods.txt` (name, other words, source code, portions), recipes in `build/recipes.py` (grams for one portion).
2. `python3 build/build.py` writes `foods.json`, `more.json`, and `recipes.json`.
3. Test: `node --test tests/`, `python3 tests/test_data.py`, then `python3 -m http.server 8794 --bind 127.0.0.1` and `python3 tools/walk.py` (needs Playwright).
4. Last step before a release: `node tools/stamp.js`. It gives the offline copy a new version, so phones fetch the new files. A test fails when it was forgotten.
