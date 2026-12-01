/**
 * QA-010 / PT-08 + VD-13 (P1) — the public copy about wallet copy-trading, in ONE place, with the
 * provenance rule attached to it as data.
 *
 * What QA-010 saw in a real browser on the logged-out landing page:
 *
 *   «۱۰ ولت برتر یا آدرس دلخواه را رصد کنید، ۷ روز بک‌تست واقعی بگیرید و با خزانه ۲۴/۷ یا Trust Wallet معامله کنید.»
 *
 * …while in the same runtime the wallet that was added returned `historical = false`,
 * `verifiedTradeCount = 0`, provenance `USER_CUSTOM_UNVERIFIED`. There is no on-chain history pipeline in
 * this build (QA009-E2E is still an open gate), so "real 7-day backtest" promised something the product
 * cannot show. The list/report contract being correct does not make the product's own message honest.
 *
 * The banner text therefore moved out of the component into this module, next to the rule it has to
 * satisfy, for three reasons:
 *   1. the fallback below and the DB seed corrected by migration 0063 must stay word-for-word aligned —
 *      `BANNER_SUBTITLE_FA/EN` are the single source of that wording, and the migration is checked
 *      against them by `apps/worker/src/__tests__/qa010-banner-provenance.test.ts`;
 *   2. the guard test asserts on these EXPORTED constants rather than on scraped JSX, so the assertion is
 *      about the object the UI actually renders;
 *   3. the copy-wallet claim is separate from STRATEGY backtests (RadarLab / Pine editor / MyAI /
 *      LandingLiveProofHub), which really are computed from exchange candles and carry PT-06 data-quality
 *      provenance. `COPY_WALLET_*` below applies to the wallet-history claim only.
 */
import type { PromoBannerItem } from './types';

/** Qualifiers a copy-wallet performance claim must carry, per language. */
export const COPY_WALLET_PROVENANCE_QUALIFIERS = {
  fa: ['شبیه‌سازی', 'دادهٔ نمایشی', 'نه تاریخچهٔ تأییدشدهٔ کیف'],
  en: ['simulation', 'demo data', 'not verified'],
} as const;

/**
 * Phrases that assert a REAL / verified wallet history. Forbidden in copy-wallet marketing text while no
 * on-chain history pipeline exists. Strategy backtests on exchange candles are not covered by this list —
 * they are a different claim with a different (real) data source.
 */
export const COPY_WALLET_FORBIDDEN_CLAIMS = [
  'بک‌تست واقعی',
  'بک تست واقعی',
  'تاریخچه واقعی کیف',
  'real backtest',
  'real 7-day backtest',
  'verified wallet history',
  'on-chain verified backtest',
] as const;

/** The corrected banner subtitle, identical to the text migration 0063 writes into `promo_banners`. */
export const BANNER_SUBTITLE_FA =
  '۱۰ ولت برتر یا آدرس دلخواه را رصد کنید؛ شبیه‌سازی تخمینی ۷ روزه با دادهٔ نمایشی ببینید (نه تاریخچهٔ تأییدشدهٔ کیف) و با خزانه ۲۴/۷ یا Trust Wallet معامله کنید.';
export const BANNER_SUBTITLE_EN =
  'Track Top-10 or custom wallets, review a 7-day estimated simulation on demo data (not verified on-chain wallet history), and trade via the 24/7 Copy-Vault or Trust Wallet 1-Click.';

export const FALLBACK_BANNERS: PromoBannerItem[] = [
  {
    id: 'fallback_smart_copy',
    badge_fa: 'جدید · V2 PRO',
    badge_en: 'NEW · V2 PRO',
    title_fa: 'کپی‌ترید هوشمند ولت‌ها با باکس مارجین اختصاصی',
    title_en: 'Smart-Money Wallet Copy with Isolated Margin Boxes',
    subtitle_fa: BANNER_SUBTITLE_FA,
    subtitle_en: BANNER_SUBTITLE_EN,
    cta_label_fa: 'شروع کپی‌ترید ولت‌ها',
    cta_label_en: 'Open Smart Copy V2',
    cta_target: 'copy',
    image_url: '/images/smart-wallet-radar.webp',
    accent_theme: 'gold',
    placement: 'BOTH',
    sort_order: 1,
    is_active: 1,
  },
  {
    id: 'fallback_antirug',
    badge_fa: 'ضدراگ + فیوچرز کیف‌پول',
    badge_en: 'ANTI-RUG + PERPS',
    title_fa: 'سپر ضدراگ واقعی + فیوچرز اهرم‌دار بدون صرافی روی کیف‌پول',
    title_en: 'Real Anti-Rug + Leveraged Perp Futures Straight From Your Wallet',
    subtitle_fa:
      'اسکن GoPlus/Honeypot/RugCheck، باز کردن همه DEXهای شبکه و ترید اهرم‌دار در Hyperliquid و Jupiter Perps بدون KYC.',
    subtitle_en:
      'Live contract scan, all-chain Multi-DApp Trust routing, and leveraged Perp DEX trading without KYC.',
    cta_label_fa: 'ورود به هاب DEX و فیوچرز',
    cta_label_en: 'Launch DEX & Perps',
    cta_target: 'dex',
    image_url: '/images/antirug-shield-dapp.webp',
    accent_theme: 'emerald',
    placement: 'BOTH',
    sort_order: 2,
    is_active: 1,
  },
];
