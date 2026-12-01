/**
 * QA-010 / PT-08 + VD-13 — the WEB side of the copy-wallet provenance rule.
 *
 * The worker suite (`apps/worker/src/__tests__/qa010-banner-provenance.test.ts`) proves the database and
 * the public HTTP endpoint. This one proves the artefact the browser renders when the API is unavailable:
 * the fallback banner list, and the landing/app/FAQ copy that used to promise a real wallet track record.
 *
 * The assertions are on the EXPORTED constants the component imports — not on scraped strings — so they
 * describe what actually ships. The three inline-copy files are checked as source, with comments stripped,
 * because those files quote the old promise in the comments that explain the change.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  BANNER_SUBTITLE_EN,
  BANNER_SUBTITLE_FA,
  COPY_WALLET_FORBIDDEN_CLAIMS,
  COPY_WALLET_PROVENANCE_QUALIFIERS,
  FALLBACK_BANNERS,
} from '../lib/promo-banner-copy';

const here = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(here, '..');
const read = (rel: string) => fs.readFileSync(path.join(webRoot, rel), 'utf8');

/**
 * The honest replacement text CONTAINS the forbidden claim as a negation ("…not verified wallet history").
 * A substring guard would flag the fix itself, so the negated phrases are removed before scanning: what is
 * left must not assert a real/verified wallet history in any wording.
 */
const NEGATED_HONEST_PHRASES = [
  'not verified on-chain wallet history',
  'not verified wallet history',
  'نه تاریخچهٔ تأییدشدهٔ کیف',
];
const withoutHonestNegations = (src: string): string =>
  NEGATED_HONEST_PHRASES.reduce((acc, phrase) => acc.split(phrase).join(' '), src);

/** Strip block/JSX and line comments so a guard reads shipped code, not the prose explaining it. */
const codeOnly = (src: string): string =>
  withoutHonestNegations(
    src
      .replace(/\/\*[\s\S]*?\*\//g, ' ')
      .split('\n')
      .map((line) => line.replace(/\/\/.*$/, ' '))
      .join('\n')
  );

describe('QA-010 — the fallback banner copy the UI renders without the API', () => {
  it('the smart-copy fallback carries the provenance in BOTH languages', () => {
    const banner = FALLBACK_BANNERS.find((b) => b.id === 'fallback_smart_copy');
    expect(banner).toBeTruthy();
    expect(banner!.subtitle_fa).toBe(BANNER_SUBTITLE_FA);
    expect(banner!.subtitle_en).toBe(BANNER_SUBTITLE_EN);
    for (const q of COPY_WALLET_PROVENANCE_QUALIFIERS.fa) expect(banner!.subtitle_fa, q).toContain(q);
    for (const q of COPY_WALLET_PROVENANCE_QUALIFIERS.en) {
      expect(banner!.subtitle_en.toLowerCase(), q).toContain(q);
    }
  });

  it('no fallback banner makes an unqualified copy-wallet history claim', () => {
    expect(FALLBACK_BANNERS.length).toBeGreaterThan(0);
    for (const b of FALLBACK_BANNERS) {
      const fa = `${b.title_fa} ${b.subtitle_fa} ${b.badge_fa}`;
      const en = `${b.title_en} ${b.subtitle_en} ${b.badge_en}`.toLowerCase();
      for (const bad of COPY_WALLET_FORBIDDEN_CLAIMS) {
        expect(fa, `${b.id} FA: ${bad}`).not.toContain(bad);
        expect(en, `${b.id} EN: ${bad}`).not.toContain(bad.toLowerCase());
      }
    }
  });

  it('the rule itself is coherent: the shipped subtitle contains none of the forbidden claims', () => {
    for (const bad of COPY_WALLET_FORBIDDEN_CLAIMS) {
      expect(BANNER_SUBTITLE_FA, bad).not.toContain(bad);
      expect(BANNER_SUBTITLE_EN.toLowerCase(), bad).not.toContain(bad.toLowerCase());
    }
    expect(COPY_WALLET_FORBIDDEN_CLAIMS.length).toBeGreaterThanOrEqual(5);
    expect(COPY_WALLET_PROVENANCE_QUALIFIERS.fa.length).toBe(3);
    expect(COPY_WALLET_PROVENANCE_QUALIFIERS.en.length).toBe(3);
  });

  it('the carousel renders the shared constant instead of keeping its own copy', () => {
    const src = read('components/PromoBannerCarousel.tsx');
    expect(src).toContain("import { FALLBACK_BANNERS } from '../lib/promo-banner-copy'");
    expect(codeOnly(src)).not.toContain('بک‌تست واقعی');
    expect(codeOnly(src)).not.toContain('run a 7-day backtest');
  });
});

describe('QA-010 — landing, app and FAQ copy about wallet copy-trading', () => {
  const FILES = ['pages/LandingPage.tsx', 'components/SmartCopyProHub.tsx', 'pages/FaqPage.tsx'];

  it('none of them promises a real/verified wallet backtest any more', () => {
    for (const rel of FILES) {
      const src = codeOnly(read(rel));
      for (const bad of COPY_WALLET_FORBIDDEN_CLAIMS) {
        expect(src, `${rel}: ${bad}`).not.toContain(bad);
      }
      expect(src, rel).not.toContain('Preview historical performance before copying');
      expect(src, rel).not.toContain('run the 7-day backtest');
      expect(src, rel).not.toContain('Run the 7-day backtest');
      expect(src, rel).not.toContain('«بک‌تست ۷ روزه»');
      expect(src, rel).not.toContain('7-Day What-If Backtest Preview');
    }
  });

  it('the renamed copy says what the feature is: an estimated simulation on demo data', () => {
    // positive assertions read the RAW source: codeOnly() strips exactly these honest negations
    expect(codeOnly(read('pages/LandingPage.tsx'))).toContain('7-Day Simulation Before Following');
    expect(read('pages/LandingPage.tsx')).toContain('not verified on-chain wallet history');
    expect(codeOnly(read('pages/FaqPage.tsx'))).toContain('run the 7-day simulation');
    expect(codeOnly(read('components/SmartCopyProHub.tsx'))).toContain('7-Day What-If Simulation');
  });

  it('the trader comparison table states the provenance of the numbers it quotes', () => {
    const src = codeOnly(read('components/SmartCopyProHub.tsx'));
    expect(src).toContain('data-testid="copy-compare-provenance"');
    // per trader, from the same two fields the list badges use
    expect(src).toContain('isVerifiedTrader(t)');
    expect(src).toContain('isDemoTrader(t)');
    expect(read('components/SmartCopyProHub.tsx')).toContain('نه تاریخچهٔ تأییدشدهٔ کیف');
    expect(read('components/SmartCopyProHub.tsx')).toContain('not verified wallet history');
  });

  it('strategy backtests keep their own wording — they run on real exchange candles (PT-06 provenance)', () => {
    // Deliberate non-regression: this round must not scrub honest "backtest" wording from the strategy
    // surfaces, whose data source is real candles with a quality report.
    const radar = codeOnly(read('pages/RadarLabPage.tsx'));
    expect(radar).toContain('Run Backtest');
    expect(radar).toContain('900');
  });
});
