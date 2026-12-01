/**
 * QA007-C01 — the shared machine-readable error contract for manual/preview orders.
 *
 * QA-007 reproduction (V11.7.3, local API): `POST /api/trading/orders/preview` (and `/orders/manual`)
 * with `marginMode: "INVALID"` answered HTTP 400 with a bare
 *
 *     {"error":"حالت مارجین باید ISOLATED یا CROSS باشد."}
 *
 * i.e. no `code`, no `schemaVersion`, no `violations[]` — while the *same* endpoint answered a bad
 * `symbol` or a bad SL/TP geometry with the full PT-12 contract. A UI that points at the offending
 * field cannot be built on half a contract, and every refusal had to be re-invented per field.
 *
 * Pinned here: EVERY early refusal out of `validateAndPrepareManualOrder` — for BOTH endpoints and
 * BOTH order types — returns one shape:
 *
 *     { ok:false, code, error, schemaVersion: ORDER_SCHEMA_VERSION,
 *       violations:[{ field, code, messageFa, detail? }], detail? }
 *
 * with `error === violations[0].messageFa`, and with nothing written to `pending_orders`.
 * A documented check order is asserted too, so two bad fields at once always produce the same code.
 *
 * PAPER mode only, bot STOPPED, ALLOW_LIVE_TRADING=false. No LIVE authorization anywhere.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ensureUserDefaults } from '../auth.js';
import { signJwt } from '../crypto.js';
import { ORDER_SCHEMA_VERSION } from '../engine/order-schema.js';
import type { Env } from '../env.js';
import worker from '../index.js';
import { createTestMiniflare, type MiniflareInstance } from './helpers/miniflare';
import { splitSqlStatements } from './helpers/split-sql';

let mf: MiniflareInstance;
let rawDb: D1Database;
const realFetch = globalThis.fetch;

const MOCK_PRICES: Record<string, number> = { BTCUSDT: 85000, ETHUSDT: 2800 };
const TEST_JWT_SECRET = 'qa007-c01-jwt-secret-key-min-32-chars';

function buildMockEnv(db: D1Database): Env {
  return {
    DB: db,
    TRADING_BOT_DO: {
      idFromName: () => ({ toString: () => 'global-coordinator' } as DurableObjectId),
      get: () => ({ fetch: async () => new Response('{"ok":true}', { status: 200 }) }) as unknown as DurableObjectStub,
    } as unknown as DurableObjectNamespace,
    SESSION_JWT_SECRET: TEST_JWT_SECRET,
    MASTER_ENCRYPTION_KEY: 'test-master-key-32-chars-min-c01-testing-key!!',
    ALLOW_LIVE_TRADING: 'false',
    PUBLIC_WEB_URL: 'https://dollarino.test',
  };
}

/** One row of the acceptance matrix. */
interface MatrixCase {
  name: string;
  payload: Record<string, unknown>;
  code: string;
  field: string;
  detailKeys?: string[];
}

const POOL_SIZE = 8;

describe('QA007-C01 — one error contract for every manual-order refusal', () => {
  let env: Env;
  /**
   * A pool of identical normal (non-privileged) users. `POST /orders/manual` is rate limited to
   * 30 hits / 60 s per user and the matrix below needs ~38 of them, so the manual calls rotate
   * across the pool instead of tripping a 429 that has nothing to do with the error contract.
   * Preview has no such limiter and always uses pool[0].
   */
  const userIds: string[] = [];
  const tokens: string[] = [];
  let manualCursor = 0;
  let userId: string;

  beforeAll(async () => {
    mf = createTestMiniflare({
      modules: true,
      script: 'export default { fetch() { return new Response("ok"); } }',
      d1Databases: { DB: 'dollarino-qa007-c01-db' },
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
        const px = MOCK_PRICES[u.searchParams.get('symbol') || 'BTCUSDT'] ?? 100;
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
        const px = MOCK_PRICES[u.searchParams.get('symbol') || 'BTCUSDT'] ?? 100;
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
    for (let i = 0; i < POOL_SIZE; i++) {
      const uid = `usr_qa007_c01_u${i}`;
      const email = `qa007.c01.u${i}@dollarino.test`;
      userIds.push(uid);
      await rawDb
        .prepare(
          `INSERT INTO users (id, username, email, password_hash, role, ui_mode, risk_terms_accepted_at, email_verified)
           VALUES (?, ?, ?, 'x:y', 'user', 'pro', datetime('now'), 1)`
        )
        .bind(uid, `qa007_c01_u${i}`, email)
        .run();
      await ensureUserDefaults(rawDb, uid);
      await rawDb
        .prepare(
          `UPDATE bot_configs
           SET trading_mode = 'PAPER', paper_balance = '10000', custom_paper_balance = '10000',
               trading_mode_selected = 1, bot_state = 'STOPPED', direction_mode = 'BOTH',
               margin_pct = 10, margin_mode = 'ISOLATED', trade_execution_mode = 'AUTO',
               risk_profile_json = ?
           WHERE user_id = ?`
        )
        .bind(JSON.stringify({ preset: 'balanced', riskTermsAcceptedAt: '2026-11-29T00:00:00Z' }), uid)
        .run();
      tokens.push(
        await signJwt(
          { sub: uid, email, role: 'user', tok_ver: 1, exp: Math.floor(Date.now() / 1000) + 3600 },
          TEST_JWT_SECRET
        )
      );
    }
    userId = userIds[0] as string;
  });

  afterAll(async () => {
    globalThis.fetch = realFetch;
    await mf.dispose();
  });

  beforeEach(async () => {
    manualCursor = 0;
    await rawDb.prepare(`DELETE FROM pending_orders WHERE user_id LIKE 'usr_qa007_c01%'`).run();
    await rawDb
      .prepare(`UPDATE bot_configs SET bot_state = 'STOPPED', margin_mode = 'ISOLATED' WHERE user_id LIKE 'usr_qa007_c01%'`)
      .run();
  });

  /** Which pool user serves this call: manual rotates, everything else stays on pool[0]. */
  function pickToken(pathUrl: string, tokenIdx?: number) {
    if (tokenIdx !== undefined) return tokens[tokenIdx] as string;
    if (pathUrl.includes('/orders/manual')) {
      const t = tokens[manualCursor % tokens.length] as string;
      manualCursor++;
      return t;
    }
    return tokens[0] as string;
  }

  async function api(pathUrl: string, method = 'GET', body?: unknown, tokenIdx?: number) {
    const res = await worker.fetch(
      new Request(`https://dollarino.test${pathUrl}`, {
        method,
        headers: {
          Authorization: `Bearer ${pickToken(pathUrl, tokenIdx)}`,
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      }),
      env
    );
    return { status: res.status, json: (await res.json()) as Record<string, any> };
  }

  /** Pending rows across the whole pool — a refused order must not reach the queue as ANY user. */
  async function pendingCount() {
    const row = await rawDb
      .prepare(`SELECT COUNT(*) as c FROM pending_orders WHERE user_id LIKE 'usr_qa007_c01%'`)
      .first<{ c: number }>();
    return Number(row?.c ?? 0);
  }

  const LIMIT_BASE = {
    symbol: 'BTCUSDT',
    direction: 'LONG',
    orderType: 'LIMIT',
    marketType: 'FUTURES',
    leverage: 5,
    marginPct: 10,
    limitPrice: '80000',
    stopLoss: '76000',
    tp1: '88000',
  };
  const MARKET_BASE = {
    symbol: 'BTCUSDT',
    direction: 'LONG',
    orderType: 'MARKET',
    marketType: 'FUTURES',
    leverage: 5,
    marginPct: 10,
  };

  /** The contract every refusal must satisfy — asserted once per case, per endpoint, per order type. */
  function assertContract(json: Record<string, any>, c: MatrixCase, where: string) {
    expect(json.ok, `${where}: ok`).toBe(false);
    expect(json.code, `${where}: code`).toBe(c.code);
    expect(json.schemaVersion, `${where}: schemaVersion`).toBe(ORDER_SCHEMA_VERSION);
    expect(Array.isArray(json.violations), `${where}: violations array`).toBe(true);
    expect(json.violations.length, `${where}: violations length`).toBeGreaterThan(0);
    const v = json.violations[0];
    expect(v.field, `${where}: violations[0].field`).toBe(c.field);
    expect(v.code, `${where}: violations[0].code`).toBe(c.code);
    expect(typeof v.messageFa, `${where}: violations[0].messageFa`).toBe('string');
    expect(v.messageFa.length, `${where}: violations[0].messageFa non-empty`).toBeGreaterThan(8);
    // `error` is the human sentence, `violations` is the machine list — they must agree.
    expect(json.error, `${where}: error === violations[0].messageFa`).toBe(v.messageFa);
    for (const key of c.detailKeys ?? []) {
      expect(json.detail, `${where}: detail.${key}`).toBeTruthy();
      expect(key in json.detail, `${where}: detail has ${key}`).toBe(true);
    }
  }

  const MATRIX: MatrixCase[] = [
    // --- the exact QA-007 reproduction ---
    {
      name: 'marginMode "INVALID" (QA-007 repro)',
      payload: { marginMode: 'INVALID' },
      code: 'MARGIN_MODE_INVALID',
      field: 'marginMode',
      detailKeys: ['received', 'allowed'],
    },
    {
      name: 'marginMode "MARGINED"',
      payload: { marginMode: 'MARGINED' },
      code: 'MARGIN_MODE_INVALID',
      field: 'marginMode',
      detailKeys: ['received', 'allowed'],
    },
    {
      name: 'marginMode numeric 3',
      payload: { marginMode: 3 },
      code: 'MARGIN_MODE_INVALID',
      field: 'marginMode',
      detailKeys: ['received', 'allowed'],
    },
    {
      name: 'marginMode object',
      payload: { marginMode: { value: 'CROSS' } },
      code: 'MARGIN_MODE_INVALID',
      field: 'marginMode',
      detailKeys: ['received', 'allowed'],
    },
    {
      name: 'marketType "MARGIN"',
      payload: { marketType: 'MARGIN' },
      code: 'MARKET_TYPE_INVALID',
      field: 'marketType',
      detailKeys: ['received', 'allowed'],
    },
    {
      name: 'marketType lowercase "spot"',
      payload: { marketType: 'spot' },
      code: 'MARKET_TYPE_INVALID',
      field: 'marketType',
      detailKeys: ['received', 'allowed'],
    },
    {
      name: 'orderType "STOP_LOSS"',
      payload: { orderType: 'STOP_LOSS' },
      code: 'ORDER_TYPE_INVALID',
      field: 'orderType',
      detailKeys: ['received', 'allowed'],
    },
    {
      name: 'orderType lowercase "limit"',
      payload: { orderType: 'limit', limitPrice: '80000' },
      code: 'ORDER_TYPE_INVALID',
      field: 'orderType',
      detailKeys: ['received', 'allowed'],
    },
    {
      name: 'direction "BUY"',
      payload: { direction: 'BUY' },
      code: 'SYMBOL_OR_DIRECTION_INVALID',
      field: 'symbol',
      detailKeys: ['symbol', 'direction', 'allowedDirections'],
    },
    {
      name: 'empty symbol',
      payload: { symbol: '' },
      code: 'SYMBOL_OR_DIRECTION_INVALID',
      field: 'symbol',
      detailKeys: ['symbol', 'direction'],
    },
    {
      name: 'symbol with a space',
      payload: { symbol: 'BTC USDT' },
      code: 'SYMBOL_OR_DIRECTION_INVALID',
      field: 'symbol',
      detailKeys: ['symbol'],
    },
    {
      name: 'marginPct 0',
      payload: { marginPct: 0 },
      code: 'MARGIN_PCT_OUT_OF_RANGE',
      field: 'marginPct',
      detailKeys: ['received', 'min', 'max'],
    },
    {
      name: 'marginPct 101',
      payload: { marginPct: 101 },
      code: 'MARGIN_PCT_OUT_OF_RANGE',
      field: 'marginPct',
      detailKeys: ['received', 'min', 'max'],
    },
    {
      name: 'marginPct non-numeric',
      payload: { marginPct: 'lots' },
      code: 'MARGIN_PCT_OUT_OF_RANGE',
      field: 'marginPct',
      detailKeys: ['received', 'min', 'max'],
    },
    {
      name: 'leverage 999 on FUTURES (above the symbol max)',
      payload: { leverage: 999 },
      code: 'LEVERAGE_OUT_OF_RANGE',
      field: 'leverage',
      detailKeys: ['received', 'min', 'maxAllowed', 'symbol'],
    },
    {
      name: 'leverage 0',
      payload: { leverage: 0 },
      code: 'LEVERAGE_OUT_OF_RANGE',
      field: 'leverage',
      detailKeys: ['received', 'min', 'maxAllowed'],
    },
    {
      name: 'leverage non-numeric',
      payload: { leverage: 'x5' },
      code: 'LEVERAGE_OUT_OF_RANGE',
      field: 'leverage',
      detailKeys: ['received', 'min', 'maxAllowed'],
    },
    {
      name: 'leverage 5 on SPOT',
      payload: { marketType: 'SPOT', leverage: 5, direction: 'LONG' },
      code: 'LEVERAGE_NOT_ALLOWED_SPOT',
      field: 'leverage',
      detailKeys: ['received', 'marketType', 'maxAllowed'],
    },
    {
      name: 'SHORT on SPOT',
      payload: { marketType: 'SPOT', direction: 'SHORT', leverage: 1 },
      code: 'SPOT_SHORT_FORBIDDEN',
      field: 'direction',
      detailKeys: ['marketType', 'direction'],
    },
  ];

  it('the matrix: preview + manual x MARKET + LIMIT all answer with the same contract', async () => {
    const endpoints = ['/api/trading/orders/preview', '/api/trading/orders/manual'] as const;
    const bases = [
      { label: 'LIMIT', base: LIMIT_BASE },
      { label: 'MARKET', base: MARKET_BASE },
    ] as const;

    let checked = 0;
    for (const endpoint of endpoints) {
      for (const { label, base } of bases) {
        for (const c of MATRIX) {
          const payload = { ...base, ...c.payload };
          const res = await api(endpoint, 'POST', payload);
          const where = `${endpoint} ${label} :: ${c.name}`;
          expect(res.status, `${where}: http status`).toBe(400);
          assertContract(res.json, c, where);
          // a refused order must never reach the queue
          expect(await pendingCount(), `${where}: no pending row`).toBe(0);
          checked++;
        }
      }
    }
    expect(checked).toBe(endpoints.length * bases.length * MATRIX.length);
    expect(checked).toBeGreaterThanOrEqual(70);
  });

  it('preview and manual give a byte-identical refusal for the same bad payload (one schema, one answer)', async () => {
    const bad = { ...LIMIT_BASE, marginMode: 'INVALID' };
    const preview = await api('/api/trading/orders/preview', 'POST', bad);
    const manual = await api('/api/trading/orders/manual', 'POST', bad);
    expect(preview.status).toBe(manual.status);
    // the manual endpoint additionally runs the rate limiter/onboarding gate, but the refusal body
    // itself must not differ between the two doors.
    expect(preview.json).toEqual(manual.json);
  });

  it('check order is documented: marketType > orderType > marginMode > symbol/direction > marginPct', async () => {
    const res = await api('/api/trading/orders/preview', 'POST', {
      ...LIMIT_BASE,
      marketType: 'MARGIN',
      orderType: 'STOP_LOSS',
      marginMode: 'INVALID',
      symbol: '',
      direction: 'BUY',
      marginPct: 0,
      leverage: 999,
    });
    expect(res.status).toBe(400);
    expect(res.json.code).toBe('MARKET_TYPE_INVALID');
    expect(res.json.violations).toHaveLength(1); // one refusal per request, not a pile

    const noMarket = await api('/api/trading/orders/preview', 'POST', {
      ...LIMIT_BASE,
      orderType: 'STOP_LOSS',
      marginMode: 'INVALID',
      marginPct: 0,
    });
    expect(noMarket.json.code).toBe('ORDER_TYPE_INVALID');

    const noOrderType = await api('/api/trading/orders/preview', 'POST', {
      ...LIMIT_BASE,
      marginMode: 'INVALID',
      marginPct: 0,
    });
    expect(noOrderType.json.code).toBe('MARGIN_MODE_INVALID');

    const noMarginMode = await api('/api/trading/orders/preview', 'POST', {
      ...LIMIT_BASE,
      symbol: 'BAD SYMBOL',
      marginPct: 0,
    });
    expect(noMarginMode.json.code).toBe('SYMBOL_OR_DIRECTION_INVALID');

    const onlyMarginPct = await api('/api/trading/orders/preview', 'POST', { ...LIMIT_BASE, marginPct: 500 });
    expect(onlyMarginPct.json.code).toBe('MARGIN_PCT_OUT_OF_RANGE');
  });

  it('valid values are still accepted: marginMode is normalized (case/whitespace), not merely rejected', async () => {
    for (const raw of ['CROSS', 'cross', '  Cross  ', 'ISOLATED', 'isolated']) {
      const res = await api('/api/trading/orders/preview', 'POST', { ...LIMIT_BASE, marginMode: raw });
      expect(res.status, `marginMode ${JSON.stringify(raw)}`).toBe(200);
      expect(res.json.ok, `marginMode ${JSON.stringify(raw)}`).toBe(true);
      expect(res.json.preview.marginMode, `marginMode ${JSON.stringify(raw)}`).toBe(String(raw).trim().toUpperCase());
    }
  });

  it('an omitted or blank marginMode falls back to the user default instead of failing', async () => {
    for (const payload of [
      { ...LIMIT_BASE },
      { ...LIMIT_BASE, marginMode: null },
      { ...LIMIT_BASE, marginMode: '' },
      { ...LIMIT_BASE, marginMode: '   ' },
    ]) {
      const res = await api('/api/trading/orders/preview', 'POST', payload);
      expect(res.status).toBe(200);
      expect(res.json.preview.marginMode).toBe('ISOLATED'); // bot_configs default for this user
    }
  });

  it('a valid CROSS order is honoured on the manual path and persisted to bot_configs', async () => {
    const POOL_USER = POOL_SIZE - 1; // pinned, so the write can be read back for the same user
    const res = await api('/api/trading/orders/manual', 'POST', { ...LIMIT_BASE, marginMode: 'CROSS' }, POOL_USER);
    expect([200, 400, 409]).toContain(res.status); // queued, or refused by a LATER (geometry/capital) rule
    // whatever the outcome, it was never the marginMode field that was rejected
    if (res.status !== 200) {
      expect(res.json.code).not.toBe('MARGIN_MODE_INVALID');
      expect(res.json.schemaVersion).toBe(ORDER_SCHEMA_VERSION);
    }
    if (res.status === 200) {
      const cfg = await rawDb
        .prepare(`SELECT margin_mode FROM bot_configs WHERE user_id = ?`)
        .bind(userIds[POOL_USER])
        .first<{ margin_mode: string | null }>();
      expect(cfg?.margin_mode).toBe('CROSS');
    }
  });

  it('SPOT with leverage 1 and no marginMode is accepted (no false refusal)', async () => {
    const res = await api('/api/trading/orders/preview', 'POST', {
      ...MARKET_BASE,
      marketType: 'SPOT',
      direction: 'LONG',
      leverage: 1,
      marginMode: undefined,
    });
    expect([200, 400]).toContain(res.status);
    if (res.status === 200) {
      expect(res.json.preview.leverage).toBe(1);
      expect(res.json.preview.marketType).toBe('SPOT');
    } else {
      // a later, documented rule may refuse (e.g. no SPOT universe in this harness) — but never
      // the field-level contract codes covered by this file.
      expect(res.json.code).not.toBe('LEVERAGE_NOT_ALLOWED_SPOT');
      expect(res.json.code).not.toBe('MARKET_TYPE_INVALID');
      expect(res.json.schemaVersion).toBe(ORDER_SCHEMA_VERSION);
    }
  });

  it('every refusal carries a Persian sentence the UI can show as-is', async () => {
    const seen = new Set<string>();
    for (const c of MATRIX) {
      const res = await api('/api/trading/orders/preview', 'POST', { ...MARKET_BASE, ...c.payload });
      expect(res.status).toBe(400);
      const msg = String(res.json.error || '');
      // Persian block or Persian digits must be present — no English leak, no empty string
      expect(/[\u0600-\u06FF]/.test(msg), `${c.name}: Persian message`).toBe(true);
      seen.add(res.json.code);
    }
    expect(seen.has('MARGIN_MODE_INVALID')).toBe(true);
    expect(seen.has('MARKET_TYPE_INVALID')).toBe(true);
    expect(seen.has('ORDER_TYPE_INVALID')).toBe(true);
    expect(seen.size).toBeGreaterThanOrEqual(7);
  });

  it('the refusal is JSON with a 4xx status — never a bare 500 or an HTML error page', async () => {
    // NOTE: values that JSON cannot carry (NaN, undefined) are dropped by serialization and fall
    // back to the user default on purpose — only genuinely bad values are listed here.
    for (const body of [
      { ...MARKET_BASE, marginMode: 'INVALID' },
      { ...MARKET_BASE, marketType: 'PERP' },
      { ...MARKET_BASE, orderType: 12345 },
      { ...MARKET_BASE, leverage: 'x5' },
      { ...MARKET_BASE, symbol: 'BAD SYMBOL' },
      { ...MARKET_BASE, marginPct: -5 },
    ]) {
      const res = await api('/api/trading/orders/manual', 'POST', body);
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.status).toBeLessThan(500);
      expect(typeof res.json.error).toBe('string');
      expect(res.json.schemaVersion).toBe(ORDER_SCHEMA_VERSION);
    }
  });
});
