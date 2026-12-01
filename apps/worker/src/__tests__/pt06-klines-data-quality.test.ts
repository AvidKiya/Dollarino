/**
 * PT-06 — Candle data validity & provenance boundary.
 *
 * Reported defect: candles reached the mixer / KBOS / AI / backtest without any OHLC invariant
 * check, the API never said which provider answered, and a silently repaired or dropped bar was
 * indistinguishable from a real one. A broken `high < low` row therefore flowed straight into
 * indicators and backtests, and "the chart says so" was not evidence of anything.
 *
 * These tests pin:
 *   1. the invariant `low <= min(open,close) <= max(open,close) <= high` on every emitted candle;
 *   2. repair/drop/merge accounting, with a bounded, machine-readable violation list;
 *   3. real provider provenance (`BITUNIX`, …) instead of an anonymous array, and `NONE` — with
 *      ZERO candles — when no provider answers, i.e. no fabricated data;
 *   4. the same report on the HTTP surface (`GET /api/trading/market/klines` -> `dataQuality`).
 *
 * PAPER mode only; no LIVE authorization is requested anywhere in this file.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Candle } from '@dollarino/core';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ensureUserDefaults } from '../auth.js';
import { signJwt } from '../crypto.js';
import type { Env } from '../env.js';
import { fetchPublicKlinesWithQuality, PaperExchangeAdapter } from '../exchanges/paper.js';
import { sanitizeCandlesOHLC, sanitizeCandlesOHLCWithReport } from '../exchanges/markets.js';
import worker from '../index.js';
import { createTestMiniflare, type MiniflareInstance } from './helpers/miniflare';
import { splitSqlStatements } from './helpers/split-sql';

const INVARIANT = 'low<=min(open,close)<=max(open,close)<=high';
const TF_MS = 900_000; // 15m

let mf: MiniflareInstance;
let db: D1Database;
const realFetch = globalThis.fetch;
let brokenRowEnabled = true;
let providersDown = false;

function makeEnv(): Env {
  return {
    DB: db,
    TRADING_BOT_DO: {
      idFromName: (n: string) => n as unknown as DurableObjectId,
      get: () => ({ fetch: async () => new Response('{"ok":true}') }) as unknown as DurableObjectStub,
    } as unknown as DurableObjectNamespace,
    SESSION_JWT_SECRET: 'pt06-test-jwt-secret-key-2026',
    MASTER_ENCRYPTION_KEY: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
    ADMIN_BOOTSTRAP_SECRET: 'pt06-bootstrap-secret-only',
    ALLOW_LIVE_TRADING: 'false',
    PUBLIC_WEB_URL: 'https://dollarino.test',
  };
}

/** Bitunix-shaped kline rows, anchored just behind "now" so `lastCandleOpen` is decidable. */
function bitunixRows(count = 40, opts?: { breakRow?: number; duplicateRow?: boolean; negativeVolumeRow?: number }) {
  const start = Date.now() - count * TF_MS;
  const rows: Array<{ time: string; open: string; high: string; low: string; close: string; baseVol: string }> = [];
  for (let i = 0; i < count; i++) {
    const base = 100 + i * 0.5;
    let high = base + 1;
    let low = base - 1;
    if (opts?.breakRow === i) {
      // The PT-06 defect in one row: high below low, and both outside [open, close].
      high = base - 2;
      low = base + 2;
    }
    let vol = '1000';
    if (opts?.negativeVolumeRow === i) vol = '-50';
    rows.push({ time: String(start + i * TF_MS), open: String(base), high: String(high), low: String(low), close: String(base + 0.25), baseVol: vol });
  }
  if (opts?.duplicateRow && rows.length > 3) {
    // Same timestamp twice — must be merged, never double-counted by an indicator.
    rows.push({ ...rows[3]! });
  }
  return rows;
}

function assertInvariantHolds(candles: Candle[]) {
  for (const c of candles) {
    const lo = Math.min(c.open, c.close);
    const hi = Math.max(c.open, c.close);
    expect(c.low).toBeLessThanOrEqual(lo);
    expect(hi).toBeLessThanOrEqual(c.high);
    expect(c.low).toBeGreaterThan(0);
    expect(c.high).toBeGreaterThan(0);
    expect(Number.isFinite(c.open) && Number.isFinite(c.close) && Number.isFinite(c.volume)).toBe(true);
  }
  const stamps = candles.map((c) => c.timestamp);
  expect(new Set(stamps).size).toBe(stamps.length);
  expect(stamps).toEqual([...stamps].sort((a, b) => a - b));
}

describe('PT-06 candle validity & provenance boundary', () => {
  let env: Env;
  let userId: string;
  let authHeader: string;

  beforeAll(async () => {
    mf = createTestMiniflare({
      modules: true,
      script: 'export default { fetch() { return new Response("ok"); } }',
      d1Databases: { DB: 'dollarino-pt06-db' },
    });
    db = await mf.getD1Database('DB');

    const here = path.dirname(fileURLToPath(import.meta.url));
    const migDir = path.resolve(here, '../../../../migrations');
    const files = fs.readdirSync(migDir).filter((f) => f.endsWith('.sql')).sort();
    for (const file of files) {
      const sql = fs.readFileSync(path.join(migDir, file), 'utf8');
      for (const stmt of splitSqlStatements(sql)) {
        await db.prepare(stmt).run();
      }
    }

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.startsWith('http://127.0.0.1') || url.startsWith('http://localhost')) return realFetch(input, init);
      if (providersDown) return new Response('upstream unavailable', { status: 503 });

      if (url.includes('fapi.bitunix.com/api/v1/futures/market/kline')) {
        return new Response(
          JSON.stringify({
            code: 0,
            data: bitunixRows(40, {
              breakRow: brokenRowEnabled ? 12 : undefined,
              duplicateRow: brokenRowEnabled,
              negativeVolumeRow: brokenRowEnabled ? 20 : undefined,
            }),
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('fapi.bitunix.com/api/v1/futures/market/tickers') || url.includes('ticker/price')) {
        return new Response(JSON.stringify({ code: 0, price: '120', data: [{ symbol: 'BTCUSDT', lastPrice: '120' }] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('fapi.bitunix.com/api/v1/futures/market/depth')) {
        return new Response(JSON.stringify({ code: 0, data: { bids: [['119', '1']], asks: [['121', '1']] } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ ok: false }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }) as typeof fetch;

    env = makeEnv();
    userId = 'usr_pt06_user';
    await db
      .prepare(
        `INSERT INTO users (id, username, email, password_hash, role, ui_mode, risk_terms_accepted_at)
         VALUES (?, 'pt06_user', 'pt06_user@dollarino.test', 'x:y', 'user', 'pro', datetime('now'))`
      )
      .bind(userId)
      .run();
    await ensureUserDefaults(db, userId);
    await db
      .prepare(`UPDATE bot_configs SET trading_mode = 'PAPER', paper_balance = '10000', bot_state = 'STOPPED' WHERE user_id = ?`)
      .bind(userId)
      .run();

    authHeader = `Bearer ${await signJwt(
      { sub: userId, email: 'pt06_user@dollarino.test', role: 'user', tok_ver: 1, exp: Math.floor(Date.now() / 1000) + 3600 },
      env.SESSION_JWT_SECRET
    )}`;
  });

  afterAll(async () => {
    globalThis.fetch = realFetch;
    await mf.dispose();
  });

  beforeEach(() => {
    brokenRowEnabled = true;
    providersDown = false;
  });

  it('repairs an OHLC-order violation instead of passing it through, and reports exactly one repair', () => {
    const broken: Candle[] = [
      { timestamp: 1_700_000_000_000, open: 100, high: 98, low: 102, close: 101, volume: 10 },
      { timestamp: 1_700_000_900_000, open: 101, high: 103, low: 100, close: 102, volume: 10 },
    ];
    const { candles, dataQuality } = sanitizeCandlesOHLCWithReport(broken, {
      source: 'UNIT_TEST',
      requestedLimit: 2,
      timeframeMs: TF_MS,
    });

    expect(candles).toHaveLength(2);
    expect(dataQuality.repairedCount).toBe(1);
    expect(dataQuality.droppedCount).toBe(0);
    expect(dataQuality.receivedCount).toBe(2);
    expect(dataQuality.validCount).toBe(2);
    expect(dataQuality.invariant).toBe(INVARIANT);
    expect(dataQuality.source).toBe('UNIT_TEST');
    expect(dataQuality.violations[0]?.kind).toBe('OHLC_ORDER');
    expect(dataQuality.violations[0]?.action).toBe('REPAIRED');
    // The raw row is preserved in the report — the repair is auditable, not silent.
    expect(dataQuality.violations[0]?.raw).toMatchObject({ open: 100, high: 98, low: 102, close: 101 });
    assertInvariantHolds(candles);
  });

  it('drops non-positive / non-finite rows, merges duplicate timestamps and caps the violation list', () => {
    const mixed: Candle[] = [
      { timestamp: 1, open: 100, high: 101, low: 99, close: 100, volume: 1 },
      { timestamp: 2, open: 0, high: 101, low: 99, close: 100, volume: 1 },
      { timestamp: 3, open: Number.NaN, high: 101, low: 99, close: 100, volume: 1 },
      { timestamp: 4, open: 100, high: 101, low: 99, close: 100, volume: 1 },
      { timestamp: 4, open: 100, high: 105, low: 95, close: 100, volume: 1 },
      { timestamp: -5, open: 100, high: 101, low: 99, close: 100, volume: 1 },
      { timestamp: 6, open: 100, high: 101, low: 99, close: 100, volume: -9 },
    ];
    const { candles, dataQuality } = sanitizeCandlesOHLCWithReport(mixed, { source: 'UNIT_TEST', timeframeMs: TF_MS });

    // Dropped: open === 0, open === NaN, timestamp <= 0. (The duplicate and the negative-volume
    // bars are merged/repaired, never dropped.)
    expect(dataQuality.droppedCount).toBe(3);
    expect(dataQuality.duplicateCount).toBe(1);
    expect(candles.map((c) => c.timestamp)).toEqual([1, 4, 6]);
    // A negative volume is repaired to 0, not dropped — the bar itself is still a real bar.
    expect(candles.find((c) => c.timestamp === 6)?.volume).toBe(0);
    expect(dataQuality.violations.map((v) => v.kind)).toContain('NEGATIVE_VOLUME');
    expect(dataQuality.violations.map((v) => v.kind)).toContain('DUPLICATE_TIMESTAMP');
    expect(dataQuality.violations.length).toBeLessThanOrEqual(8);
    assertInvariantHolds(candles);
  });

  it('the legacy wrapper returns exactly the validated candles (same implementation, no drift)', () => {
    const broken: Candle[] = [{ timestamp: 1_700_000_000_000, open: 100, high: 98, low: 102, close: 101, volume: 10 }];
    const wrapped = sanitizeCandlesOHLC(broken);
    const reported = sanitizeCandlesOHLCWithReport(broken).candles;
    expect(wrapped).toEqual(reported);
    assertInvariantHolds(wrapped);
  });

  it('names the provider that actually answered, and reports the repair it had to make', async () => {
    const { candles, dataQuality } = await fetchPublicKlinesWithQuality('BTCUSDT', '15m', 40);
    expect(dataQuality.source).toBe('BITUNIX');
    expect(dataQuality.requestedLimit).toBe(40);
    expect(candles.length).toBeGreaterThan(5);
    // The mocked feed carries one broken OHLC row and one negative-volume row: both are repaired
    // and reported, so repairedCount counts CANDLES that changed (2), not violations (2).
    expect(dataQuality.repairedCount).toBe(2);
    const kinds = dataQuality.violations.map((v) => v.kind);
    expect(kinds).toContain('OHLC_ORDER');
    expect(kinds).toContain('NEGATIVE_VOLUME');
    // The Bitunix fetcher dedupes overlapping pagination batches before the boundary, so the
    // duplicated row never reaches it — asserted explicitly so the number is not mistaken for a bug.
    expect(dataQuality.duplicateCount).toBe(0);
    expect(dataQuality.droppedCount).toBe(0);
    // The raw offending values are preserved in the report: the repair is auditable, not silent.
    const ohlcViolation = dataQuality.violations.find((v) => v.kind === 'OHLC_ORDER');
    expect(ohlcViolation?.raw.high).toBeLessThan(ohlcViolation!.raw.low);
    expect(ohlcViolation?.action).toBe('REPAIRED');
    expect(typeof dataQuality.lastCandleOpen).toBe('boolean');
    expect(dataQuality.checkedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    assertInvariantHolds(candles);
  });

  it('fabricates nothing when every provider is down: source NONE and zero candles', async () => {
    providersDown = true;
    const { candles, dataQuality } = await fetchPublicKlinesWithQuality('BTCUSDT', '15m', 40);
    expect(dataQuality.source).toBe('NONE');
    expect(candles).toHaveLength(0);
    expect(dataQuality.validCount).toBe(0);
    expect(dataQuality.receivedCount).toBe(0);
  });

  it('the paper adapter exposes the same quality report as the shared fetcher', async () => {
    const adapter = new PaperExchangeAdapter(db, userId);
    const withQuality = await adapter.getKlinesWithQuality!('BTCUSDT', '15m', 40);
    expect(withQuality.dataQuality.source).toBe('BITUNIX');
    assertInvariantHolds(withQuality.candles);

    // The legacy getKlines() path must hand back ONLY validated candles — no broken row leaks.
    const plain = await adapter.getKlines('BTCUSDT', '15m', 40);
    expect(plain).toHaveLength(withQuality.candles.length);
    assertInvariantHolds(plain);
  });

  it('GET /api/trading/market/klines returns dataQuality with a real provider label and valid candles', async () => {
    const res = await worker.fetch(
      new Request('https://dollarino.test/api/trading/market/klines?symbol=BTCUSDT&timeframe=15m&limit=40', {
        headers: { Authorization: authHeader },
      }),
      env
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as Record<string, any>;
    expect(json.symbol).toBe('BTCUSDT');
    expect(Array.isArray(json.candles)).toBe(true);
    expect(json.dataQuality).toBeTruthy();
    expect(json.dataQuality.invariant).toBe(INVARIANT);
    expect(json.dataQuality.source).toBe('BITUNIX');
    expect(json.dataQuality.repairedCount).toBe(2);
    expect(json.dataQuality.violations[0]).toMatchObject({ kind: 'OHLC_ORDER', action: 'REPAIRED' });
    assertInvariantHolds(json.candles as Candle[]);
  });

  it('GET /api/trading/market/klines still rejects a bad timeframe and never invents candles when providers are down', async () => {
    const badTf = await worker.fetch(
      new Request('https://dollarino.test/api/trading/market/klines?symbol=BTCUSDT&timeframe=7m', {
        headers: { Authorization: authHeader },
      }),
      env
    );
    expect(badTf.status).toBe(400);

    providersDown = true;
    const down = await worker.fetch(
      new Request('https://dollarino.test/api/trading/market/klines?symbol=BTCUSDT&timeframe=15m&limit=40', {
        headers: { Authorization: authHeader },
      }),
      env
    );
    const downJson = (await down.json()) as Record<string, any>;
    // Either an honest 404, or a 200 whose dataQuality says NONE with zero candles — never fake bars.
    if (down.status === 200) {
      expect(downJson.candles ?? []).toHaveLength(0);
      expect(downJson.dataQuality?.source).toBe('NONE');
    } else {
      expect(down.status).toBe(404);
    }
  });
});
