#!/usr/bin/env python3
"""Draws the home screen icons from the app's own jar. Needs Playwright (only on the Mac, never shipped)."""
import os
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
S = '''<body style="margin:0;background:transparent"><svg width="512" height="512" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="q" x2="0" y2="1"><stop offset="0" stop-color="#FFB882"/><stop offset=".6" stop-color="#FF9150"/><stop offset="1" stop-color="#F26F3C"/></linearGradient><linearGradient id="b" x2="1" y2="1"><stop offset="0" stop-color="#2F6FC4"/><stop offset="1" stop-color="#143A7A"/></linearGradient><clipPath id="c"><path d="M154 118V142C118 158 98 196 98 262V310C98 392 134 430 196 430H316C378 430 414 392 414 310V262C414 196 394 158 358 142V118Z"/></clipPath></defs>
<rect width="512" height="512" fill="url(#b)"/><g transform="translate(256 262) scale(K) translate(-256 -262)"><g clip-path="url(#c)"><rect width="512" height="512" fill="#fff" opacity=".16"/><rect y="248" width="512" height="300" fill="url(#q)"/><ellipse cx="256" cy="248" rx="158" ry="14" fill="#FFD6B8"/></g><path d="M154 118V142C118 158 98 196 98 262V310C98 392 134 430 196 430H316C378 430 414 392 414 310V262C414 196 394 158 358 142V118" fill="none" stroke="#fff" stroke-width="15" stroke-linecap="round"/><rect x="130" y="84" width="252" height="40" rx="14" fill="#fff"/><path d="M137 286c-1 34 4 60 16 80" fill="none" stroke="#fff" stroke-width="13" stroke-linecap="round" opacity=".75"/></g></svg>'''
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 512, 'height': 512})
    for name, size, k in [('apple-touch-icon', 180, 1), ('icon-192', 192, 1), ('icon-512', 512, 1), ('icon-maskable-512', 512, .78)]:
        pg.set_viewport_size({'width': 512, 'height': 512}); pg.set_content(S.replace('scale(K)', f'scale({k})')); big = pg.screenshot()
        import base64
        pg.set_viewport_size({'width': size, 'height': size}); pg.set_content(f'<body style="margin:0"><img width="{size}" height="{size}" src="data:image/png;base64,{base64.b64encode(big).decode()}">'); pg.wait_for_timeout(100); pg.screenshot(path=f'{HERE}/icons/{name}.png')
    b.close()
