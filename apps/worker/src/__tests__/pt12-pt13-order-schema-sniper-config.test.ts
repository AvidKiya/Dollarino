/**
 * PT-12 + PT-13 — unified order schema (MARKET/LIMIT, queue→fill) and atomic sniper config writes.
 *
 * PT-12 reported defect: LIMIT validation was weaker than the direct MARKET path. A fabricated
 * symbol (`NOTAREALCOINUSDT`) and a LONG with `TP2 < TP1` were accepted with HTTP 200 and queued
 * into `pending_orders`; the queue→fill path re-checked nothing.
 *
 * PT-13 reported defect: `POST /api/trading/sniper` with several invalid fields at once returned
 * 500/INTERNAL_ERROR (a NaN reached the D1 bind) instead of a per-field 4xx, and a refused update
 * could leave settings half-applied.
 *
 * Acceptance pinned here:
 *   - fake symbol, LONG TP2<TP1, SHORT mirrored, zero/negative/NaN prices -> 4xx BEFORE queueing,
 *     and NO pending row / reservation left behind;
 *   - a queued LIMIT carries `schema_version` + the symbol-tradability evidence;
 *   - at fill time the SAME schema re-runs: a market that already moved through the stored SL or
 *     TP1 cancels the order with a code instead of opening an instantly-stopped position;
 *   - sniper: per-field 422 list, atomic (nothing written), and a valid update stores exact values.
 *
 * PAPER mode only, bot STOPPED — no LIVE authorization is requested anywhere in this file.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ensureUserDefaults } from '../auth.js';
import { signJwt } from '../crypto.js';
import { reconcileOpenPositionsForUser } from '../engine/executor.js';
import { ORDER_SCHEMA_VERSION } from '../engine/order-schema.js';
import type { Env } from '../env.js';
import worker from '../index.js';
import { createTestMiniflare, type MiniflareInstance } from './helpers/miniflare';
import { splitSqlStatements } from './helpers/split-sql';

let mf: MiniflareInstance;
let rawDb: D1Database;
const realFetch = globalThis.fetch;

const MOCK_PRICES: Record<string, number> = { BTCUSDT: 85000, ETHUSDT: 2800 };
const TEST_JWT_SECRET = 'pt12-test-jwt-secret-key-min-32-chars-ok';

function buildMockEnv(db: D1Database): Env {
  return {
    DB: db,
    TRADING_BOT_DO: {
      idFromName: () => ({ toString: () => 'global-coordinator' } as DurableObjectId),
      get: () => ({ fetch: async () => new Response('{"ok":true}', { status: 200 }) }) as unknown as DurableObjectStub,
    } as unknown as DurableObjectNamespace,
    SESSION_JWT_SECRET: TEST_JWT_SECRET,
    MASTER_ENCRYPTION_KEY: 'test-master-key-32-chars-min-pt12-testing-key!',
    ALLOW_LIVE_TRADING: 'false',
    PUBLIC_WEB_URL: 'https://dollarino.test',
  };
}

describe('PT-12 unified order schema + PT-13 atomic sniper config', () => {
  let env: Env;
  let userId: string;
  let token: string;

  beforeAll(async () => {
    mf = createTestMiniflare({
      modules: true,
      script: 'export default { fetch() { return new Response("ok"); } }',
      d1Databases: { DB: 'dollarino-pt12-db' },
    });
    rawDb = await mf.getD1Database('DB');

    const here = path.dirname(fileURLToPath(import.meta.url));
    const migDir = path.resolve(here, '../../../../migrations');
    const files = fs.readdirSync(migDir).filter((f) => f.endsWith('.sql')).sort();
    for (const file of files) {
      const sql = fs.readFileSync(path.join(migDir, file), 'utf8');
      for (const stmt of splitSqlStatements(sql)) {
        await rawDb.prepare(stmt).run();
      }
    }

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.startsWith('http://127.0.0.1') || url.startsWith('http://localhost')) return realFetch(input, init);

      if (url.includes('fapi.bitunix.com/api/v1/futures/market/tickers')) {
        const u = new URL(url);
        const wanted = u.searchParams.get('symbols');
        // NOTE: the paper simulator answers ANY symbol with a price (MOCK ?? 100). That is exactly
        // why "the adapter returned a price" must not be treated as proof a symbol is tradable.
        const syms = wanted ? [wanted] : Object.keys(MOCK_PRICES);
        return new Response(
          JSON.stringify({
            code: 0,
            data: syms.map((sym) => ({
              symbol: sym,
              lastPrice: String(MOCK_PRICES[sym] ?? 100),
              open: String((MOCK_PRICES[sym] ?? 100) * 0.99),
              high: String((MOCK_PRICES[sym] ?? 100) * 1.01),
              low: String((MOCK_PRICES[sym] ?? 100) * 0.98),
              quoteVol: '5000000',
            })),
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('fapi.bitunix.com/api/v1/futures/market/trading_pairs')) {
        return new Response(
          JSON.stringify({
            code: 0,
            data: Object.keys(MOCK_PRICES).map((sym) => ({
              symbol: sym,
              base: sym.replace(/USDT$/, ''),
              quote: 'USDT',
              basePrecision: 4,
              quotePrecision: 2,
              minTradeVolume: '0.0001',
              maxLeverage: 125,
              status: 'ONLINE',
            })),
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('fapi.bitunix.com/api/v1/futures/market/depth')) {
        const u = new URL(url);
        const sym = u.searchParams.get('symbol') || 'BTCUSDT';
        const px = MOCK_PRICES[sym] ?? 100;
        return new Response(
          JSON.stringify({
            code: 0,
            data: {
              bids: [[String(px * 0.999), '1.2'], [String(px * 0.998), '2.5']],
              asks: [[String(px * 1.001), '1.1'], [String(px * 1.002), '2.2']],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('fapi.bitunix.com/api/v1/futures/market/kline')) {
        const u = new URL(url);
        const sym = u.searchParams.get('symbol') || 'BTCUSDT';
        const px = MOCK_PRICES[sym] ?? 100;
        const now = Date.now();
        return new Response(
          JSON.stringify({
            code: 0,
            data: Array.from({ length: 60 }, (_, idx) => ({
              time: now - (60 - idx) * 15 * 60_000,
              open: String(px * 0.999),
              high: String(px * 1.003),
              low: String(px * 0.997),
              close: String(px),
              baseVol: '1000',
            })),
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({ ok: false }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }) as typeof fetch;

    env = buildMockEnv(rawDb);
    userId = 'usr_pt12_user';
    await rawDb
      .prepare(
        `INSERT INTO users (id, username, email, password_hash, role, ui_mode, risk_terms_accepted_at, email_verified)
         VALUES (?, 'pt12_user', 'pt12_user@dollarino.test', 'x:y', 'user', 'pro', datetime('now'), 1)`
      )
      .bind(userId)
      .run();
    await ensureUserDefaults(rawDb, userId);
    await rawDb
      .prepare(
        `UPDATE bot_configs
         SET trading_mode = 'PAPER', paper_balance = '10000', custom_paper_balance = '10000',
             trading_mode_selected = 1, bot_state = 'STOPPED', direction_mode = 'BOTH',
             margin_pct = 10, trade_execution_mode = 'AUTO',
             risk_profile_json = ?
         WHERE user_id = ?`
      )
      .bind(JSON.stringify({ preset: 'balanced', riskTermsAcceptedAt: '2026-11-29T00:00:00Z' }), userId)
      .run();

    token = await signJwt(
      { sub: userId, email: 'pt12_user@dollarino.test', role: 'user', tok_ver: 1, exp: Math.floor(Date.now() / 1000) + 3600 },
      TEST_JWT_SECRET
    );
  });

  afterAll(async () => {
    globalThis.fetch = realFetch;
    await mf.dispose();
  });

  beforeEach(async () => {
    MOCK_PRICES.BTCUSDT = 85000;
    await rawDb.prepare(`DELETE FROM pending_orders WHERE user_id = ?`).bind(userId).run();
    await rawDb.prepare(`DELETE FROM trades WHERE user_id = ?`).bind(userId).run();
    await rawDb.prepare(`UPDATE bot_configs SET bot_state = 'STOPPED' WHERE user_id = ?`).bind(userId).run();
  });

  async function api(pathUrl: string, method = 'GET', body?: unknown) {
    const res = await worker.fetch(
      new Request(`https://dollarino.test${pathUrl}`, {
        method,
        headers: { Authorization: `Bearer ${token}`, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      }),
      env
    );
    return { status: res.status, json: (await res.json()) as Record<string, any> };
  }

  async function pendingCount() {
    const row = await rawDb.prepare(`SELECT COUNT(*) as c FROM pending_orders WHERE user_id = ?`).bind(userId).first<{ c: number }>();
    return Number(row?.c ?? 0);
  }

  async function queueLimit(overrides: Record<string, unknown> = {}) {
    return api('/api/trading/orders/manual', 'POST', {
      symbol: 'BTCUSDT',
      direction: 'LONG',
      orderType: 'LIMIT',
      marketType: 'FUTURES',
      leverage: 5,
      marginPct: 10,
      limitPrice: '80000',
      stopLoss: '76000',
      tp1: '88000',
      ...overrides,
    });
  }

  it('PT-12: a fabricated symbol is refused even though the paper simulator prices it, and nothing is queued', async () => {
    const res = await queueLimit({ symbol: 'NOTAREALCOINUSDT', limitPrice: '1', stopLoss: '0.9', tp1: '1.1' });
    expect(res.status).toBe(400);
    expect(res.json.ok).toBe(false);
    expect(res.json.code).toBe('SYMBOL_NOT_TRADABLE');
    expect(res.json.symbolEvidence?.adapterPriceOnly).toBe(true); // priced by the simulator, absent from every real universe
    expect(res.json.schemaVersion).toBe(ORDER_SCHEMA_VERSION);
    expect(await pendingCount()).toBe(0);
  });

  it('PT-12: LONG with TP2<TP1 and its SHORT mirror are refused before queueing', async () => {
    const longBad = await queueLimit({ tp2: '87000' }); // TP1=88000 -> TP2 below TP1 on a LONG
    expect(longBad.status).toBe(400);
    expect(longBad.json.code).toBe('TP_ORDERING');
    expect(Array.isArray(longBad.json.violations)).toBe(true);
    expect(longBad.json.violations[0]?.field).toBe('tp2');

    const shortBad = await queueLimit({ direction: 'SHORT', limitPrice: '90000', stopLoss: '94000', tp1: '86000', tp2: '87000' });
    expect(shortBad.status).toBe(400);
    expect(shortBad.json.code).toBe('TP_ORDERING');

    // The original defect pair from the report (LONG TP2<TP1 accepted) must stay refused...
    expect(await pendingCount()).toBe(0);
    // ...while the report's VALID case (0.7x ref with SL 0.6x / TP1 0.8x) still queues.
    MOCK_PRICES.BTCUSDT = 100000;
    const ok = await queueLimit({ limitPrice: '70000', stopLoss: '60000', tp1: '80000' });
    MOCK_PRICES.BTCUSDT = 85000;
    expect(ok.status).toBe(200);
    expect(ok.json.pendingOrderId).toBeTruthy();
  });

  it('PT-12: zero / negative / NaN prices are refused with field-level violations, no reservation left behind', async () => {
    const zero = await queueLimit({ limitPrice: '0' });
    expect(zero.status).toBe(400);
    expect(zero.json.code).toBe('PRICE_NOT_POSITIVE');

    const negSl = await queueLimit({ stopLoss: '-5' });
    expect(negSl.status).toBe(400);
    expect(negSl.json.violations?.[0]?.field).toBe('stopLoss');

    const nanTp = await queueLimit({ tp1: 'abc' });
    expect(nanTp.status).toBe(400);
    expect(nanTp.json.violations?.[0]?.code).toBe('PRICE_NOT_FINITE');

    const crossed = await queueLimit({ stopLoss: '84000' }); // SL above entry (but below TP1) on a LONG
    expect(crossed.status).toBe(400);
    expect(crossed.json.code).toBe('SL_ON_WRONG_SIDE');

    // SL at/above TP1 is caught by the direction-independent crossing rule first.
    const slOverTp = await queueLimit({ stopLoss: '89000' });
    expect(slOverTp.status).toBe(400);
    expect(slOverTp.json.code).toBe('SL_CROSSES_TP1');

    expect(await pendingCount()).toBe(0);
    const reserved = await rawDb
      .prepare(`SELECT COUNT(*) as c FROM trades WHERE user_id = ? AND status = 'OPEN'`)
      .bind(userId)
      .first<{ c: number }>();
    expect(Number(reserved?.c ?? 0)).toBe(0);
  });

  it('PT-12: a queued LIMIT records the schema version and the symbol-tradability evidence', async () => {
    const ok = await queueLimit();
    expect(ok.status).toBe(200);
    const row = await rawDb
      .prepare(`SELECT schema_version, validation_report_json FROM pending_orders WHERE id = ?`)
      .bind(String(ok.json.pendingOrderId))
      .first<{ schema_version: string | null; validation_report_json: string | null }>();
    expect(row?.schema_version).toBe(ORDER_SCHEMA_VERSION);
    const report = JSON.parse(String(row?.validation_report_json || '{}')) as Record<string, any>;
    expect(report.schemaVersion).toBe(ORDER_SCHEMA_VERSION);
    expect(report.symbolEvidence?.foundInMarketUniverse).toBe(true);
    expect(Number(report.referencePrice)).toBe(80000);
  });

  it('PT-12 queue→fill: a market already through the stored SL cancels the order instead of filling it', async () => {
    const ok = await queueLimit(); // LONG @80000, SL 76000, TP1 88000
    expect(ok.status).toBe(200);
    const id = String(ok.json.pendingOrderId);

    MOCK_PRICES.BTCUSDT = 75000; // touched the target (<=80000) BUT already below SL 76000
    const processed = await reconcileOpenPositionsForUser(env, userId);
    expect(processed).toBeGreaterThanOrEqual(1);

    const row = await rawDb.prepare(`SELECT status FROM pending_orders WHERE id = ?`).bind(id).first<{ status: string }>();
    expect(row?.status).toBe('CANCELLED');
    const openTrades = await rawDb.prepare(`SELECT COUNT(*) as c FROM trades WHERE user_id = ? AND status = 'OPEN'`).bind(userId).first<{ c: number }>();
    expect(Number(openTrades?.c ?? 0)).toBe(0);

    const audit = await rawDb.prepare(`SELECT message FROM audit_logs WHERE user_id = ? ORDER BY rowid DESC LIMIT 8`).bind(userId).all<{ message: string }>();
    expect(audit.results.some((r) => r.message.includes('STALE_PRICE_BEYOND_STOP'))).toBe(true);
  });

  it('PT-12 queue→fill: a legacy row (schema_version NULL) is re-validated with the SAME schema and still fills when healthy', async () => {
    const ok = await queueLimit();
    const id = String(ok.json.pendingOrderId);
    // Simulate a row written before the unified schema existed.
    await rawDb.prepare(`UPDATE pending_orders SET schema_version = NULL WHERE id = ?`).bind(id).run();

    MOCK_PRICES.BTCUSDT = 79500;
    const processed = await reconcileOpenPositionsForUser(env, userId);
    expect(processed).toBeGreaterThanOrEqual(1);
    const row = await rawDb.prepare(`SELECT status FROM pending_orders WHERE id = ?`).bind(id).first<{ status: string }>();
    expect(row?.status).toBe('FILLED');
  });

  it('PT-12 queue→fill boundary: a fill price exactly AT the stored SL cancels instead of opening a dead position', async () => {
    const ok = await queueLimit(); // LONG @80000, SL 76000
    const id = String(ok.json.pendingOrderId);
    MOCK_PRICES.BTCUSDT = 76000; // touched the target AND sits exactly on the stop
    await reconcileOpenPositionsForUser(env, userId);
    const row = await rawDb.prepare(`SELECT status FROM pending_orders WHERE id = ?`).bind(id).first<{ status: string }>();
    expect(row?.status).toBe('CANCELLED');
    const openTrades = await rawDb.prepare(`SELECT COUNT(*) as c FROM trades WHERE user_id = ? AND status = 'OPEN'`).bind(userId).first<{ c: number }>();
    expect(Number(openTrades?.c ?? 0)).toBe(0);
    const audit = await rawDb.prepare(`SELECT message FROM audit_logs WHERE user_id = ? ORDER BY rowid DESC LIMIT 8`).bind(userId).all<{ message: string }>();
    expect(audit.results.some((r) => r.message.includes('STALE_PRICE_BEYOND_STOP'))).toBe(true);
  });

  it('PT-12 queue→fill: a healthy touch still fills and opens the trade (gate does not over-block)', async () => {
    const ok = await queueLimit();
    const id = String(ok.json.pendingOrderId);
    MOCK_PRICES.BTCUSDT = 79500; // below the 80000 target, above SL 76000, below TP1 88000
    const processed = await reconcileOpenPositionsForUser(env, userId);
    expect(processed).toBeGreaterThanOrEqual(1);
    const row = await rawDb.prepare(`SELECT status FROM pending_orders WHERE id = ?`).bind(id).first<{ status: string }>();
    expect(row?.status).toBe('FILLED');
    const trade = await rawDb.prepare(`SELECT status, direction FROM trades WHERE user_id = ? ORDER BY rowid DESC LIMIT 1`).bind(userId).first<{ status: string; direction: string }>();
    expect(trade?.status).toBe('OPEN');
    expect(trade?.direction).toBe('LONG');
  });

  it('PT-12: TP/SL edits on an open position reuse the schema (SL may trail to break-even, but never cross TP1)', async () => {
    const ok = await queueLimit();
    MOCK_PRICES.BTCUSDT = 79500;
    await reconcileOpenPositionsForUser(env, userId);
    MOCK_PRICES.BTCUSDT = 85000;
    const trade = await rawDb.prepare(`SELECT id FROM trades WHERE user_id = ? AND status = 'OPEN' LIMIT 1`).bind(userId).first<{ id: string }>();
    expect(trade?.id).toBeTruthy();
    void ok;

    const crossed = await api(`/api/trading/positions/${trade!.id}/tpsl`, 'PATCH', { stopLoss: '89000', tp1: '88000' });
    expect(crossed.status).toBe(400);
    expect(crossed.json.code).toBe('SL_CROSSES_TP1');

    const breakeven = await api(`/api/trading/positions/${trade!.id}/tpsl`, 'PATCH', { stopLoss: '80500', tp1: '88000', tp2: null, tp3: null });
    expect(breakeven.status).toBe(200);

    const badOrder = await api(`/api/trading/positions/${trade!.id}/tpsl`, 'PATCH', { stopLoss: '76000', tp1: '88000', tp2: '87000' });
    expect(badOrder.status).toBe(400);
    expect(badOrder.json.code).toBe('TP_ORDERING');
  });

  it('PT-13: the report payload is refused with per-field 422 and NOTHING is written (atomic)', async () => {
    const before = await rawDb.prepare(`SELECT * FROM bot_configs WHERE user_id = ?`).bind(userId).first<Record<string, any>>();

    const res = await api('/api/trading/sniper', 'POST', {
      enabled: false,
      autoExecute: false,
      budgetUsd: -5,
      minSafetyScore: 999,
      maxTaxPct: 'NaN',
      networks: ['FAKE'],
    });
    expect(res.status).toBe(422); // never 500
    expect(res.json.code).toBe('SNIPER_CONFIG_INVALID');
    const fields = ((res.json.fieldErrors ?? []) as Array<{ field: string; code: string }>).map((e) => `${e.field}:${e.code}`);
    expect(fields).toContain('budgetUsd:OUT_OF_RANGE');
    expect(fields).toContain('minSafetyScore:OUT_OF_RANGE');
    expect(fields).toContain('maxTaxPct:NOT_FINITE');
    expect(fields).toContain('networks:NETWORKS_UNSUPPORTED');
    expect(JSON.stringify(res.json)).not.toMatch(/stack|secret|Bearer/i);

    const after = await rawDb.prepare(`SELECT * FROM bot_configs WHERE user_id = ?`).bind(userId).first<Record<string, any>>();
    for (const col of [
      'sniper_enabled',
      'sniper_budget_usd',
      'sniper_min_safety_score',
      'sniper_max_tax_pct',
      'sniper_networks_json',
      'sniper_auto_execute',
    ]) {
      expect(after?.[col]).toBe(before?.[col]);
    }
  });

  it('PT-13: single invalid fields are refused individually; a valid payload stores exact values', async () => {
    const lone = await api('/api/trading/sniper', 'POST', { maxTaxPct: 'NaN' });
    expect(lone.status).toBe(422);
    expect((lone.json.fieldErrors as Array<{ field: string }>).map((e) => e.field)).toEqual(['maxTaxPct']);

    const badBool = await api('/api/trading/sniper', 'POST', { enabled: 'maybe' });
    expect(badBool.status).toBe(422);
    expect((badBool.json.fieldErrors as Array<{ field: string; code: string }>)[0]).toMatchObject({ field: 'enabled', code: 'NOT_BOOLEAN' });

    const good = await api('/api/trading/sniper', 'POST', {
      enabled: false,
      autoExecute: false,
      budgetUsd: 50,
      minSafetyScore: 80,
      maxTaxPct: 7.5,
      tpPct: 40,
      slPct: 12,
      networks: ['solana'],
    });
    expect(good.status).toBe(200);
    expect(good.json.settings?.budgetUsd).toBe(50);
    expect(good.json.settings?.maxTaxPct).toBe(7.5);

    const row = await rawDb
      .prepare(`SELECT sniper_budget_usd, sniper_min_safety_score, sniper_max_tax_pct, sniper_networks_json, sniper_enabled FROM bot_configs WHERE user_id = ?`)
      .bind(userId)
      .first<Record<string, any>>();
    expect(Number(row?.sniper_budget_usd)).toBe(50);
    expect(Number(row?.sniper_min_safety_score)).toBe(80);
    expect(Number(row?.sniper_max_tax_pct)).toBe(7.5);
    expect(JSON.parse(String(row?.sniper_networks_json))).toEqual(['solana']);
    expect(Number(row?.sniper_enabled)).toBe(0);
  });
});
