/**
 * PT-07 — Custom strategy validation lifecycle (DRAFT → VALIDATED/INVALID → ACTIVE).
 *
 * Reported defect: a saved custom strategy became tradeable the moment it was inserted.
 * `POST /strategies/:id/activate` flipped `strategy_key='custom_pine'` and armed the STRATEGY
 * engine without ever running the evaluator, and a later edit to the code invalidated nothing —
 * the account stayed keyed to a strategy whose source no longer matched whatever was reviewed.
 *
 * These tests pin the persisted lifecycle, the code-hash binding, line-addressable diagnostics for
 * an undefined identifier, the gate on EVERY arming path (activate route + bulk engine selector),
 * the disarm-on-edit behaviour, and the concurrent case.
 *
 * PAPER mode only, bot STOPPED — no LIVE authorization is requested anywhere in this file.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SAMPLE_CUSTOM_STRATEGIES } from '@dollarino/core';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ensureUserDefaults } from '../auth.js';
import { signJwt } from '../crypto.js';
import { setActiveTradingEngines } from '../engine/exclusive-engine.js';
import {
  computeStrategyFingerprint,
  hashStrategyCode,
  invalidateStrategyOnSemanticChange,
  normalizeStrategyFingerprintInput,
  resolveStrategyStaleReason,
  resolveStrategyValidationGate,
  staleReasonToCode,
  STRATEGY_FINGERPRINT_SCHEMA,
  STRATEGY_VALIDATOR_VERSION,
} from '../engine/strategy-validation.js';
import type { Env } from '../env.js';
import worker from '../index.js';
import { createTestMiniflare, type MiniflareInstance } from './helpers/miniflare';
import { splitSqlStatements } from './helpers/split-sql';

let mf: MiniflareInstance;
let db: D1Database;
const realFetch = globalThis.fetch;
const TF_MS = 900_000;
/** Flipped by the "no candle data" test so every public kline provider fails. */
let providersDown = false;

/** A Pine script with an undefined identifier — the exact PT-07 "silently armed broken strategy" case. */
const BROKEN_PINE = `//@version=5
indicator("PT07 Broken Script", overlay=true)
plot(unknown_variable + close, "Broken", color=color.red)`;

function makeEnv(): Env {
  return {
    DB: db,
    TRADING_BOT_DO: {
      idFromName: (n: string) => n as unknown as DurableObjectId,
      get: () => ({ fetch: async () => new Response('{"ok":true}') }) as unknown as DurableObjectStub,
    } as unknown as DurableObjectNamespace,
    SESSION_JWT_SECRET: 'pt07-test-jwt-secret-key-2026',
    MASTER_ENCRYPTION_KEY: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
    ADMIN_BOOTSTRAP_SECRET: 'pt07-bootstrap-secret-only',
    ALLOW_LIVE_TRADING: 'false',
    PUBLIC_WEB_URL: 'https://dollarino.test',
  };
}

function bitunixRows(count = 60) {
  const start = Date.now() - count * TF_MS;
  return Array.from({ length: count }, (_, i) => {
    const base = 60000 + i * 25;
    return {
      time: String(start + i * TF_MS),
      open: String(base),
      high: String(base + 120),
      low: String(base - 120),
      close: String(base + (i % 3 === 0 ? 60 : -40)),
      baseVol: '1200',
    };
  });
}

describe('PT-07 custom strategy validation lifecycle', () => {
  let env: Env;
  let userId: string;
  let authHeader: string;
  let validPine: string;

  beforeAll(async () => {
    mf = createTestMiniflare({
      modules: true,
      script: 'export default { fetch() { return new Response("ok"); } }',
      d1Databases: { DB: 'dollarino-pt07-db' },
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
        return new Response(JSON.stringify({ code: 0, data: bitunixRows(60) }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('tickers') || url.includes('ticker/price')) {
        return new Response(JSON.stringify({ code: 0, price: '60000', data: [{ symbol: 'BTCUSDT', lastPrice: '60000' }] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('exchanges') || url.includes('/api/v1/futures/market/contracts')) {
        return new Response(JSON.stringify({ code: 0, data: [{ symbol: 'BTCUSDT', baseCoin: 'BTC', quoteCoin: 'USDT', maxLeverage: 125, pricePrecision: 2, volumePrecision: 4, minTradeNum: '0.0001', minTradeUSDT: '5' }] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ ok: false }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }) as typeof fetch;

    env = makeEnv();
    userId = 'usr_pt07_user';
    await db
      .prepare(
        `INSERT INTO users (id, username, email, password_hash, role, ui_mode, risk_terms_accepted_at)
         VALUES (?, 'pt07_user', 'pt07_user@dollarino.test', 'x:y', 'user', 'pro', datetime('now'))`
      )
      .bind(userId)
      .run();
    await ensureUserDefaults(db, userId);
    await db
      .prepare(
        `UPDATE bot_configs SET trading_mode = 'PAPER', paper_balance = '10000', bot_state = 'STOPPED',
             strategy_key = 'dollarino_v01', active_engines_json = '[]', active_custom_strategy_id = NULL
         WHERE user_id = ?`
      )
      .bind(userId)
      .run();

    authHeader = `Bearer ${await signJwt(
      { sub: userId, email: 'pt07_user@dollarino.test', role: 'user', tok_ver: 1, exp: Math.floor(Date.now() / 1000) + 3600 },
      env.SESSION_JWT_SECRET
    )}`;

    // A Pine template the core suite already proves compiles cleanly — the VALID case.
    validPine = SAMPLE_CUSTOM_STRATEGIES.find((s) => s.language === 'pine')!.code;
  });

  afterAll(async () => {
    globalThis.fetch = realFetch;
    await mf.dispose();
  });

  async function api(pathUrl: string, method = 'GET', body?: unknown) {
    const res = await worker.fetch(
      new Request(`https://dollarino.test${pathUrl}`, {
        method,
        headers: {
          Authorization: authHeader,
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      }),
      env
    );
    return { status: res.status, json: (await res.json()) as Record<string, any> };
  }

  async function readStrategy(id: string) {
    return db
      .prepare(`SELECT * FROM user_strategies WHERE id = ? AND user_id = ?`)
      .bind(id, userId)
      .first<{
        id: string;
        name: string;
        description: string;
        code: string;
        language: string | null;
        timeframe: string | null;
        is_active: number;
        validation_status: string | null;
        validated_code_hash: string | null;
        validation_report_json: string | null;
        validation_engine_version: string | null;
        validated_language: string | null;
        validated_timeframe: string | null;
      }>();
  }

  async function readCfg() {
    return db
      .prepare(`SELECT strategy_key, active_engines_json, active_custom_strategy_id FROM bot_configs WHERE user_id = ?`)
      .bind(userId)
      .first<{ strategy_key: string; active_engines_json: string; active_custom_strategy_id: string | null }>();
  }

  async function saveStrategy(code: string, name: string, id?: string) {
    const res = await api('/api/trading/strategies', 'POST', {
      ...(id ? { id } : {}),
      name,
      description: 'PT-07 lifecycle fixture',
      language: 'pine',
      code,
      timeframe: '15m',
    });
    expect(res.status).toBe(200);
    return String(res.json.strategy?.id || id);
  }

  beforeEach(async () => {
    await db.prepare(`DELETE FROM user_strategies WHERE user_id = ?`).bind(userId).run();
    await db
      .prepare(
        `UPDATE bot_configs SET strategy_key = 'dollarino_v01', active_engines_json = '[]', active_custom_strategy_id = NULL, bot_state = 'STOPPED' WHERE user_id = ?`
      )
      .bind(userId)
      .run();
  });

  it('a newly saved strategy is DRAFT, disarmed and NOT tradeable', async () => {
    const id = await saveStrategy(validPine, 'PT07 Fresh');
    const row = await readStrategy(id);
    expect(row?.validation_status).toBe('DRAFT');
    expect(row?.validated_code_hash).toBeNull();
    expect(Number(row?.is_active ?? 0)).toBe(0);
    expect(row?.validation_engine_version).toBe(STRATEGY_VALIDATOR_VERSION);

    const list = await api('/api/trading/strategies');
    const mine = (list.json.userStrategies as any[]).find((s) => s.id === id);
    expect(mine?.tradeable).toBe(false);
    expect(mine?.validation_status).toBe('DRAFT');
    expect(mine?.validation_hash_matches).toBe(false);
    expect(list.json.validatorVersion).toBe(STRATEGY_VALIDATOR_VERSION);

    const gate = await resolveStrategyValidationGate(db, userId, id);
    expect(gate.ok).toBe(false);
    expect(gate.code).toBe('STRATEGY_NOT_VALIDATED');
    expect(gate.reasonFa.length).toBeGreaterThan(10);
  });

  it('activation of a DRAFT strategy is refused (409) and arms nothing', async () => {
    const id = await saveStrategy(validPine, 'PT07 Draft');
    const res = await api(`/api/trading/strategies/${id}/activate`, 'POST');
    expect(res.status).toBe(409);
    expect(res.json.ok).toBe(false);
    expect(res.json.code).toBe('STRATEGY_NOT_VALIDATED');
    expect(res.json.validation?.status).toBe('DRAFT');

    const cfg = await readCfg();
    expect(cfg?.strategy_key).not.toBe('custom_pine');
    expect(cfg?.active_custom_strategy_id).toBeNull();
    expect(JSON.parse(cfg?.active_engines_json || '[]')).not.toContain('STRATEGY');

    const audit = await db
      .prepare(`SELECT message FROM audit_logs WHERE user_id = ? ORDER BY created_at DESC LIMIT 5`)
      .bind(userId)
      .all<{ message: string }>();
    expect(audit.results.some((r) => r.message.includes('Blocked activation'))).toBe(true);
  });

  it('validating a broken strategy stores INVALID with line-addressable diagnostics and keeps activation blocked', async () => {
    const id = await saveStrategy(BROKEN_PINE, 'PT07 Broken');

    const valRes = await api(`/api/trading/strategies/${id}/validate`, 'POST', { symbol: 'BTCUSDT' });
    expect(valRes.status).toBe(200);
    expect(valRes.json.ok).toBe(false);
    expect(valRes.json.status).toBe('INVALID');
    expect(valRes.json.code).toBe('STRATEGY_INVALID');
    expect(valRes.json.report?.errors?.some((e: string) => e.includes('unknown_variable'))).toBe(true);
    const diag = (valRes.json.report?.diagnostics ?? []) as Array<{ code: string; line: number | null; message: string }>;
    expect(diag.some((d) => d.code === 'UNDEFINED_IDENTIFIER')).toBe(true);
    expect(diag.some((d) => d.line !== null)).toBe(true);
    expect(valRes.json.report?.candleCount).toBeGreaterThanOrEqual(40);
    expect(valRes.json.report?.dataQuality?.source).toBe('BITUNIX');

    const row = await readStrategy(id);
    expect(row?.validation_status).toBe('INVALID');
    expect(row?.validated_code_hash).toBeTruthy();
    expect(row?.validation_report_json).toContain('UNDEFINED_IDENTIFIER');

    const actRes = await api(`/api/trading/strategies/${id}/activate`, 'POST');
    expect(actRes.status).toBe(409);
    expect(actRes.json.code).toBe('STRATEGY_INVALID');
    expect(actRes.json.report?.diagnostics?.length).toBeGreaterThan(0);

    const cfg = await readCfg();
    expect(cfg?.strategy_key).not.toBe('custom_pine');
  });

  it('a validated strategy activates, becomes ACTIVE, and arms the STRATEGY engine', async () => {
    const id = await saveStrategy(validPine, 'PT07 Good');

    const valRes = await api(`/api/trading/strategies/${id}/validate`, 'POST', { symbol: 'BTCUSDT' });
    expect(valRes.status).toBe(200);
    expect(valRes.json.ok).toBe(true);
    expect(valRes.json.status).toBe('VALIDATED');
    expect(valRes.json.report?.codeHash).toBeTruthy();

    const row = await readStrategy(id);
    expect(row?.validation_status).toBe('VALIDATED');
    // QA007/PT-07: the persisted identity is the semantic FINGERPRINT (code + language + effective
    // timeframe + validator version); `codeHash` is still reported, but only for diffing.
    expect(row?.validated_code_hash).toBe(valRes.json.report.codeFingerprint);
    expect(row?.validated_code_hash).not.toBe(valRes.json.report.codeHash);
    expect(valRes.json.report.fingerprintInputs).toMatchObject({
      language: 'pine',
      timeframe: '15m',
    });
    expect(row?.validated_language).toBe('pine');
    expect(row?.validated_timeframe).toBe('15m');

    const actRes = await api(`/api/trading/strategies/${id}/activate`, 'POST');
    expect(actRes.status).toBe(200);
    expect(actRes.json.ok).toBe(true);
    expect(actRes.json.strategyKey).toBe('custom_pine');
    expect(actRes.json.validation?.status).toBe('ACTIVE');

    const afterRow = await readStrategy(id);
    expect(afterRow?.validation_status).toBe('ACTIVE');
    expect(Number(afterRow?.is_active ?? 0)).toBe(1);

    const cfg = await readCfg();
    expect(cfg?.strategy_key).toBe('custom_pine');
    expect(cfg?.active_custom_strategy_id).toBe(id);
    expect(JSON.parse(cfg?.active_engines_json || '[]')).toContain('STRATEGY');
  });

  it('editing validated code resets the verdict to DRAFT, disarms the account, and reports STRATEGY_CODE_CHANGED', async () => {
    const id = await saveStrategy(validPine, 'PT07 Edit');
    const valRes = await api(`/api/trading/strategies/${id}/validate`, 'POST', { symbol: 'BTCUSDT' });
    const preEditFingerprint = String(valRes.json.report?.codeFingerprint || '');
    expect(preEditFingerprint).toHaveLength(64);
    const activated = await api(`/api/trading/strategies/${id}/activate`, 'POST');
    expect(activated.status).toBe(200);
    expect((await readCfg())?.active_custom_strategy_id).toBe(id);

    // Same id, different source text -> the stored verdict no longer applies.
    const editRes = await api('/api/trading/strategies', 'POST', {
      id,
      name: 'PT07 Edit',
      language: 'pine',
      code: `${validPine}\n// edited after validation`,
      timeframe: '15m',
    });
    expect(editRes.status).toBe(200);
    expect(editRes.json.invalidated).toBe(true);
    expect(editRes.json.validation?.ok).toBe(false);
    expect(editRes.json.validation?.code).toBe('STRATEGY_CODE_CHANGED');

    const row = await readStrategy(id);
    expect(row?.validation_status).toBe('DRAFT');
    // The stale fingerprint is KEPT on purpose: it records the identity the previous verdict was
    // about, which is exactly what lets the gate answer STRATEGY_CODE_CHANGED instead of
    // STRATEGY_NOT_VALIDATED.
    expect(row?.validated_code_hash).toBe(preEditFingerprint);
    expect(row?.validated_code_hash).not.toBe(editRes.json.validation?.codeFingerprint);
    expect(editRes.json.validation?.staleReason).toBe('CODE');
    // ...but the report that described the OLD source is cleared, never shown as current.
    expect(row?.validation_report_json).toBeNull();
    expect(Number(row?.is_active ?? 0)).toBe(0);

    const cfg = await readCfg();
    expect(cfg?.active_custom_strategy_id).toBeNull();
    expect(cfg?.strategy_key).not.toBe('custom_pine');

    const actAgain = await api(`/api/trading/strategies/${id}/activate`, 'POST');
    expect(actAgain.status).toBe(409);
    expect(actAgain.json.code).toBe('STRATEGY_CODE_CHANGED');

    const list = await api('/api/trading/strategies');
    const mine = (list.json.userStrategies as any[]).find((s) => s.id === id);
    expect(mine?.tradeable).toBe(false);
    expect(mine?.validation_stale).toBe(true);
  });

  it('the bulk engine selector refuses STRATEGY while the referenced custom strategy is unvalidated', async () => {
    const id = await saveStrategy(validPine, 'PT07 Engines');
    const res = await api('/api/trading/engines', 'POST', {
      engines: ['CENTRAL_AI', 'STRATEGY'],
      strategyKey: 'custom_pine',
      customStrategyId: id,
    });
    expect(res.status).toBe(200);
    const blocked = (res.json.blockedEngines ?? []) as Array<{ engine: string; code: string }>;
    expect(blocked.find((b) => b.engine === 'STRATEGY')?.code).toBe('STRATEGY_NOT_VALIDATED');

    const cfg = await readCfg();
    const engines = JSON.parse(cfg?.active_engines_json || '[]') as string[];
    expect(engines).not.toContain('STRATEGY');
    expect(engines).toContain('CENTRAL_AI');
    expect(cfg?.active_custom_strategy_id).toBeNull();

    // After validation the SAME request arms it — proving the gate is about validity, not about STRATEGY.
    await api(`/api/trading/strategies/${id}/validate`, 'POST', { symbol: 'BTCUSDT' });
    const ok = await setActiveTradingEngines(db, userId, ['CENTRAL_AI', 'STRATEGY'], {
      strategyKey: 'custom_pine',
      customStrategyId: id,
      auditSource: 'pt07_after_validation',
    });
    expect(ok.blockedEngines).toHaveLength(0);
    const cfg2 = await readCfg();
    expect(JSON.parse(cfg2?.active_engines_json || '[]')).toContain('STRATEGY');
    expect(cfg2?.active_custom_strategy_id).toBe(id);
  });

  it('concurrent validate + activate converge on exactly one ACTIVE verdict bound to the stored code hash', async () => {
    const id = await saveStrategy(validPine, 'PT07 Concurrent');

    const [v1, v2] = await Promise.all([
      api(`/api/trading/strategies/${id}/validate`, 'POST', { symbol: 'BTCUSDT' }),
      api(`/api/trading/strategies/${id}/validate`, 'POST', { symbol: 'BTCUSDT' }),
    ]);
    expect(v1.json.status).toBe('VALIDATED');
    expect(v2.json.status).toBe('VALIDATED');
    expect(v1.json.report.codeHash).toBe(v2.json.report.codeHash);

    const [a1, a2] = await Promise.all([
      api(`/api/trading/strategies/${id}/activate`, 'POST'),
      api(`/api/trading/strategies/${id}/activate`, 'POST'),
    ]);
    // Whichever landed last, the persisted state is consistent — never half-armed.
    expect([a1.status, a2.status].sort()).toEqual([200, 200]);
    const row = await readStrategy(id);
    expect(row?.validation_status).toBe('ACTIVE');
    const cfg = await readCfg();
    expect(cfg?.active_custom_strategy_id).toBe(id);
    expect(cfg?.strategy_key).toBe('custom_pine');

    const gate = await resolveStrategyValidationGate(db, userId, id);
    expect(gate.ok).toBe(true);
    expect(gate.hashMatches).toBe(true);
    expect(gate.status).toBe('ACTIVE');
  });

  it('validation is refused honestly when no candle data is available (no green tick from zero bars)', async () => {
    const id = await saveStrategy(validPine, 'PT07 NoData');
    providersDown = true;
    const res = await api(`/api/trading/strategies/${id}/validate`, 'POST', { symbol: 'BTCUSDT' });
    providersDown = false;
    expect(res.status).toBe(503);
    expect(res.json.code).toBe('STRATEGY_VALIDATION_UNAVAILABLE');
    const row = await readStrategy(id);
    expect(row?.validation_status).toBe('DRAFT');
    expect(row?.validated_code_hash).toBeNull();
  });

  it('deleting a strategy clears the account key and leaves no ACTIVE verdict behind', async () => {
    const id = await saveStrategy(validPine, 'PT07 Delete');
    await api(`/api/trading/strategies/${id}/validate`, 'POST', { symbol: 'BTCUSDT' });
    await api(`/api/trading/strategies/${id}/activate`, 'POST');
    expect((await readCfg())?.active_custom_strategy_id).toBe(id);

    const del = await api(`/api/trading/strategies/${id}`, 'DELETE');
    expect(del.status).toBe(200);
    const cfg = await readCfg();
    expect(cfg?.active_custom_strategy_id).toBeNull();
    expect(cfg?.strategy_key).not.toBe('custom_pine');
    const gate = await resolveStrategyValidationGate(db, userId, id);
    expect(gate.ok).toBe(false);
    expect(gate.code).toBe('STRATEGY_NOT_FOUND');
  });

  // -------------------------------------------------------------------------
  // QA007 / PT-07 — a verdict is a statement about (code text, interpreter,
  // effective timeframe, validator version), never about the code text alone.
  // -------------------------------------------------------------------------

  /** Full-fidelity save: language and timeframe are part of the identity, so both must be settable. */
  async function saveStrategyFull(opts: {
    id?: string;
    name: string;
    description?: string;
    language: 'pine' | 'python' | 'visual';
    code: string;
    timeframe: string;
  }) {
    const res = await api('/api/trading/strategies', 'POST', {
      ...(opts.id ? { id: opts.id } : {}),
      name: opts.name,
      description: opts.description ?? 'PT-07 identity fixture',
      language: opts.language,
      code: opts.code,
      timeframe: opts.timeframe,
    });
    expect(res.status).toBe(200);
    return { id: String(res.json.strategy?.id || opts.id), json: res.json };
  }

  async function validateValidated(id: string) {
    const res = await api(`/api/trading/strategies/${id}/validate`, 'POST', { symbol: 'BTCUSDT' });
    expect(res.status).toBe(200);
    expect(res.json.status).toBe('VALIDATED');
    return res.json;
  }

  async function listRow(id: string) {
    const list = await api('/api/trading/strategies');
    expect(list.status).toBe(200);
    return (list.json.userStrategies as any[]).find((s) => s.id === id);
  }

  it('QA-007 repro: re-saving the SAME text as `visual` invalidates the Pine verdict and disarms it', async () => {
    const { id } = await saveStrategyFull({
      name: 'PT07 Identity',
      language: 'pine',
      code: validPine,
      timeframe: '15m',
    });
    const v = await validateValidated(id);
    expect(v.report.language).toBe('pine');
    expect(v.report.codeFingerprint).toBeTruthy();
    expect(v.validation.fingerprintMatches).toBe(true);
    expect(v.validation.staleReason).toBe('NONE');
    expect(v.validation.validatedFingerprint).toBe(v.report.codeFingerprint);

    const act = await api(`/api/trading/strategies/${id}/activate`, 'POST');
    expect(act.status).toBe(200);
    expect((await readCfg())?.strategy_key).toBe('custom_pine');

    // the interpreter changes, the text does not
    const edited = await saveStrategyFull({
      id,
      name: 'PT07 Identity',
      language: 'visual',
      code: validPine,
      timeframe: '15m',
    });
    expect(edited.json.invalidated).toBe(true);
    expect(edited.json.validation.ok).toBe(false);
    expect(edited.json.validation.code).toBe('STRATEGY_LANGUAGE_CHANGED');
    expect(edited.json.validation.staleReason).toBe('LANGUAGE');
    expect(edited.json.validation.hashMatches).toBe(false);
    expect(edited.json.validation.fingerprintMatches).toBe(false);
    expect(edited.json.validation.status).toBe('DRAFT');
    expect(edited.json.validation.report).toBeNull(); // the old report describes Pine, not visual
    expect(edited.json.validation.reasonFa.length).toBeGreaterThan(10);

    const row = await readStrategy(id);
    expect(row?.language).toBe('visual');
    expect(row?.validation_status).toBe('DRAFT');
    expect(row?.validation_report_json).toBeNull();
    expect(Number(row?.is_active ?? 0)).toBe(0);
    // the identity the previous verdict was ABOUT is preserved, so the gate can name the component
    expect(row?.validated_language).toBe('pine');
    expect(row?.validated_timeframe).toBe('15m');
    expect(row?.validated_code_hash).toBe(v.report.codeFingerprint);

    const cfg = await readCfg();
    expect(cfg?.active_custom_strategy_id).toBeNull();
    expect(cfg?.strategy_key).not.toBe('custom_visual');

    // and it cannot be armed again on the strength of the Pine verdict
    const reactivate = await api(`/api/trading/strategies/${id}/activate`, 'POST');
    expect(reactivate.status).toBe(409);
    expect(reactivate.json.code).toBe('STRATEGY_LANGUAGE_CHANGED');

    const listed = await listRow(id);
    expect(listed?.tradeable).toBe(false);
    expect(listed?.validated_language).toBe('pine');
    expect(listed?.validated_timeframe).toBe('15m');
    expect(listed?.validation_stale_reason).toBe('LANGUAGE');
    expect(listed?.validation_stale_code).toBe('STRATEGY_LANGUAGE_CHANGED');
    expect(listed?.validation_fingerprint_matches).toBe(false);
    expect(listed?.code_fingerprint).toBeTruthy();
  });

  it('the reverse flip (visual row re-declared as pine) is equally stale, and python is its own identity', async () => {
    const { id } = await saveStrategyFull({
      name: 'PT07 Reverse',
      language: 'pine',
      code: validPine,
      timeframe: '15m',
    });
    const v = await validateValidated(id);
    expect(v.validation.staleReason).toBe('NONE');

    // re-declare the SAME text under python, then under visual: each is a different interpreter
    for (const lang of ['python', 'visual'] as const) {
      const edited = await saveStrategyFull({ id, name: 'PT07 Reverse', language: lang, code: validPine, timeframe: '15m' });
      expect(edited.json.invalidated, lang).toBe(true);
      expect(edited.json.validation.staleReason, lang).toBe('LANGUAGE');
      expect(edited.json.validation.code, lang).toBe('STRATEGY_LANGUAGE_CHANGED');
      // put the row back to the validated pine identity for the next iteration
      await db
        .prepare(
          `UPDATE user_strategies SET language = 'pine', validation_status = 'VALIDATED',
                  validation_report_json = ?, validated_code_hash = ?
           WHERE id = ? AND user_id = ?`
        )
        .bind(JSON.stringify(v.report), v.report.codeFingerprint, id, userId)
        .run();
      expect((await resolveStrategyValidationGate(db, userId, id)).ok).toBe(true);
    }
  });

  it('changing the effective timeframe with identical code+language invalidates (TIMEFRAME, not CODE)', async () => {
    const { id } = await saveStrategyFull({
      name: 'PT07 Timeframe',
      language: 'pine',
      code: validPine,
      timeframe: '15m',
    });
    const v = await validateValidated(id);
    expect(v.report.timeframe).toBe('15m');

    const edited = await saveStrategyFull({
      id,
      name: 'PT07 Timeframe',
      language: 'pine',
      code: validPine,
      timeframe: '1h',
    });
    expect(edited.json.invalidated).toBe(true);
    expect(edited.json.validation.staleReason).toBe('TIMEFRAME');
    expect(edited.json.validation.code).toBe('STRATEGY_TIMEFRAME_CHANGED');
    expect(edited.json.validation.ok).toBe(false);

    const row = await readStrategy(id);
    expect(row?.timeframe).toBe('1h');
    expect(row?.validated_timeframe).toBe('15m');
    expect(row?.validated_language).toBe('pine');
    expect(row?.validation_status).toBe('DRAFT');

    // re-validating on the NEW timeframe produces a fresh, matching verdict
    const v2 = await validateValidated(id);
    expect(v2.report.timeframe).toBe('1h');
    expect(v2.validation.staleReason).toBe('NONE');
    expect(v2.validation.validatedFingerprint).not.toBe(v.report.codeFingerprint);
    const row2 = await readStrategy(id);
    expect(row2?.validated_timeframe).toBe('1h');
    expect(row2?.validated_code_hash).toBe(v2.report.codeFingerprint);
  });

  it('a validator upgrade invalidates every stored verdict (VALIDATOR_VERSION outranks LANGUAGE/TIMEFRAME/CODE)', async () => {
    const { id } = await saveStrategyFull({
      name: 'PT07 Validator',
      language: 'pine',
      code: validPine,
      timeframe: '15m',
    });
    const v = await validateValidated(id);
    expect(v.report.validatorVersion).toBe(STRATEGY_VALIDATOR_VERSION);
    await api(`/api/trading/strategies/${id}/activate`, 'POST');

    // Simulate the deployment of a NEWER engine: what remains on disk is the older validator's
    // fingerprint, its older report and its older engine version. (Merely rewriting the version
    // column would not model an upgrade — the stored fingerprint would still match the current
    // one, and nothing would be stale.)
    const LEGACY = '1.0.0-legacy';
    const legacyFingerprint = await computeStrategyFingerprint({
      code: validPine,
      language: 'pine',
      timeframe: '15m',
      validatorVersion: LEGACY,
    });
    expect(legacyFingerprint).not.toBe(v.report.codeFingerprint);
    await db
      .prepare(
        `UPDATE user_strategies
            SET validation_engine_version = ?, validated_code_hash = ?, validation_report_json = ?
          WHERE id = ? AND user_id = ?`
      )
      .bind(
        LEGACY,
        legacyFingerprint,
        JSON.stringify({ ...v.report, validatorVersion: LEGACY, codeFingerprint: legacyFingerprint }),
        id,
        userId
      )
      .run();

    const gate = await resolveStrategyValidationGate(db, userId, id);
    expect(gate.ok).toBe(false);
    expect(gate.staleReason).toBe('VALIDATOR_VERSION');
    expect(gate.code).toBe('STRATEGY_VALIDATOR_UPGRADED');
    expect(gate.status).toBe('DRAFT');
    expect(gate.report).toBeNull();
    expect(gate.reasonFa).toContain('اعتبارسنجی');

    const listed = await listRow(id);
    expect(listed?.tradeable).toBe(false);
    expect(listed?.validation_stale_reason).toBe('VALIDATOR_VERSION');

    const reactivate = await api(`/api/trading/strategies/${id}/activate`, 'POST');
    expect(reactivate.status).toBe(409);
    expect(reactivate.json.code).toBe('STRATEGY_VALIDATOR_UPGRADED');

    // re-validating under the current engine restores a usable verdict
    const v2 = await validateValidated(id);
    expect(v2.report.validatorVersion).toBe(STRATEGY_VALIDATOR_VERSION);
    expect((await readStrategy(id))?.validation_engine_version).toBe(STRATEGY_VALIDATOR_VERSION);
    expect((await resolveStrategyValidationGate(db, userId, id)).ok).toBe(true);
  });

  it('a name/description-only edit does NOT invalidate — the semantic identity is untouched', async () => {
    const { id } = await saveStrategyFull({
      name: 'PT07 Rename Me',
      description: 'before',
      language: 'pine',
      code: validPine,
      timeframe: '15m',
    });
    const v = await validateValidated(id);
    await api(`/api/trading/strategies/${id}/activate`, 'POST');
    expect((await readCfg())?.active_custom_strategy_id).toBe(id);

    const edited = await saveStrategyFull({
      id,
      name: 'PT07 Renamed ✅ (cosmetic only)',
      description: 'after — a longer description that changes nothing semantic',
      language: 'pine',
      code: validPine,
      timeframe: '15m',
    });
    expect(edited.json.invalidated).toBe(false);
    expect(edited.json.validation.ok).toBe(true);
    expect(edited.json.validation.staleReason).toBe('NONE');
    expect(edited.json.validation.status).toBe('ACTIVE');
    expect(edited.json.validation.validatedFingerprint).toBe(v.report.codeFingerprint);

    const row = await readStrategy(id);
    expect(row?.name).toContain('cosmetic only');
    expect(row?.validation_status).toBe('ACTIVE');
    expect(row?.validated_code_hash).toBe(v.report.codeFingerprint);
    expect(row?.validation_report_json).not.toBeNull();
    expect(Number(row?.is_active ?? 0)).toBe(1);

    // still armed — a rename must never silently disarm a running strategy
    const cfg = await readCfg();
    expect(cfg?.active_custom_strategy_id).toBe(id);
    expect(cfg?.strategy_key).toBe('custom_pine');
  });

  it('a whitespace-only code change DOES invalidate (the evaluator sees the exact text)', async () => {
    const { id } = await saveStrategyFull({
      name: 'PT07 Whitespace',
      language: 'pine',
      code: validPine,
      timeframe: '15m',
    });
    await validateValidated(id);

    const edited = await saveStrategyFull({
      id,
      name: 'PT07 Whitespace',
      language: 'pine',
      code: `${validPine}\n`,
      timeframe: '15m',
    });
    expect(edited.json.invalidated).toBe(true);
    expect(edited.json.validation.staleReason).toBe('CODE');
    expect(edited.json.validation.code).toBe('STRATEGY_CODE_CHANGED');
  });

  it('unit: the fingerprint binds all four inputs, ignores representation noise, and is deterministic', async () => {
    const base = { code: validPine, language: 'pine', timeframe: '15m', validatorVersion: STRATEGY_VALIDATOR_VERSION };
    const fp = await computeStrategyFingerprint(base);
    expect(fp).toMatch(/^[0-9a-f]{64}$/);
    expect(await computeStrategyFingerprint(base)).toBe(fp); // deterministic
    expect(await computeStrategyFingerprint({ ...base, code: validPine })).toBe(fp);

    // each semantic input changes the identity
    expect(await computeStrategyFingerprint({ ...base, language: 'visual' })).not.toBe(fp);
    expect(await computeStrategyFingerprint({ ...base, language: 'python' })).not.toBe(fp);
    expect(await computeStrategyFingerprint({ ...base, timeframe: '1h' })).not.toBe(fp);
    expect(await computeStrategyFingerprint({ ...base, validatorVersion: '9.9.9-test' })).not.toBe(fp);
    expect(await computeStrategyFingerprint({ ...base, code: `${validPine} ` })).not.toBe(fp); // not trimmed

    // representation noise must NOT create a new identity
    expect(await computeStrategyFingerprint({ ...base, language: 'PINE' })).toBe(fp);
    expect(await computeStrategyFingerprint({ ...base, language: ' pine ' })).toBe(fp);
    expect(await computeStrategyFingerprint({ ...base, timeframe: '15M' })).toBe(fp);
    expect(await computeStrategyFingerprint({ ...base, timeframe: ' 15m ' })).toBe(fp);
    // an unknown language collapses onto the pine interpreter, exactly like the save handler does
    expect(await computeStrategyFingerprint({ ...base, language: 'mql5' })).toBe(fp);
    expect(await computeStrategyFingerprint({ ...base, language: null, timeframe: undefined })).toBe(fp);

    const norm = normalizeStrategyFingerprintInput({ code: validPine, language: null, timeframe: null });
    expect(norm.schema).toBe(STRATEGY_FINGERPRINT_SCHEMA);
    expect(norm.language).toBe('pine');
    expect(norm.timeframe).toBe('15m');
    expect(norm.validatorVersion).toBe(STRATEGY_VALIDATOR_VERSION);
    expect(norm.code).toBe(validPine);

    // the stored verdict column holds the FINGERPRINT, not the bare code hash
    expect(await hashStrategyCode(validPine)).not.toBe(fp);
  });

  it('unit: resolveStrategyStaleReason precedence + the code every reason maps to', async () => {
    const report = {
      validatorVersion: STRATEGY_VALIDATOR_VERSION,
      language: 'pine',
      timeframe: '15m',
    } as any;
    const args = {
      storedFingerprint: 'stored-fp',
      validatedEngineVersion: STRATEGY_VALIDATOR_VERSION,
      validatedLanguage: 'pine',
      validatedTimeframe: '15m',
      report,
      rowLanguage: 'pine' as const,
      rowTimeframe: '15m',
    };

    expect(resolveStrategyStaleReason({ ...args, fingerprintMatches: true })).toBe('NONE');
    expect(resolveStrategyStaleReason({ ...args, fingerprintMatches: true, report: null })).toBe('REPORT_INCONSISTENT');
    expect(resolveStrategyStaleReason({ ...args, fingerprintMatches: false, storedFingerprint: null })).toBe(
      'REPORT_MISSING'
    );
    // the report is consulted first (it is the document the verdict came from); once it has been
    // cleared as stale, the persisted 0061 columns carry the reason.
    expect(
      resolveStrategyStaleReason({
        ...args,
        fingerprintMatches: false,
        report: null,
        validatedEngineVersion: '1.0.0-legacy',
      })
    ).toBe('VALIDATOR_VERSION');
    expect(
      resolveStrategyStaleReason({
        ...args,
        fingerprintMatches: false,
        report: { ...report, validatorVersion: '1.0.0-legacy' } as any,
      })
    ).toBe('VALIDATOR_VERSION');
    // validator wins over language; language wins over timeframe; timeframe wins over code
    expect(
      resolveStrategyStaleReason({
        ...args,
        fingerprintMatches: false,
        report: null,
        validatedEngineVersion: '1.0.0-legacy',
        validatedLanguage: 'visual',
        validatedTimeframe: '1h',
        rowLanguage: 'pine',
        rowTimeframe: '15m',
      })
    ).toBe('VALIDATOR_VERSION');
    expect(
      resolveStrategyStaleReason({
        ...args,
        fingerprintMatches: false,
        validatedLanguage: 'visual',
        validatedTimeframe: '1h',
        rowLanguage: 'pine',
        rowTimeframe: '15m',
      })
    ).toBe('LANGUAGE');
    expect(
      resolveStrategyStaleReason({ ...args, fingerprintMatches: false, validatedTimeframe: '1h', rowTimeframe: '15m' })
    ).toBe('TIMEFRAME');
    expect(resolveStrategyStaleReason({ ...args, fingerprintMatches: false })).toBe('CODE');
    // with no persisted columns (pre-0061 rows) the report still names the component
    expect(
      resolveStrategyStaleReason({
        ...args,
        fingerprintMatches: false,
        validatedLanguage: null,
        validatedTimeframe: null,
        report: { ...report, language: 'visual' } as any,
        rowLanguage: 'pine',
      })
    ).toBe('LANGUAGE');

    expect(staleReasonToCode('NONE')).toBe('STRATEGY_NOT_VALIDATED');
    expect(staleReasonToCode('CODE')).toBe('STRATEGY_CODE_CHANGED');
    expect(staleReasonToCode('LANGUAGE')).toBe('STRATEGY_LANGUAGE_CHANGED');
    expect(staleReasonToCode('TIMEFRAME')).toBe('STRATEGY_TIMEFRAME_CHANGED');
    expect(staleReasonToCode('VALIDATOR_VERSION')).toBe('STRATEGY_VALIDATOR_UPGRADED');
    expect(staleReasonToCode('REPORT_MISSING')).toBe('STRATEGY_NOT_VALIDATED');
    expect(staleReasonToCode('REPORT_INCONSISTENT')).toBe('STRATEGY_VERDICT_STALE');
  });

  it('unit: invalidateStrategyOnSemanticChange is a no-op when nothing semantic moved', async () => {
    const { id } = await saveStrategyFull({
      name: 'PT07 NoOp',
      language: 'pine',
      code: validPine,
      timeframe: '15m',
    });
    const v = await validateValidated(id);
    await api(`/api/trading/strategies/${id}/activate`, 'POST');

    const same = await invalidateStrategyOnSemanticChange(db, userId, id, v.report.codeFingerprint);
    expect(same).toEqual({ invalidated: false, staleReason: 'NONE' });
    expect((await readStrategy(id))?.validation_status).toBe('ACTIVE');

    const unknown = await invalidateStrategyOnSemanticChange(db, userId, 'strat_does_not_exist', null);
    expect(unknown).toEqual({ invalidated: false, staleReason: 'NONE' });

    const moved = await invalidateStrategyOnSemanticChange(db, userId, id, 'a-different-fingerprint');
    expect(moved.invalidated).toBe(false); // the STORED verdict still matches the row
    expect(moved.staleReason).toBe('NONE');
  });
});

