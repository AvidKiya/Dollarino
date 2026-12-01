/**
 * QA-007 / light mode — theme-aware artwork resolution.
 *
 * The shipped artwork was drawn for the dark ("cosmic") look. On the light ("paper") surface those
 * near-black canvases read as holes and the neon strokes lose all contrast. `scripts/make-light-assets.py`
 * derives a light sibling for every dark artwork (same hues/alpha, luminance inverted) and this module
 * is the single source of truth that picks the right file for the current look:
 *
 *   - dark look  -> the ORIGINAL url, byte-identical to what shipped before (dark mode never changes)
 *   - light look -> the `-light` sibling when one exists, otherwise the original
 *
 * The current look is tracked through the same state `App.tsx` already persists
 * (`localStorage.dollarino_look` / `<html data-theme>`), broadcast as a `dollarino:look` event so any
 * mounted image re-resolves instantly when the user flips the theme.
 */
import { useSyncExternalStore } from 'react';

export type LookId = 'paper' | 'cosmic';

export const LOOK_EVENT = 'dollarino:look';

/** Every dark in-app artwork that has a derived light sibling (see scripts/make-light-assets.py). */
export const LIGHT_ASSET_VARIANTS: ReadonlySet<string> = new Set<string>([
  '/images/hero-quant-desk.webp',
  '/images/hero-quant-desk.jpg',
  '/images/balance-card-bg.webp',
  '/images/wallet-vault-bg.webp',
  '/images/my-ai-brain.webp',
  '/images/my-ai-brain.jpg',
  '/images/trust-dex-hub.webp',
  '/images/trust-dex-hub.jpg',
  '/images/vip-club-banner.webp',
  '/images/support-concierge.webp',
  '/images/referral-invite-banner.webp',
  '/images/treasury-bank-banner.webp',
  '/images/ai-consensus-brain.webp',
  '/images/antirug-shield-dapp.webp',
  '/images/copytrade-trophy.webp',
  '/images/landing-supercharts-pine.webp',
  '/images/landing-signals-ecosystem.webp',
  '/images/landing-digital-audit-30d.webp',
  '/images/smart-wallet-radar.webp',
  '/images/trust-wallet-connect-banner.webp',
  '/images/transparent/sniper-rocket-3d.webp',
  '/images/transparent/mascot-astronaut.webp',
  '/images/transparent/my-ai-brain-3d.webp',
  '/images/transparent/ai-brain-3d.webp',
  '/images/transparent/trust-shield-3d.webp',
  '/images/transparent/trophy-copy-3d.webp',
  '/images/transparent/capital-vault-3d.webp',
  '/images/transparent/tv-chart-3d.webp',
  '/images/transparent/rocket-profit-3d.webp',
  '/images/transparent/piggy-wallet-3d.webp',
  '/images/transparent/risk-referral-3d.webp',
]);

export function getLook(): LookId {
  if (typeof document !== 'undefined') {
    const attr = document.documentElement.getAttribute('data-theme');
    if (attr === 'paper' || attr === 'cosmic') return attr;
  }
  try {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('dollarino_look') : null;
    if (saved === 'paper' || saved === 'cosmic') return saved;
  } catch {
    /* storage unavailable (private mode) — fall through to the default */
  }
  return 'paper';
}

export function isLightLook(look: LookId): boolean {
  return look === 'paper';
}

export function subscribeLook(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === 'dollarino_look' || e.key === 'dollarino_theme' || e.key === null) onChange();
  };
  window.addEventListener(LOOK_EVENT, onChange);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(LOOK_EVENT, onChange);
    window.removeEventListener('storage', onStorage);
  };
}

/** React binding for the current look; re-renders subscribers the moment the theme flips. */
export function useLook(): LookId {
  return useSyncExternalStore(subscribeLook, getLook, () => 'paper' as LookId);
}

/** `x.webp?v=1166` -> `x-light.webp?v=1166` when a light sibling exists, else null. */
export function lightVariantOf(url: string): string | null {
  if (!url) return null;
  const q = url.indexOf('?');
  const path = q === -1 ? url : url.slice(0, q);
  const query = q === -1 ? '' : url.slice(q);
  if (!LIGHT_ASSET_VARIANTS.has(path)) return null;
  const dot = path.lastIndexOf('.');
  if (dot === -1) return null;
  return `${path.slice(0, dot)}-light${path.slice(dot)}${query}`;
}

/** The url to render right now. Dark look always returns the untouched original. */
export function resolveThemedAsset(url: string, look: LookId): string {
  if (!isLightLook(look)) return url;
  return lightVariantOf(url) ?? url;
}

/** Convenience hook for a single image url. */
export function useThemedAsset(url: string): string {
  const look = useLook();
  return resolveThemedAsset(url, look);
}
