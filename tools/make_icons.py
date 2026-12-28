#!/usr/bin/env python3
"""Draws the home screen icons from the app's own carafe. Needs Playwright (only on the Mac, never shipped)."""
import os
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
S = '''<body style="margin:0;background:transparent"><svg width="512" height="512" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="q" x2="0" y2="1"><stop offset="0" stop-color="#FFB882"/><stop offset=".6" stop-color="#FF9150"/><stop offset="1" stop-color="#F26F3C"/></linearGradient><linearGradient id="b" x2="1" y2="1"><stop offset="0" stop-color="#2F6FC4"/><stop offset="1" stop-color="#143A7A"/></linearGradient><clipPath id="c"><path d="M204 96V150C204 208 112 226 112 330C112 398 140 426 186 426H326C372 426 400 398 400 330C400 226 308 208 308 150V96Z"/></clipPath></defs>
<rect width="512" height="512" fill="url(#b)"/><g transform="translate(256 262) scale(K) translate(-256 -262)"><g clip-path="url(#c)"><rect width="512" height="512" fill="#fff" opacity=".16"/><rect y="248" width="512" height="300" fill="url(#q)"/><ellipse cx="256" cy="248" rx="124" ry="14" fill="#FFD6B8"/></g><path d="M204 96V150C204 208 112 226 112 330C112 398 140 426 186 426H326C372 426 400 398 400 330C400 226 308 208 308 150V96" fill="none" stroke="#fff" stroke-width="15" stroke-linecap="round"/><path d="M184 92H328" stroke="#fff" stroke-width="17" stroke-linecap="round"/><path d="M152 318c-3 30 3 52 17 66" fill="none" stroke="#fff" stroke-width="13" stroke-linecap="round" opacity=".75"/></g></svg>'''
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 512, 'height': 512})
    for name, size, k in [('apple-touch-icon', 180, 1), ('icon-192', 192, 1), ('icon-512', 512, 1), ('icon-maskable-512', 512, .78)]:
        pg.set_viewport_size({'width': 512, 'height': 512}); pg.set_content(S.replace('scale(K)', f'scale({k})')); big = pg.screenshot()
        import base64
        pg.set_viewport_size({'width': size, 'height': size}); pg.set_content(f'<body style="margin:0"><img width="{size}" height="{size}" src="data:image/png;base64,{base64.b64encode(big).decode()}">'); pg.wait_for_timeout(100); pg.screenshot(path=f'{HERE}/icons/{name}.png')
    b.close()
