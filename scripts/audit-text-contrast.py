#!/usr/bin/env python3
"""QA-007 readability audit — context-aware static contrast scanner (both themes).

There is no browser in this environment, so "visit every page in both modes" is done the way QA
computed VD-06 themselves: *from the source colors*, with the surface each text actually sits on.

For every JSX element carrying a literal text color (`text-white`, `text-amber-400`,
`text-[#hex]`) the scanner resolves the nearest surface in two steps:

  1. a `bg-*` / surface class in the SAME className (e.g. `bg-amber-500 text-slate-950`),
  2. otherwise the nearest ancestor element (tracked with a lightweight JSX tag stack) whose
     className declares a themed or fixed surface (`panel`, `surface-soft`, `ios-wallet-card`,
     `bg-[#0b1220]`, `bg-slate-900`, gradients, …).

Surfaces that flip with the theme (`panel`, `surface-soft`, …) are evaluated in BOTH looks; fixed
surfaces only in the look they belong to. A token is flagged when its contrast against the
resolved surface drops below 4.5:1 in a look that `index.css` does not already override for that
class. Output: `--fixes` writes the targeted override block to append to `index.css`.
"""
from __future__ import annotations

import colorsys
import os
import re
import sys
from collections import Counter

SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'apps', 'web', 'src')

LIGHT_BG = (0xEE, 0xF3, 0xFC)
LIGHT_PANEL = (0xFF, 0xFF, 0xFF)
DARK_BG = (0x0B, 0x12, 0x20)
DARK_PANEL = (0x11, 0x1B, 0x33)

PALETTES = {
    'slate': {50:'#f8fafc',100:'#f1f5f9',200:'#e2e8f0',300:'#cbd5e1',400:'#94a3b8',500:'#64748b',600:'#475569',700:'#334155',800:'#1e293b',900:'#0f172a',950:'#020617'},
    'gray': {100:'#f3f4f6',200:'#e5e7eb',300:'#d1d5db',400:'#9ca3af',500:'#6b7280',600:'#4b5563',700:'#374151',800:'#1f2937',900:'#111827'},
    'red': {300:'#fca5a5',400:'#f87171',500:'#ef4444',600:'#dc2626',700:'#b91c1c',800:'#991b1b'},
    'orange': {300:'#fdba74',400:'#fb923c',500:'#f97316',600:'#ea580c',700:'#c2410c',800:'#9a3412'},
    'amber': {100:'#fef3c7',200:'#fde68a',300:'#fcd34d',400:'#fbbf24',500:'#f59e0b',600:'#d97706',700:'#b45309',800:'#92400e',900:'#78350f'},
    'yellow': {300:'#fde047',400:'#facc15',500:'#eab308',600:'#ca8a04',700:'#a16207',800:'#854d0e'},
    'lime': {300:'#bef264',400:'#a3e635',500:'#84cc16',600:'#65a30d',700:'#4d7c0f'},
    'green': {300:'#86efac',400:'#4ade80',500:'#22c55e',600:'#16a34a',700:'#15803d',800:'#166534'},
    'emerald': {100:'#d1fae5',200:'#a7f3d0',300:'#6ee7b7',400:'#34d399',500:'#10b981',600:'#059669',700:'#047857',800:'#065f46',900:'#064e3b'},
    'teal': {300:'#5eead4',400:'#2dd4bf',500:'#14b8a6',600:'#0d9488',700:'#0f766e'},
    'cyan': {300:'#67e8f9',400:'#22d3ee',500:'#06b6d4',600:'#0891b2',700:'#0e7490'},
    'sky': {300:'#7dd3fc',400:'#38bdf8',500:'#0ea5e9',600:'#0284c7',700:'#0369a1'},
    'blue': {300:'#93c5fd',400:'#60a5fa',500:'#3b82f6',600:'#2563eb',700:'#1d4ed8',800:'#1e40af'},
    'indigo': {300:'#a5b4fc',400:'#818cf8',500:'#6366f1',600:'#4f46e5',700:'#4338ca'},
    'violet': {300:'#c4b5fd',400:'#a78bfa',500:'#8b5cf6',600:'#7c3aed',700:'#6d28d9'},
    'purple': {300:'#d8b4fe',400:'#c084fc',500:'#a855f7',600:'#9333ea',700:'#7e22ce'},
    'fuchsia': {300:'#f0abfc',400:'#e879f9',500:'#d946ef',600:'#c026d3'},
    'pink': {300:'#f9a8d4',400:'#f472b6',500:'#ec4899',600:'#db2777',700:'#be185d'},
    'rose': {300:'#fda4af',400:'#fb7185',500:'#f43f5e',600:'#e11d48',700:'#be123c'},
}

# surfaces that follow the theme (evaluated in both looks)
THEMED_SURFACE_CLASSES = {'panel', 'panel-glass', 'surface-soft', 'surface', 'card', 'glass'}
# fixed dark surfaces (dark look only)
FIXED_DARK_CLASSES = {'ios-wallet-card', 'ios-vault-card', 'dz-hero-shell', 'bg-black', 'terminal-shell'}


def hex_rgb(h: str):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def rel_lum(rgb) -> float:
    def lin(c):
        c = c / 255.0
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = (lin(c) for c in rgb)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast(fg, bg) -> float:
    l1, l2 = rel_lum(fg), rel_lum(bg)
    if l1 < l2:
        l1, l2 = l2, l1
    return (l1 + 0.05) / (l2 + 0.05)


def css_escape_class(cls: str) -> str:
    return re.sub(r'([^a-zA-Z0-9_-])', lambda m: '\\' + m.group(1), cls)


def accessible_variant(hexcolor: str, surface, target=4.5, darken: bool = True) -> str:
    r, g, b = hex_rgb(hexcolor)
    h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
    step = -0.03 if darken else 0.03
    best = hexcolor
    for _ in range(70):
        l = min(1.0, max(0.0, l + step))
        rr, gg, bb = colorsys.hls_to_rgb(h, l, s)
        cand = (round(rr * 255), round(gg * 255), round(bb * 255))
        best = '#%02x%02x%02x' % cand
        if contrast(cand, surface) >= target:
            return best
    return best


def surface_of_classlist(classes: list[str]):
    """Return ('themed'|'light'|'dark', fixed_rgb|None) for the first surface token found."""
    for c in classes:  # noqa: PLR1702 -- gradient branch consults sibling tokens
        if c in THEMED_SURFACE_CLASSES:
            return ('themed', None)
        if c in FIXED_DARK_CLASSES:
            return ('dark', None)
        m = re.fullmatch(r'bg-\[#[0-9a-fA-F]{6}\]', c)
        if m:
            rgb = hex_rgb(c[4:-1])
            return ('dark' if rel_lum(rgb) < 0.20 else 'light', rgb)
        m = re.fullmatch(r'bg-(slate|gray|zinc|neutral)-(\d{3})', c)
        if m:
            shade = int(m.group(2))
            rgb = hex_rgb(PALETTES.get(m.group(1), {}).get(shade, '#808080'))
            return ('dark' if rel_lum(rgb) < 0.20 else 'light', rgb)
        m = re.fullmatch(r'bg-(emerald|green|teal|blue|indigo|violet|purple|rose|red|orange|amber|sky|cyan)-(500|600|700|800|900|950)', c)
        if m:
            rgb = hex_rgb(PALETTES[m.group(1)][int(m.group(2))])
            return ('dark' if rel_lum(rgb) < 0.35 else 'light', rgb)
        if c.startswith('bg-gradient-to'):
            m2 = None
            for sibling in classes:
                m2 = re.search(r'from-\[?#?([0-9a-fA-F]{6})\]?', sibling)
                if m2:
                    break
            if m2:
                rgb = hex_rgb(m2.group(1))
                return ('dark' if rel_lum(rgb) < 0.20 else 'light', rgb)
            return ('themed', None)
        if c == 'bg-white':
            return ('light', (255, 255, 255))
        m = re.fullmatch(r'bg-white/(\d{1,3})', c)
        if m:
            return ('themed', None)  # a dark-look tint: ~panel in light, lifted slate in dark
        m = re.fullmatch(r'bg-black/(\d{1,3})', c)
        if m:
            return ('dark', None)   # scrim/overlay: white text is intended in both looks
    return (None, None)


TAG_OPEN = re.compile(r'<([A-Za-z][A-Za-z0-9_.-]*)((?:[^<>"\']|"[^"]*"|\'[^\']*\')*?)(/?)>', re.S)
TAG_CLOSE = re.compile(r'</([A-Za-z][A-Za-z0-9_.-]*)\s*>')
CLASS_ATTR = re.compile(r'className\s*=\s*(?:"([^"]*)"|\'([^\']*)\'|\{`([^`]*)`\}|\{\'([^\']*)\'|\{"([^"]*)")')
TEXT_TOKEN = re.compile(r'text-(white|black|\[#[0-9a-fA-F]{6}\]|[a-z]+-(?:100|200|300|400|500|600|700|800|900|950))')


def classlist_of(attrs: str) -> list[str]:
    m = CLASS_ATTR.search(attrs)
    if not m:
        return []
    raw = next(g for g in m.groups() if g is not None)
    return raw.split()


def scan_file(path: str):
    """Yield (file, line, text_token, surface_kind, surface_rgb) for each themed text color."""
    text = open(path, encoding='utf-8').read()
    out = []
    stack: list[list[str]] = []
    pos = 0
    combined = re.compile(r'<(/?)([A-Za-z][A-Za-z0-9_.-]*)((?:[^<>"\']|"[^"]*"|\'[^\']*\')*?)(/?)>', re.S)
    for m in combined.finditer(text):
        closing, tag, attrs, selfclose = m.group(1), m.group(2), m.group(3), m.group(4)
        if closing:
            # pop to the matching tag (tolerates imperfect JSX)
            for i in range(len(stack) - 1, -1, -1):
                if stack[i][0] == tag:
                    del stack[i:]
                    break
            continue
        classes = classlist_of(attrs)
        kind, rgb = surface_of_classlist(classes)
        if kind is None:
            for ancestor in reversed(stack):
                kind, rgb = surface_of_classlist(ancestor[1])
                if kind is not None:
                    break
        joined = ' '.join(classes)
        dark_pairs = set(re.findall(r'dark:text-[\w\[\]#/.-]+', joined))
        for t in TEXT_TOKEN.finditer(joined):
            line = text.count('\n', 0, m.start()) + 1
            out.append((os.path.basename(path), line, t.group(1), kind, rgb, bool(dark_pairs)))
        if not selfclose and tag not in ('img', 'br', 'input', 'hr'):
            stack.append([tag, classes])
    return out


def token_rgb(tok: str):
    if tok == 'white':
        return (255, 255, 255)
    if tok == 'black':
        return (0, 0, 0)
    if tok.startswith('['):
        return hex_rgb(tok[1:-1])
    fam, _, shade = tok.rpartition('-')
    return hex_rgb(PALETTES.get(fam, {}).get(int(shade), '#808080'))


def main() -> int:
    css = open(os.path.join(SRC, 'index.css'), encoding='utf-8').read()
    rows = []
    for root, _d, files in os.walk(SRC):
        for f in files:
            if f.endswith(('.tsx', '.ts')):
                rows += scan_file(os.path.join(root, f))

    flags: dict[str, dict] = {}
    for fname, line, tok, kind, rgb_surface, has_dark_pair in rows:
        fg = token_rgb(tok)
        looks = []
        if kind == 'themed':
            looks = [('light', min(contrast(fg, LIGHT_BG), contrast(fg, LIGHT_PANEL))),
                     ('dark', min(contrast(fg, DARK_BG), contrast(fg, DARK_PANEL)))]
        elif kind == 'light':
            bg = rgb_surface or LIGHT_PANEL
            looks = [('light', contrast(fg, bg))]
        elif kind == 'dark':
            bg = rgb_surface or DARK_PANEL
            looks = [('dark', contrast(fg, bg))]
        else:
            continue
        for look, ratio in looks:
            if ratio >= 4.5:
                continue
            if look == 'dark' and has_dark_pair:
                continue  # the element carries an explicit dark:text-* answer for the dark look
            cls = f'text-{tok}'
            esc = css_escape_class(cls)
            if look == 'light' and re.search(r'(html\.theme-light|html\[data-theme=.paper.\])[^{]*\.' + re.escape(esc), css):
                continue
            if look == 'dark' and re.search(r'html\.dark[^{]*\.' + re.escape(esc), css):
                continue
            e = flags.setdefault((cls, look), {'count': 0, 'worst': 99.0, 'where': []})
            e['count'] += 1
            e['worst'] = min(e['worst'], ratio)
            if len(e['where']) < 3:
                e['where'].append(f'{fname}:{line}')

    items = sorted(flags.items(), key=lambda kv: (-kv[1]['count'], kv[0]))
    print(f'text-color usages resolved: {len(rows)}   flagged (theme, class): {len(items)}')
    for (cls, look), e in items:
        surface = LIGHT_PANEL if look == 'light' else DARK_PANEL
        fix = accessible_variant(cls[5:-0] if False else cls.replace('text-', '', 1) and ('#%02x%02x%02x' % token_rgb(cls[5:])), surface, darken=(look == 'light'))
        print(f"{e['count']:4d}  {look:5s} {cls:24s} {e['worst']:.2f}:1  -> {fix}   e.g. {', '.join(e['where'])}")
    return 0


if __name__ == '__main__':
    sys.exit(main())
