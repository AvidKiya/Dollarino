#!/usr/bin/env python3
"""QA-007 / light mode: derive a LIGHT variant for every dark in-app artwork.

The shipped artwork was drawn for the dark ("cosmic") look: near-black canvases carrying neon
foregrounds. Rendered on the light ("paper") surface those canvases read as black holes and the
neon strokes lose all contrast. This script produces a sibling file per artwork with the SAME
hues and alpha, but with the luminance axis inverted (L -> 1 - L, light desaturation on the very
bright strokes):

  * dark canvas  (L ~ 0.10)  ->  light canvas (L ~ 0.90)
  * neon stroke  (L ~ 0.80)  ->  deep stroke  (L ~ 0.20), readable on a light card

Originals are never touched, so dark mode stays byte-identical. Output name: `x.webp` ->
`x-light.webp` (same for .jpg/.png), which is exactly the key `apps/web/src/lib/themed-assets.ts`
resolves.

Usage:  python3 scripts/make-light-assets.py            (idempotent; rewrites variants)
"""
from __future__ import annotations

import os
import sys

import numpy as np
from PIL import Image

PUBLIC = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'apps', 'web', 'public')

# Dark in-app artwork that surfaces on themed pages. Brand marks (logo.png, icons/*, og images)
# are intentionally excluded: they are identity, not surface decoration, and a dark tile reads
# correctly on both looks.
TARGETS = [
    'images/hero-quant-desk.webp',
    'images/hero-quant-desk.jpg',
    'images/balance-card-bg.webp',
    'images/wallet-vault-bg.webp',
    'images/my-ai-brain.webp',
    'images/my-ai-brain.jpg',
    'images/trust-dex-hub.webp',
    'images/trust-dex-hub.jpg',
    'images/vip-club-banner.webp',
    'images/support-concierge.webp',
    'images/referral-invite-banner.webp',
    'images/treasury-bank-banner.webp',
    'images/ai-consensus-brain.webp',
    'images/antirug-shield-dapp.webp',
    'images/copytrade-trophy.webp',
    'images/landing-supercharts-pine.webp',
    'images/landing-signals-ecosystem.webp',
    'images/landing-digital-audit-30d.webp',
    'images/smart-wallet-radar.webp',
    'images/trust-wallet-connect-banner.webp',
    'images/transparent/sniper-rocket-3d.webp',
    'images/transparent/mascot-astronaut.webp',
    'images/transparent/my-ai-brain-3d.webp',
    'images/transparent/ai-brain-3d.webp',
    'images/transparent/trust-shield-3d.webp',
    'images/transparent/trophy-copy-3d.webp',
    'images/transparent/capital-vault-3d.webp',
    'images/transparent/tv-chart-3d.webp',
    'images/transparent/rocket-profit-3d.webp',
    'images/transparent/piggy-wallet-3d.webp',
    'images/transparent/risk-referral-3d.webp',
]

SAT_KEEP = 0.90  # neon strokes keep 90% of their saturation after inversion


def rgb_to_hls(rgb: np.ndarray) -> np.ndarray:
    """Vectorized RGB([0,1]^3) -> HLS, matching colorsys.rgb_to_hls."""
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    maxc = np.max(rgb, axis=-1)
    minc = np.min(rgb, axis=-1)
    l = (maxc + minc) / 2.0
    delta = maxc - minc
    s = np.zeros_like(l)
    with np.errstate(invalid='ignore', divide='ignore'):
        s = np.where(l <= 0.5, delta / np.maximum(maxc + minc, 1e-12), delta / np.maximum(2.0 - maxc - minc, 1e-12))
    s = np.where(delta == 0, 0.0, s)
    rc = np.where(delta == 0, 0.0, (maxc - r) / np.where(delta == 0, 1, delta))
    gc = np.where(delta == 0, 0.0, (maxc - g) / np.where(delta == 0, 1, delta))
    bc = np.where(delta == 0, 0.0, (maxc - b) / np.where(delta == 0, 1, delta))
    h = np.where(r == maxc, bc - gc, np.where(g == maxc, 2.0 + rc - bc, 4.0 + gc - rc))
    h = (h / 6.0) % 1.0
    h = np.where(delta == 0, 0.0, h)
    return np.stack([h, l, s], axis=-1)


def hls_to_rgb(hls: np.ndarray) -> np.ndarray:
    """Vectorized HLS -> RGB([0,1]^3), matching colorsys.hls_to_rgb."""
    h, l, s = hls[..., 0], hls[..., 1], hls[..., 2]

    def f(n: np.ndarray) -> np.ndarray:
        k = (n + h * 12.0) % 12.0
        a = s * np.minimum(l, 1.0 - l)
        return l - a * np.clip(np.minimum(k - 3.0, 9.0 - k), -1.0, 1.0)

    return np.stack([f(0.0), f(8.0), f(4.0)], axis=-1)


def light_variant(path: str) -> tuple[str, int]:
    src = os.path.join(PUBLIC, path)
    root, ext = os.path.splitext(src)
    out = f'{root}-light{ext}'
    im = Image.open(src)
    has_alpha = im.mode in ('RGBA', 'LA', 'PA')
    im = im.convert('RGBA') if has_alpha else im.convert('RGB')
    arr = np.asarray(im).astype(np.float64) / 255.0
    rgb = arr[..., :3]
    alpha = arr[..., 3] if has_alpha else None

    hls = rgb_to_hls(rgb)
    hls[..., 1] = 1.0 - hls[..., 1]          # invert luminance: dark canvas -> light canvas
    hls[..., 2] = hls[..., 2] * SAT_KEEP     # tame neon saturation for a light surface
    out_rgb = np.clip(hls_to_rgb(hls), 0.0, 1.0)

    if alpha is not None:
        out_arr = np.concatenate([out_rgb, alpha[..., None]], axis=-1)
        res = Image.fromarray((out_arr * 255.0).round().astype(np.uint8), 'RGBA')
    else:
        res = Image.fromarray((out_rgb * 255.0).round().astype(np.uint8), 'RGB')

    if ext.lower() in ('.jpg', '.jpeg'):
        res = res.convert('RGB')
        res.save(out, quality=86, optimize=True)
    elif ext.lower() == '.png':
        res.save(out, optimize=True)
    else:
        res.save(out, quality=84, method=6)
    return out, os.path.getsize(out)


def main() -> int:
    made = 0
    for rel in TARGETS:
        src = os.path.join(PUBLIC, rel)
        if not os.path.exists(src):
            print(f'  !! missing source: {rel}', file=sys.stderr)
            continue
        out, size = light_variant(rel)
        made += 1
        print(f'  -> {os.path.relpath(out, PUBLIC)}  ({size:,} B)')
    print(f'light variants written: {made}/{len(TARGETS)}')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
