/**
 * QA-010 / PT-08 + VD-13 (P1) — the public promise must match the provenance the product can show.
 *
 * What QA-010 observed, in a real Chromium session on the logged-out landing page and then read back from
 * `GET /api/public/banners` (`banner_smart_copy_v2.subtitle_fa`):
 *
 *   «۱۰ ولت برتر یا آدرس دلخواه را رصد کنید، ۷ روز بک‌تست واقعی بگیرید و با خزانه ۲۴/۷ یا Trust Wallet معامله کنید.»
 *
 * In the same runtime the wallet they added returned `historical = false`, `verifiedTradeCount = 0` and
 * provenance `USER_CUSTOM_UNVERIFIED`: there is no on-chain history pipeline in this build (QA009-E2E is
 * still an open gate). QA's point was precise and is accepted here — a correct list/report contract does
 * not make the product's OWN MESSAGE honest, and the banner is that message.
 *
 * Acceptance QA set: in fresh AND upgraded databases, in Persian and English, on the landing page and in
 * the app, no copy-wallet historical claim may appear without a traceable provenance; and changing only the
 * code fallback must not be presented as a fix, because it does not touch the seeded DB record.
 *
 * This suite therefore proves four things:
 *   1. a FRESH database (all migrations in order) serves the corrected copy;
 *   2. an UPGRADED database — migrations up to 0062, then the old promise restored, an admin-created
 *      banner carrying the same promise, and a stale cached payload — is corrected by 0063 as well;
 *   3. the public HTTP endpoint really returns it (the surface QA read it from);
 *   4. the DB text and the web fallback text are the SAME WORDING, read from the two artefacts, so one
 *      cannot drift from the other.
 *
 * Scope note: STRATEGY backtests (RadarLab, Pine editor, MyAI, LandingLiveProofHub) are a different claim
 * with a real data source — exchange candles with PT-06 quality provenance — and are deliberately not
 * touched by this round. Only the copy-wallet history promise is.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Env } from '../env.js';
import worker from '../index.js';
import { createTestMiniflare, type MiniflareInstance } from './helpers/miniflare';
import { splitSqlStatements } from './helpers/split-sql';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '../../../..');
const migDir = path.join(repoRoot, 'migrations');

/** The promise QA saw, verbatim — used to build the "upgraded database" state. */
const OLD_SUBTITLE_FA =
  '۱۰ ولت برتر یا آدرس دلخواه را رصد کنید، ۷ روز بک‌تست واقعی بگیرید و با خزانه ۲۴/۷ یا Trust Wallet معامله کنید.';
const OLD_SUBTITLE_EN =
  'Track Top-10 or custom wallets, run a 7-day backtest, and execute via 24/7 Copy-Vault or Trust Wallet 1-Click.';

/** Qualifiers a copy-wallet performance claim must carry, per language (QA's acceptance criterion). */
const QUALIFIERS_FA = ['شبیه‌سازی', 'دادهٔ نمایشی', 'نه تاریخچهٔ تأییدشدهٔ کیف'];
const QUALIFIERS_EN = ['simulation', 'demo data', 'not verified'];

/** Phrases that assert a real/verified wallet history while no history pipeline exists. */
const FORBIDDEN = ['بک‌تست واقعی', 'بک تست واقعی', 'real backtest', 'real 7-day backtest'];

const BANNER_ID = 'banner_smart_copy_v2';
const MIGRATION_UNDER_TEST = '0063_qa010_banner_provenance_honesty.sql';

let mf: MiniflareInstance;
let freshDb: D1Database;
let upgradedDb: D1Database;
let env: Env;

const migrationFiles = () => fs.readdirSync(migDir).filter((f) => f.endsWith('.sql')).sort();

async function applyMigrations(db: D1Database, files: string[]) {
  for (const file of files) {
    for (const stmt of splitSqlStatements(fs.readFileSync(path.join(migDir, file), 'utf8'))) {
      await db.prepare(stmt).run();
    }
  }
}

function buildEnv(db: D1Database): Env {
  return {
    DB: db,
    TRADING_BOT_DO: {
      idFromName: () => ({ toString: () => 'qa010-banner' } as unknown as DurableObjectId),
      get: () => ({ fetch: async () => new Response('{"ok":true}', { status: 200 }) }) as unknown as DurableObjectStub,
    } as unknown as DurableObjectNamespace,
    SESSION_JWT_SECRET: 'qa010-banner-jwt-secret-min-32-chars-ok',
    MASTER_ENCRYPTION_KEY: 'qa010-master-key-32-chars-minimum-ok',
    ALLOW_LIVE_TRADING: 'false',
    PUBLIC_WEB_URL: 'https://dollarino.test',
  } as unknown as Env;
}

/**
 * Source guards must read CODE, not prose: the comments in these files quote the old promise on purpose,
 * to explain what changed. Stripping block/JSX and line comments keeps the assertion about what ships.
 */
const NEGATED_HONEST_PHRASES = [
  'not verified on-chain wallet history',
  'not verified wallet history',
  'نه تاریخچهٔ تأییدشدهٔ کیف',
];
const codeOnly = (src: string): string =>
  NEGATED_HONEST_PHRASES.reduce(
    (acc, phrase) => acc.split(phrase).join(' '),
    src
      .replace(/\/\*[\s\S]*?\*\//g, ' ')
      .split('\n')
      .map((line) => line.replace(/\/\/.*$/, ' '))
      .join('\n')
  );

const bannerOf = async (db: D1Database, id: string) =>
  db
    .prepare(`SELECT id, title_fa, title_en, subtitle_fa, subtitle_en FROM promo_banners WHERE id = ?`)
    .bind(id)
    .first<{ id: string; title_fa: string; title_en: string; subtitle_fa: string; subtitle_en: string }>();

/** The acceptance assertion, applied to one banner row. */
function expectHonestCopy(row: { subtitle_fa: string; subtitle_en: string }, label: string) {
  for (const q of QUALIFIERS_FA) expect(row.subtitle_fa, `${label} FA must say ${q}`).toContain(q);
  for (const q of QUALIFIERS_EN) expect(row.subtitle_en.toLowerCase(), `${label} EN must say ${q}`).toContain(q);
  for (const bad of FORBIDDEN) {
    expect(row.subtitle_fa, `${label} FA must not promise ${bad}`).not.toContain(bad);
    expect(row.subtitle_en.toLowerCase(), `${label} EN must not promise ${bad}`).not.toContain(bad.toLowerCase());
  }
}

beforeAll(async () => {
  mf = createTestMiniflare({
    modules: true,
    script: 'export default { fetch() { return new Response("ok"); } }',
    d1Databases: { DB: 'dollarino-qa010-banner-fresh', DB_UP: 'dollarino-qa010-banner-upgraded' },
  });
  freshDb = await mf.getD1Database('DB');
  upgradedDb = await mf.getD1Database('DB_UP');

  const files = migrationFiles();
  expect(files).toContain(MIGRATION_UNDER_TEST);
  // Split around the migration under test so this suite keeps applying migrations in the real order even
  // after later rounds add 0064, 0065, ...
  const beforeFix = files.filter((f) => f < MIGRATION_UNDER_TEST);
  const afterFix = files.filter((f) => f > MIGRATION_UNDER_TEST);
  expect(beforeFix.length + afterFix.length + 1).toBe(files.length);

  // 1) FRESH database: every migration in order.
  await applyMigrations(freshDb, files);

  // 2) UPGRADED database: everything BEFORE the fix, then the state an existing deployment would be in.
  await applyMigrations(upgradedDb, beforeFix);
  await upgradedDb
    .prepare(`UPDATE promo_banners SET subtitle_fa = ?, subtitle_en = ? WHERE id = ?`)
    .bind(OLD_SUBTITLE_FA, OLD_SUBTITLE_EN, BANNER_ID)
    .run();
  // an admin-created banner carrying the same promise, i.e. a row no seed migration knows about
  await upgradedDb
    .prepare(
      `INSERT INTO promo_banners (id, title_fa, title_en, subtitle_fa, subtitle_en, cta_target, placement, is_active)
       VALUES ('banner_admin_custom', 'کپی ولت', 'Copy wallets', ?, ?, 'copy', 'BOTH', 1)`
    )
    .bind(`۷ روز بک‌تست واقعی روی ولت‌ها`, `Run a real 7-day backtest on any wallet`)
    .run();
  // and a cached public payload from before the migration (TTL 120s)
  await upgradedDb
    .prepare(
      `INSERT INTO runtime_snapshots (key, payload_json, computed_at) VALUES (?, ?, datetime('now'))`
    )
    .bind('public:banners:ALL', JSON.stringify({ ok: true, banners: [{ id: BANNER_ID, subtitle_fa: OLD_SUBTITLE_FA }] }))
    .run();

  // the pre-state is really the old promise — otherwise the assertions below would prove nothing
  const before = await bannerOf(upgradedDb, BANNER_ID);
  expect(before?.subtitle_fa).toBe(OLD_SUBTITLE_FA);

  await applyMigrations(upgradedDb, [MIGRATION_UNDER_TEST, ...afterFix]);

  env = buildEnv(freshDb);
}, 300_000);

afterAll(async () => {
  await mf?.dispose();
});

describe('QA-010 / PT-08 + VD-13 — the banner copy in a FRESH database', () => {
  it('the seeded smart-copy banner carries the provenance and no longer promises a real backtest', async () => {
    const row = await bannerOf(freshDb, BANNER_ID);
    expect(row).toBeTruthy();
    expect(row!.subtitle_fa).not.toBe(OLD_SUBTITLE_FA);
    expectHonestCopy(row!, 'fresh');
  });

  it('no active banner anywhere in a fresh database makes an unqualified copy-wallet history claim', async () => {
    const all = await freshDb
      .prepare(`SELECT id, title_fa, title_en, subtitle_fa, subtitle_en FROM promo_banners WHERE is_active = 1`)
      .all<Record<string, string>>();
    expect((all.results || []).length).toBeGreaterThan(0);
    for (const b of all.results || []) {
      for (const bad of FORBIDDEN) {
        expect(String(b.subtitle_fa) + String(b.title_fa), `${b.id} FA`).not.toContain(bad);
        expect((String(b.subtitle_en) + String(b.title_en)).toLowerCase(), `${b.id} EN`).not.toContain(bad);
      }
    }
  });
});

describe('QA-010 / PT-08 + VD-13 — the banner copy in an UPGRADED database', () => {
  it('the previously seeded promise is corrected by the migration, not left behind', async () => {
    const row = await bannerOf(upgradedDb, BANNER_ID);
    expect(row).toBeTruthy();
    expect(row!.subtitle_fa).not.toBe(OLD_SUBTITLE_FA);
    expectHonestCopy(row!, 'upgraded');
  });

  it('an admin-created banner carrying the same promise is swept too (the fix is not one row id)', async () => {
    const row = await bannerOf(upgradedDb, 'banner_admin_custom');
    expect(row).toBeTruthy();
    expect(row!.subtitle_fa).not.toContain('بک‌تست واقعی');
    expect(row!.subtitle_en.toLowerCase()).not.toContain('real 7-day backtest');
    expect(row!.subtitle_fa).toContain('شبیه‌سازی تخمینی با دادهٔ نمایشی');
    expect(row!.subtitle_en.toLowerCase()).toContain('estimated 7-day simulation on demo data');
  });

  it('the cached public payload is dropped, so the corrected copy is served at once (TTL is 120s)', async () => {
    const cached = await upgradedDb
      .prepare(`SELECT key FROM runtime_snapshots WHERE key LIKE 'public:banners:%'`)
      .all<{ key: string }>();
    expect(cached.results || []).toEqual([]);
  });
});

describe('QA-010 / PT-08 + VD-13 — the public HTTP surface QA read the promise from', () => {
  it('GET /api/public/banners returns the corrected copy for landing, dashboard and ALL', async () => {
    for (const placement of ['LANDING', 'DASHBOARD', 'ALL']) {
      const res = await worker.fetch(
        new Request(`https://dollarino.test/api/public/banners?placement=${placement}`),
        env
      );
      expect(res.status, placement).toBe(200);
      const json = (await res.json()) as { ok: boolean; banners: Array<Record<string, string>> };
      expect(json.ok).toBe(true);
      const banner = (json.banners || []).find((b) => b.id === BANNER_ID);
      expect(banner, placement).toBeTruthy();
      expectHonestCopy(
        { subtitle_fa: String(banner!.subtitle_fa), subtitle_en: String(banner!.subtitle_en) },
        `HTTP ${placement}`
      );
    }
  });
});

describe('QA-010 / PT-08 + VD-13 — the DB seed and the web fallback cannot drift apart', () => {
  const webLib = fs.readFileSync(path.join(repoRoot, 'apps/web/src/lib/promo-banner-copy.ts'), 'utf8');
  const migration = fs.readFileSync(path.join(migDir, MIGRATION_UNDER_TEST), 'utf8');

  const extract = (src: string, name: string) => {
    const m = new RegExp(`export const ${name} =\\s*\\n?\\s*'([^']+)'`).exec(src);
    expect(m, `${name} must be a single-quoted exported constant`).toBeTruthy();
    return m![1]!;
  };

  it('the exported web constants are word-for-word the text the migration writes', async () => {
    const fa = extract(webLib, 'BANNER_SUBTITLE_FA');
    const en = extract(webLib, 'BANNER_SUBTITLE_EN');
    expect(migration).toContain(`subtitle_fa = '${fa}'`);
    expect(migration).toContain(`subtitle_en = '${en}'`);

    const row = await bannerOf(freshDb, BANNER_ID);
    expect(row!.subtitle_fa).toBe(fa);
    expect(row!.subtitle_en).toBe(en);
  });

  it('the web fallback the component renders is the same honest copy (source guard)', () => {
    const carousel = fs.readFileSync(
      path.join(repoRoot, 'apps/web/src/components/PromoBannerCarousel.tsx'),
      'utf8'
    );
    expect(carousel).toContain("import { FALLBACK_BANNERS } from '../lib/promo-banner-copy'");
    expect(codeOnly(carousel)).not.toContain('بک‌تست واقعی');
    expect(webLib).toContain('subtitle_fa: BANNER_SUBTITLE_FA');
    expect(webLib).toContain('subtitle_en: BANNER_SUBTITLE_EN');
  });

  it('the app and landing copy that promised a real/historical wallet record is renamed to what it is', () => {
    const files = [
      'apps/web/src/pages/LandingPage.tsx',
      'apps/web/src/components/SmartCopyProHub.tsx',
      'apps/web/src/pages/FaqPage.tsx',
    ];
    for (const rel of files) {
      const src = codeOnly(fs.readFileSync(path.join(repoRoot, rel), 'utf8'));
      for (const bad of FORBIDDEN) {
        expect(src, `${rel} must not promise ${bad}`).not.toContain(bad);
      }
      // "preview historical performance" / "run the 7-day backtest" were the unqualified claims
      expect(src, rel).not.toContain('Preview historical performance before copying');
      expect(src, rel).not.toContain('run the 7-day backtest');
      expect(src, rel).not.toContain('«بک‌تست ۷ روزه»');
    }
    // and the comparison table now states where its numbers come from
    const hub = codeOnly(fs.readFileSync(path.join(repoRoot, 'apps/web/src/components/SmartCopyProHub.tsx'), 'utf8'));
    expect(hub).toContain('data-testid="copy-compare-provenance"');
    expect(fs.readFileSync(path.join(repoRoot, 'apps/web/src/components/SmartCopyProHub.tsx'), 'utf8')).toContain(
      'نه تاریخچهٔ تأییدشدهٔ کیف'
    );
  });
});
