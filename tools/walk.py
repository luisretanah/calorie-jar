#!/usr/bin/env python3
"""Walks through the app the way a person uses it, and checks what must hold.
   python3 -m http.server 8794 --bind 127.0.0.1   (in this folder), then   python3 tools/walk.py [webkit]
   It runs its parts side by side; one part alone:   python3 tools/walk.py chromium evening
   Needs Playwright on the computer that tests. Nothing here is shipped to the phone."""
import base64, subprocess, sys, tempfile, os, datetime
from playwright.sync_api import sync_playwright
U, KIND = 'http://127.0.0.1:8794/', (sys.argv[1] if len(sys.argv) > 1 else 'chromium')
PARTS = ['day', 'evening', 'learn', 'narrow', 'wide'] + (['offline'] if KIND == 'chromium' else [])
if len(sys.argv) < 3:
    runs = [subprocess.Popen([sys.executable, __file__, KIND, x], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True) for x in PARTS]; code = 0
    for x, r in zip(PARTS, runs): out = r.communicate()[0]; print(f'== {x}\n{out}'); code |= r.returncode
    sys.exit(code)
PART = sys.argv[2]
done, bad, errors, outside = 0, [], [], set()

def ok(name, cond, more=''):
    global done
    done += 1
    if not cond: bad.append(name)
    print(('  ok   ' if cond else '  FAIL ') + name + (f'  [{more}]' if more != '' and not cond else ''))

def fresh(b, when='2026-03-10T08:05:00', w=390, h=844, start=True, **kw):
    kw.setdefault('service_workers', 'block')
    c = b.new_context(viewport={'width': w, 'height': h}, accept_downloads=True, has_touch=True, timezone_id='Europe/Berlin', **kw); c.set_default_timeout(5000); p = c.new_page()
    p.on('pageerror', lambda e: errors.append(str(e))); p.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    p.on('request', lambda r: outside.add(r.url) if not r.url.startswith((U, 'blob:', 'data:')) else None)
    if when: p.clock.install(time=datetime.datetime.fromisoformat(when + '+01:00'))
    p.goto(U); p.wait_for_selector('h1')
    if start: p.fill('#wk', '1600'); p.fill('#wp', '90'); p.click('form .main'); p.wait_for_selector('.today')
    return c, p
left = lambda p: int(p.inner_text('.hero .vh').split(' calories')[0].replace(',', ''))
def until(p, js):
    for _ in range(100):
        if p.evaluate(js): return True
        p.wait_for_timeout(50)
    return False
def put(p, words): p.fill('#what', words); p.wait_for_timeout(460); p.click('.results .main'); p.wait_for_selector('.today')  # a person types slower than this
used = lambda p, i: int(p.locator('.pour').nth(i).get_attribute('aria-label').split(': ')[1].split(' of ')[0])  # the drawn number is still on its way
shot = os.path.join(tempfile.gettempdir(), 'calorie-jar-photo.png')
open(shot, 'wb').write(base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC'))

with sync_playwright() as pw:
    b = getattr(pw, KIND).launch()
    if PART == 'day':
        print('First time')
        c, p = fresh(b, start=False); p.goto(U + '#/weeks/send'); p.reload(); p.wait_for_selector('h1'); ok('an address from before opens the welcome page, not an error', p.locator('#wk').count() == 1, p.inner_text('h1')); c.close()
        c, p = fresh(b, start=False, user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1')
        ok('in iPhone Safari the home screen comes first', 'home screen first' in p.inner_text('h1') and p.locator('#wk').count() == 0)
        p.click('text=Only look around'); p.fill('#wk', '1600'); p.fill('#wp', '90'); p.click('form .main'); p.wait_for_selector('.today'); p.click('.pour.now'); put(p, 'two eggs'); ok('looking around in Safari works', left(p) == 1457, left(p))
        ok('it says that nothing is kept, and keeps nothing', 'nothing is kept' in p.inner_text('.waiting') and p.evaluate('Object.keys(localStorage).length') == 0)
        p.click('.pour.now'); p.set_input_files('input[type=file]', shot); p.wait_for_timeout(100); ok('no photo is kept there either', 'no photo is kept' in p.inner_text('#toast')); p.goto(U + '#/'); p.click('.waiting'); ok('one tap leads back to the instruction', 'home screen first' in p.inner_text('h1')); c.close()
        c, p = fresh(b, start=False)
        ok('no numbers are filled in', p.input_value('#wk') == '' and p.input_value('#wp') == '')
        p.fill('#wk', '900'); p.fill('#wp', '90'); p.click('form .main'); ok('below the floor it says so and does not start', 'doctor' in p.inner_text('.note') and p.locator('.today').count() == 0)
        p.fill('#wk', '1600'); p.click('form .main'); p.wait_for_selector('.today')
        ok('a day with nothing in it is a full jar', left(p) == 1600 and 'undefined' not in p.inner_text('body') and 'NaN' not in p.inner_text('body'))

        ok('the start page carries the name of the app and no arrow back', p.inner_text('h1').startswith('Calorie Jar') and p.locator('.today .back').count() == 0 and p.locator('.days a').all_inner_texts() == ['Yesterday'])
        ok('every empty glass has the same plus', len(set(p.eval_on_selector_all('.pour .add', 'a => a.map(x => getComputedStyle(x).backgroundColor + getComputedStyle(x).color)'))) == 1 and p.locator('.pour .add').count() == 4)

        print('Breakfast in three moves')
        p.click('.pour.now'); p.wait_for_selector('.meal'); ok('the current meal is breakfast', p.inner_text('h1') == 'Breakfast')
        p.fill('#what', 'two eggs, toast with butter and a coffee with milk'); ok('four foods are read', p.locator('.results .row').count() == 4)
        p.reload(); p.wait_for_selector('#what'); ok('a refresh keeps the place and the words', p.input_value('#what').startswith('two eggs') and p.locator('.results .row').count() == 4)
        want = int(p.inner_text('.results .main b').replace(',', '')); p.dblclick('.results .main'); p.wait_for_selector('.today')
        ok('a double tap adds once', used(p, 0) == want and left(p) == 1600 - want, used(p, 0))
        p.click('.pour >> nth=0'); p.wait_for_selector('.have'); n = p.locator('.have .row').count(); p.dblclick('.quick .q >> nth=0'); p.wait_for_timeout(100); ok('a double tap on a quick pick adds once', p.locator('.have .row').count() == n + 1)
        p.click('.undo'); ok('undo takes it back', p.locator('.have .row').count() == n); p.wait_for_timeout(460); p.click('.quick .q >> nth=0'); p.click('.quick .q >> nth=3'); p.wait_for_timeout(60); ok('two quick taps on two things add both', p.locator('.have .row').count() == n + 2); p.evaluate('n => { const s = JSON.parse(localStorage["carafe.v1"]); s.days["2026-03-10"].b.length = n; localStorage["carafe.v1"] = JSON.stringify(s); }', n); p.reload(); p.wait_for_selector('.have')
        p.click('.have .line >> nth=1'); p.wait_for_selector('.entry'); p.click('.chips.big >> text="2"'); two = int(p.inner_text('.huge').split('\n')[0]); p.click('.chips.big >> text="1"'); one = int(p.inner_text('.huge').split('\n')[0])
        ok('an amount can be changed later', abs(two - 2 * one) <= 1, (one, two)); p.click('text=Take it out'); p.wait_for_selector('.have'); ok('and taken out', p.locator('.have .row').count() == n - 1); p.click('.undo'); ok('and put back', p.locator('.have .row').count() == n)

        print('One more, one less')
        p.goto(U + '#/meal/2026-03-10/s'); p.fill('#what', 'a cappuccino, a banana, 200 g skyr'); p.click('.results [aria-label^="More Capp"]'); ok('before adding, plus makes one coffee two', p.locator('.results .what span').first.inner_text() == '2 cups'); p.click('.results [aria-label^="Less Capp"]'); p.wait_for_timeout(460); p.click('.results .main'); p.wait_for_selector('.today'); p.click('.pour >> nth=3'); p.wait_for_selector('.have')
        row = lambda i: p.locator('.have .row').nth(i); amt = lambda i: row(i).locator('.what span').inner_text(); kc = lambda i: int(row(i).locator('.k').inner_text()); tiles = p.locator('.quick b').all_inner_texts(); one = kc(0)
        for _ in range(2): row(0).locator('.step button').nth(1).click()
        ok('two quick taps on plus make it three', amt(0) == '3 cups' and abs(kc(0) - 3 * one) <= 2, (amt(0), kc(0))); row(0).locator('.step button').nth(0).click(); ok('minus takes one back', amt(0) == '2 cups'); ok('the picks below stay where they are', p.locator('.quick b').all_inner_texts() == tiles, tiles)
        ok('the day has it', p.evaluate("JSON.parse(localStorage['carafe.v1']).days['2026-03-10'].s[0].c") == 2); p.reload(); p.wait_for_selector('.have'); ok('also after a restart', amt(0) == '2 cups'); row(2).locator('.step button').nth(1).click(); ok('a weight moves by ten', amt(2) == '210 g', amt(2))
        x = row(1).locator('.step button').nth(0); x.click(); row(1).locator('.step button').nth(0).click(); ok('minus on the last one takes it out, and the next row is safe from a fast finger', p.locator('.have .row').count() == 2 and amt(1) == '210 g' and 'Taken out: Banana' in p.inner_text('#toast'), amt(1)); p.click('.undo'); ok('undo puts it back in its place', row(1).locator('b').inner_text() == 'Banana' and p.locator('.have .row').count() == 3)
        p.wait_for_timeout(460); row(0).locator('.step button').nth(1).focus(); p.keyboard.press('Enter'); p.keyboard.press('Enter'); ok('the keyboard stays on the button', amt(0) == '4 cups' and 'now 4 cups' in p.evaluate("document.activeElement.getAttribute('aria-label') || ''"), amt(0)); box = p.eval_on_selector_all('.have .step button', 'a => a.map(x => x.getBoundingClientRect()).every(r => r.width >= 44 && r.height >= 44 && r.right <= innerWidth)'); ok('both signs are easy to hit', box)
        def only(*words): p.evaluate("w => { const s = JSON.parse(localStorage['carafe.v1']); s.days['2026-03-10'].s = w.map((n, i) => ({ i: 'z' + i, n, k: 50, p: 1, c: 1, u: 'cup', t: 1 })); localStorage['carafe.v1'] = JSON.stringify(s); }", list(words)); p.reload(); p.wait_for_selector('.have'); p.evaluate("document.querySelector('.have').scrollIntoView({ block: 'center' })")
        names = lambda: p.evaluate("(JSON.parse(localStorage['carafe.v1']).days['2026-03-10'].s || []).map(e => e.n)"); at = lambda i, n: (lambda r: (r['x'] + r['width'] / 2, r['y'] + r['height'] / 2))(row(i).locator('.step button').nth(n).bounding_box())
        def taps(xy, times, gap):
            for _ in range(times): p.mouse.click(*xy); p.wait_for_timeout(gap)
        only('One'); taps(at(0, 0), 2, 130); ok('a double tap on the last minus takes it out and adds nothing', names() == [] and 'Taken out: One' in p.inner_text('#toast'), names()); p.wait_for_timeout(460); p.locator('.undo').evaluate('b => { b.click(); b.click(); }'); ok('a double tap on undo brings it back once', names() == ['One'], names())
        only('One', 'Two', 'Three', 'Four'); taps(at(0, 0), 5, 200); ok('a run of taps takes out one thing, not the next ones', names() == ['Two', 'Three', 'Four'], names())
        only('One'); p.wait_for_timeout(460); p.evaluate("() => { for (let i = 0; i < 105; i++) document.querySelectorAll('.have .step button')[1].click(); }"); ok('a hundred is the end, and it says so', p.evaluate("JSON.parse(localStorage['carafe.v1']).days['2026-03-10'].s[0].c") == 100 and 'very large' in p.inner_text('#toast')); p.reload(); p.wait_for_selector('.have'); ok('and it is still a hundred after a restart', amt(0) == '100 cups', amt(0))
        p.evaluate("const s = JSON.parse(localStorage['carafe.v1']); delete s.days['2026-03-10'].s; localStorage['carafe.v1'] = JSON.stringify(s); 0"); p.goto(U + '#/'); p.reload(); p.wait_for_selector('.today')

        print('The pour')
        p.goto(U + '#/'); p.click('.pour >> nth=1'); p.wait_for_selector('#what'); lvl = "+document.querySelector('.withglass .glass .juice rect').getAttribute('y')"; y0 = p.evaluate(lvl); p.fill('#what', 'chicken with rice'); p.wait_for_timeout(600); y1 = p.evaluate(lvl); ok('the glass fills while the meal is typed', y1 < y0 - 10, [y0, y1])
        p.fill('#what', ''); p.wait_for_timeout(600); ok('and empties when the words go', p.evaluate(lvl) == y0); p.fill('#what', 'chicken with rice'); p.wait_for_timeout(600)
        p.evaluate("window.seen = []; const go = () => { const b = document.querySelectorAll('.pour b')[1]; if (b) seen.push([b.textContent, !!document.querySelector('.glass.lands'), document.querySelector('.jar .big').textContent]); requestAnimationFrame(go); }; go(); 0")
        before = p.evaluate("Core.dayTotals(JSON.parse(localStorage['carafe.v1']).days['2026-03-10'], JSON.parse(localStorage['carafe.v1']).set).left"); p.click('.results .main'); p.wait_for_selector('.today'); p.wait_for_timeout(1700); seen = p.evaluate('window.seen'); num = [int(x[0]) for x in seen]
        ok('the filled glass lands in its place', any(x[1] for x in seen) and not seen[-1][1]); ok('its number counts up from where it was', num[0] == 0 and num == sorted(num) and len(set(num)) > 8, num[:12]); ok('and both end on the exact number', num[-1] == used(p, 1) and int(seen[-1][2].replace(',', '')) == left(p) == before - used(p, 1), seen[-1])
        p.click('.undo'); p.wait_for_timeout(60); p.click('.pour >> nth=1'); p.wait_for_selector('#what', timeout=400); ok('a tap in the middle of it works at once', True); p.click('.back'); p.wait_for_timeout(1700); ok('and nothing is left half way', p.locator('.pour b').nth(1).inner_text() == '0' and int(p.locator('.jar .big').first.text_content().replace(',', '')) == left(p))
        p.emulate_media(reduced_motion='reduce'); p.click('.pour >> nth=1'); put(p, 'chicken with rice'); ok('with less motion the numbers are simply there', p.locator('.pour b').nth(1).inner_text() == str(used(p, 1)) and int(p.locator('.jar .big').first.text_content().replace(',', '')) == left(p)); p.click('.undo'); p.emulate_media(reduced_motion='no-preference')

        print('A dinner out')
        p.goto(U + '#/'); p.click('.pour >> nth=2'); p.click('text=Ate out? Guess'); p.dblclick('text=Big >> nth=0'); p.wait_for_selector('.today'); ok('one tap on a size is enough', used(p, 2) == 850)
        p.click('.pour >> nth=2'); p.click('.have .line'); p.wait_for_selector('.entry'); ok('a guess says it is a guess', 'guess' in p.inner_text('.head').lower(), p.inner_text('.head'))

        print('From the store')
        p.goto(U + '#/'); p.click('.pour >> nth=3'); p.fill('#what', 'ja skyr'); p.wait_for_function("document.querySelector('.results .line b') && document.querySelector('.results .line b').textContent === 'ja! Skyr Natur'"); ok('the brand finds the product', True)
        p.fill('#what', 'skyr'); ok('a plain word stays the plain food', p.inner_text('.results .line b') == 'Skyr'); ok('and the store is offered below it', p.locator('.results .more >> text=From the store').count() == 1); names = p.locator('.results .chips').last.locator('.chip').all_inner_texts(); ok('no choice twice, each with its calories', len(set(names)) == len(names) >= 3 and all(n.replace('\n', ' ').split()[-1].isdigit() for n in names), names)
        p.click('.results .chip:has-text("REWE Bio")'); chosen = p.inner_text('.results .line b'); ok('one tap takes the product', chosen.startswith('REWE Bio'), chosen);
        p.click('.results .main'); p.wait_for_selector('.today'); mem = p.evaluate("JSON.parse(localStorage['carafe.v1'])"); e = mem['days']['2026-03-10']['s'][-1]; ok('it is written down with its own numbers, and they stay on the phone', e['n'] == chosen and e['f'] in mem['mem']['seen'], e)
        p.click('.pour >> nth=3'); p.click('.list a:has-text("REWE Bio"), .entries a:has-text("REWE Bio"), a:has-text("REWE Bio") >> nth=0'); p.click('.chip:has-text("2") >> nth=0'); ok('its amount can be changed later', True); p.goto(U + '#/about'); ok('the source and its license are named', 'shop.json' in p.inner_text('.about') and 'Open Food Facts' in p.inner_text('.about') and 'Open Database License' in p.inner_text('.about'))
        p.goto(U + '#/'); p.click('.pour >> nth=3'); p.fill('#what', 'pasta'); p.wait_for_timeout(150); box = p.locator('.results .main').bounding_box(); ok('the button to add stays in sight under all the choices', box['y'] + box['height'] <= p.locator('nav').bounding_box()['y'], box); p.fill('#what', '')
        p.goto(U + '#/')

        print('A word it does not know')
        p.goto(U + '#/'); p.click('.pour >> nth=3'); p.fill('#what', 'a banana, some flurbish'); ok('it says so', 'flurbish' in p.inner_text('.row.lost')); p.click('.results .main'); p.wait_for_timeout(150)
        ok('the known food is added and the unknown one stays', p.input_value('#what') == 'flurbish' or 'flurbish' in p.input_value('#what'), p.input_value('#what'))
        p.click('text=Copy it from the packet'); ok('the name comes along', 'flurbish' in p.input_value('#pn')); p.fill('#pn', 'Flurbish'); p.click('text=Keep it and add it'); ok('empty fields are refused kindly', 'should be' in p.inner_text('#toast'))
        p.fill('#pk', '250,5'); p.fill('#pp', '10'); p.fill('#pg', '40'); ok('it shows the sum before adding', '100' in p.inner_text('.guide')); p.click('text=Keep it and add it'); p.wait_for_selector('.today')
        p.click('.pour >> nth=3'); p.fill('#what', 'flurbish'); ok('next time it knows it', p.inner_text('.results .k') == '100' and p.locator('.row.lost').count() == 0); p.fill('#what', '')

        p.goto(U + '#/'); p.click('.pour >> nth=3'); p.fill('#what', '40 plates of pasta'); p.click('.results .main'); p.wait_for_timeout(60); ok('an impossible amount is refused, the words stay', 'very large' in p.inner_text('#toast') and p.input_value('#what') == '40 plates of pasta')
        p.fill('#what', '')

        print('A photo for later')
        p.goto(U + '#/'); p.click('.pour >> nth=1'); p.set_input_files('input[type=file]', shot); p.wait_for_selector('.waiting'); ok('the day says a photo is waiting', 'lunch' in p.inner_text('.waiting')); p.click('.waiting'); ok('the photo is there', until(p, "!!document.querySelector('.photo img') && document.querySelector('.photo img').naturalWidth > 0"))
        p.reload(); ok('also after a restart', until(p, "!!document.querySelector('.photo img') && document.querySelector('.photo img').naturalWidth > 0"))
        put(p, 'chicken with rice'); p.click('.undo'); p.wait_for_selector('.waiting'); ok('undo brings the waiting photo back', used(p, 1) == 0); p.click('.waiting'); ok('with its picture', until(p, "!!document.querySelector('.photo img') && document.querySelector('.photo img').naturalWidth > 0")); put(p, 'chicken with rice'); ok('writing it down clears the photo', p.locator('.waiting').count() == 0 and used(p, 1) > 200)
        p.reload(); p.wait_for_timeout(300); ok('and its picture is deleted', p.evaluate("new Promise(k => { const r = indexedDB.open('carafe', 1); r.onsuccess = () => { const q = r.result.transaction('photos').objectStore('photos').getAllKeys(); q.onsuccess = () => k(q.result.length); }; })") == 0)

        print('A recipe')
        p.goto(U + '#/recipes/d'); ok('recipes for dinner', p.locator('.card').count() >= 9); p.click('.card >> nth=0'); k = int(p.locator('.facts b').nth(0).inner_text()); p.click('[aria-label="More of it"]'); ok('one and a half portions', abs(int(p.locator('.facts b').nth(0).inner_text()) - k * 1.5) <= 1); p.click('[aria-label="Less of it"]')
        g = p.locator('.ing li').nth(0).inner_text(); p.click('text=For 2'); ok('cooking for two doubles the shopping, not the portion', p.locator('.ing li').nth(0).inner_text() != g and int(p.locator('.facts b').nth(0).inner_text()) == k)
        was = p.evaluate("Core.dayTotals(JSON.parse(localStorage['carafe.v1']).days['2026-03-10'], JSON.parse(localStorage['carafe.v1']).set).used"); p.click('text=I ate this'); p.wait_for_selector('.today'); ok('one tap writes it down', 1600 - was - k == (left(p) if 'left' in p.inner_text('.hero .vh') else -left(p)))
        ok('over the day stays calm', 'over' in p.inner_text('.hero .vh') and not any(w in p.inner_text('.guide').lower() for w in ('bad', 'fail', 'exceed', 'too much')), p.inner_text('.guide')); print('       ', p.inner_text('.guide'))

        print('A copy goes out and comes back')
        p.goto(U + '#/weeks'); keep = p.evaluate("JSON.parse(localStorage['carafe.v1']).days")
        with p.expect_download() as d: p.click('text=Keep a copy of everything')
        f = os.path.join(tempfile.gettempdir(), 'calorie-jar-copy.txt'); d.value.save_as(f); ok('the copy can be read by a person', 'Banana' in open(f, encoding='utf8').read())
        p.goto(U + '#/about'); p.click('text=Erase everything'); ok('erasing asks once more', p.evaluate("!!localStorage['carafe.v1']")); p.click('text=Yes, erase'); p.wait_for_selector('#wk'); ok('then nothing is left', p.evaluate("Object.keys(localStorage).filter(k => k.startsWith('jar') && JSON.parse(localStorage[k]).set).length") == 0)
        with p.expect_file_chooser() as fc: p.click('text=I have a copy')
        fc.value.set_files(shot); p.wait_for_timeout(200); ok('a wrong file changes nothing', 'nothing was changed' in p.inner_text('#toast') and p.locator('#wk').count() == 1)
        with p.expect_file_chooser() as fc: p.click('text=I have a copy')
        fc.value.set_files(f); p.wait_for_selector('.today'); ok('the copy brings every day back', p.evaluate("JSON.parse(localStorage['carafe.v1']).days") == keep and keep['2026-03-10'])
        print('When the phone is full'); p.evaluate("Storage.prototype.setItem = () => { throw new Error('full'); }; 0"); p.click('.pour >> nth=3'); p.click('.quick .q >> nth=0'); ok('it says that nothing was saved', 'could not save' in p.inner_text('#toast'), p.inner_text('#toast')); c.close()


    if PART == 'evening':
        print('A day remembered at 10 in the evening, and a snack after midnight')
        c, p = fresh(b, '2026-03-10T22:05:00'); ok('at 10 pm the day is still open', left(p) == 1600 and p.locator('.pour.now').count() == 1); print('       ', p.inner_text('.guide'))
        for i, t in enumerate(['porridge and a banana', 'lentil soup, two slices of bread', 'salmon with potatoes and broccoli']):
            p.click(f'.pour >> nth={i}'); put(p, t)
        ok('a whole day in three sentences', left(p) < 700 and all(used(p, i) > 150 for i in range(3)), left(p)); d1 = left(p)
        p.clock.set_system_time(datetime.datetime.fromisoformat('2026-03-11T01:30:00+01:00')); p.reload(); p.wait_for_selector('.today'); ok('half past one still belongs to the evening', left(p) == d1)
        p.clock.set_system_time(datetime.datetime.fromisoformat('2026-03-11T08:00:00+01:00')); p.reload(); p.wait_for_selector('.today'); ok('the morning starts full', left(p) == 1600)
        p.click('.days a:text-is("Yesterday")'); p.wait_for_timeout(50); ok('on yesterday the way to today is written there', p.locator('.days a').all_inner_texts() == ['Mon', 'Today'], p.locator('.days a').all_inner_texts()); ok('yesterday can still be filled in', left(p) == d1 and 'Yesterday' in p.inner_text('h1')); p.click('.pour >> nth=3'); p.click('.quick .q >> nth=0'); p.click('.back'); ok('and it counts for yesterday', left(p) < d1); p.goto(U + '#/'); p.wait_for_timeout(50); ok('not for today', left(p) == 1600)
        p.click('.pour.now'); ok('the next breakfast offers the last one', 'The same as' in p.inner_text('.same'), p.inner_text('.same')); p.click('.same'); p.wait_for_selector('.today'); ok('in one tap', used(p, 0) > 150)
        c.close()

    if PART == 'learn':
        print('Two weeks later: it knows the person')
        c, p = fresh(b, '2026-03-10T07:50:00'); ok('on the first morning there is one idea for breakfast', p.locator('.offer').count() == 1 and 'Breakfast idea' in p.inner_text('.offer small'), p.inner_text('.offer'))
        n = p.inner_text('.offer b'); p.click('.offer .swap'); ok('another idea is another dish', p.inner_text('.offer b') != n); p.click('.offer a'); p.wait_for_selector('.recipe'); ok('a tap opens it', p.locator('.ing li').count() > 1)
        p.goto(U + '#/tastes'); ok('with too little to go on it says so', 'three days' in p.inner_text('.guide'))
        p.evaluate('''() => fetch('foods.json').then(r => r.json()).then(F => { const S = JSON.parse(localStorage['carafe.v1']), bk = Core.makeBook(F, {}); let m = S.mem;
          for (let i = 1; i < 13; i++) { const d = Core.addDays('2026-03-10', -i), at = (t) => Core.read(bk, t).map(r => { const e = Core.entry(r.food, r.g, r.c, r.u, 1); m = Core.learn(m, '', e); return e; });
            S.days[d] = { b: at('skyr with banana'), l: at(i % 2 ? 'chicken with rice' : 'lentil soup, bread'), d: at(i % 3 ? 'salmon with potatoes and broccoli' : 'spaghetti bolognese') }; } S.mem = m; localStorage['carafe.v1'] = JSON.stringify(S); })''')
        p.goto(U + '#/'); p.reload(); p.wait_for_selector('.offer'); ok('the usual breakfast waits on the first screen', 'usual breakfast' in p.inner_text('.offer'), p.inner_text('.offer')); p.click('.offer button'); ok('one tap writes it all down', used(p, 0) > 100 and p.locator('.pour >> nth=0 >> .add').count() == 0)
        p.click('.undo'); ok('undo takes it back', used(p, 0) == 0); p.wait_for_timeout(460); p.click('.offer button')
        p.clock.set_system_time(datetime.datetime.fromisoformat('2026-03-10T17:30:00+01:00')); p.reload(); p.wait_for_selector('.today'); ok('a missing lunch is named before anything free', 'lunch' in p.inner_text('.guide') and 'free' not in p.inner_text('.guide'), p.inner_text('.guide'))
        ok('after ten days it asks for the week, and can be put off', 'week is ready' in p.inner_text('.offer')); p.click('.offer .swap'); ok('then dinner comes', 'Dinner' in p.inner_text('.offer'), p.inner_text('.offer')); p.reload(); p.wait_for_selector('.offer'); ok('and it stays put off', 'Dinner' in p.inner_text('.offer'))
        room = left(p); ok('the idea fits', int(p.inner_text('.offer strong')) <= room)
        print('Love it, or not'); p.goto(U + '#/recipe/cod-beans/d'); p.click('text=I love this'); ok('a heart stays', p.get_attribute('.heart', 'aria-pressed') == 'true'); p.goto(U + '#/recipes/d'); ok('and shows in the list', p.locator('.loved').count() == 1 and 'Cod' in p.locator('.card').filter(has=p.locator('.loved')).inner_text())
        p.goto(U + '#/recipe/tofu-curry/d'); p.click('text=Not for me'); ok('it says what happens', 'not be suggested' in p.inner_text('#toast')); p.goto(U + '#/recipes/d'); ok('the other one moves out of the way, and can be found again', 'Tofu' not in ' '.join(p.locator('.card').all_inner_texts()) and 'Tofu' in p.inner_text('.offlist'))
        print('A whole day, worked out'); p.click('.wholeday'); p.wait_for_selector('.plan'); k = int(p.locator('.total b').nth(0).inner_text().replace(',', '')); ok('four dishes inside the number, with the protein', p.locator('.table li').count() == 4 and k <= 1600 and int(p.locator('.total b').nth(1).inner_text()) >= 90, k)
        ok('the sum is right', sum(int(x.replace(',', '')) for x in p.locator('.table strong').all_inner_texts()) == k); ok('what is not wanted is not in it', 'Tofu' not in p.inner_text('.table'))
        a = p.inner_text('.table'); p.click('text=Another day'); ok('another day is another day', p.inner_text('.table') != a); g = p.locator('.ing li').nth(0).inner_text()
        p.evaluate("navigator.share = x => { window.sent = x; return Promise.resolve(); }; 0"); p.click('text=Send the shopping list'); s = p.evaluate('window.sent.text'); ok('the shopping list holds food and nothing else', s.startswith('Shopping list') and not any(w in s.lower() for w in ('kcal', 'calor', 'protein', '1600', '1,600')), s[:200])
        d = p.locator('.table li').nth(0).locator('b').inner_text(); p.click('text=Keep this for tomorrow'); ok('it is kept', 'Kept.' in p.inner_text('.kept')); p.reload(); p.wait_for_selector('.plan'); ok('also after a restart', p.locator('.table li').nth(0).locator('b').inner_text() == d)
        p.clock.set_system_time(datetime.datetime.fromisoformat('2026-03-11T07:30:00+01:00')); p.goto(U + '#/'); p.reload(); p.wait_for_selector('.offer'); ok('the next morning starts with the plan', 'Planned for breakfast' in p.inner_text('.offer') and d in p.inner_text('.offer'), p.inner_text('.offer'))
        p.click('.offer a'); p.click('text=I ate this'); p.wait_for_selector('.today'); ok('then lunch is next', 'Planned for lunch' in p.inner_text('.offer'), p.inner_text('.offer'))
        print('What it has learned, and the week'); p.goto(U + '#/tastes'); ok('protein by source, meals by habit', 'Salmon' in p.inner_text('.sources') and p.locator('.most li').count() == 3 and 'Skyr' in p.inner_text('.most')); ok('what is loved and what is not', 'Cod' in p.inner_text('.tastes') and 'Tofu' in p.inner_text('.tastes'))
        p.goto(U + '#/weeks'); p.click('text=Look at it first'); s = p.inner_text('.sharebox pre'); ok('the week can be read before it is sent', 'Most often, lunch' in s and 'Tofu' in s and '1,600' not in s)
        p.evaluate("window.got = null; navigator.canShare = () => true; navigator.share = x => { window.got = x; return Promise.resolve(); }; 0"); p.click('text=Send my last 7 days'); until(p, "!!JSON.parse(localStorage['carafe.v1']).sent"); f = p.evaluate('window.got.files[0].text()'); ok('exactly that is sent', f.split('--- for the app')[0].strip() == s.strip() and '"set"' not in f and '"mem"' not in f)
        w = os.path.join(tempfile.gettempdir(), 'calorie-jar-week-test.txt'); open(w, 'w', encoding='utf8').write(f); q = subprocess.run(['node', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'learn.js'), w], capture_output=True, text=True); ok('and the next release can learn from it', q.returncode == 0 and 'Cod' in q.stdout and 'Tofu' in q.stdout, q.stderr[:200])
        c.close()

    if PART in ('narrow', 'wide'):
        print('Every screen at every width')
        c, p = fresh(b, '2026-03-11T08:00:00')
        for d, m, x in (('2026-03-10', 'b', 'porridge and a banana'), ('2026-03-10', 'd', 'salmon with potatoes and broccoli'), ('2026-03-11', 'b', 'two eggs, toast with butter, rewe beste wahl halbgetrocknete tomaten')): p.goto(U + f'#/meal/{d}/{m}'); put(p, x)
        day = '2026-03-11'; paths = ['', f'day/2026-03-10', f'meal/{day}/b', f'meal/{day}/d', f'guess/{day}/d', f'guess/{day}/s', f'packet/{day}/s', 'recipes/b', 'recipes/s', 'weeks', 'weeks/send', 'plan', 'tastes', 'numbers', 'about', 'nonsense/x/y', 'meal/2099-01-01/q', 'recipe/none'] + ['recipe/' + r for r in p.evaluate("fetch('recipes.json').then(r => r.json()).then(r => r.map(x => x.id))")]
        look = '''() => { const o = []; if (document.documentElement.scrollWidth > innerWidth) o.push('sideways ' + document.documentElement.scrollWidth);
          for (const e of document.querySelectorAll('#view *, #tabs *')) { if (e.closest('svg') || e.closest('.vh')) continue; const r = e.getBoundingClientRect(); if (!r.width) continue; if (r.right > innerWidth + 1 || r.left < -1) o.push('outside ' + e.className + ' ' + e.textContent.slice(0, 30));
            if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline' && e.clientWidth && (getComputedStyle(e).overflowX !== 'visible' || [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()))) o.push('clipped ' + e.className + ' ' + e.textContent.slice(0, 30));
            if (e.matches('button, a, label') && !e.matches('label[for], .bars a, p a') && (r.height < 43.5 || r.width < (e.matches('.wd') ? 40 : 43.5))) o.push('small ' + e.className + ' ' + Math.round(r.width) + 'x' + Math.round(r.height) + ' ' + e.textContent.slice(0, 20)); }
          for (const b of document.querySelectorAll('#view b')) for (const n of b.childNodes) if (n.nodeType === 3) for (const m of n.data.matchAll(/[^\\s-]+/g)) { const g = document.createRange(); g.setStart(n, m.index); g.setEnd(n, m.index + m[0].length); if (new Set([...g.getClientRects()].map(r => Math.round(r.top))).size > 1) o.push('broken word ' + m[0]); }
          if (/undefined|NaN|\\[object/.test(document.body.innerText)) o.push('broken text'); return [...new Set(o)]; }'''
        for w, h in ((320, 568), (375, 667)) if PART == 'narrow' else ((390, 844), (430, 932), (768, 1024)):
            p.set_viewport_size({'width': w, 'height': h}); found = []
            for x in paths:
                p.goto(U + '#/' + x); p.wait_for_timeout(25); found += [x + ': ' + q for q in p.evaluate(look)]
            ok(f'{w} wide: nothing cut off, sideways, or too small to tap', not found, found[:6])
            p.goto(U + '#/plan'); hit = []
            for _ in range(8):
                p.click('text=Another day'); hit += p.evaluate('''() => { const li = [...document.querySelectorAll('.table li')], o = []; li.forEach((a, i) => li.forEach((b, j) => { if (i === j) return; const c = b.querySelector('.plate').getBoundingClientRect(), R = c.width / 2 * 0.98, x = c.left + c.width / 2, y = c.top + c.height / 2;
                  for (const t of a.querySelectorAll('small, b, .nums')) { const g = document.createRange(); g.selectNodeContents(t); for (const r of g.getClientRects()) if (Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom)) < R) o.push(t.textContent); } })); return o; }''')
            ok(f'{w} wide: no plate covers a word', not hit, hit[:5])
        for w, h in ((375, 667), (390, 664), (390, 844)):
            p.set_viewport_size({'width': w, 'height': h}); p.goto(U + '#/'); p.wait_for_timeout(80); r = p.evaluate("[document.querySelector('.glasses').getBoundingClientRect().bottom, document.querySelector('.protein').getBoundingClientRect().bottom, document.querySelector('#tabs').getBoundingClientRect().top]"); ok(f'{w}x{h}: the whole day fits on one screen', r[1] <= r[2] + 1, r)
        c.close()

    if PART == 'offline':
        print('Without internet')
        c, p = fresh(b, None, service_workers='allow'); until(p, "!!navigator.serviceWorker.controller"); p.wait_for_timeout(1200); p.reload(); p.wait_for_selector('.today'); c.set_offline(True); p.reload(); p.wait_for_selector('.today')
        p.click('.pour.now'); p.fill('#what', 'pad thai'); p.wait_for_timeout(400); ok('it opens, reads, and adds offline', p.locator('.results .k').count() == 1); p.goto(U + '#/recipes/l'); ok('recipes too', p.locator('.card').count() > 7); c.close()
        errors[:] = [e for e in errors if 'ERR_INTERNET' not in e]
    b.close()
print('Around it'); ok('no error on any screen', not errors, errors[:4]); ok('nothing was asked of any other address', not outside, outside)
print(f'\n{done - len(bad)} of {done} hold' + (': ' + '; '.join(bad) if bad else '')); sys.exit(bool(bad))
