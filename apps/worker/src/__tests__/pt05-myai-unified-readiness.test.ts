/**
 * PT-05 — One readiness contract for the personal AI (MY_AI), on every door that can arm it.
 *
 * Reported defect: `POST /api/my-ai/activate` refused an untrained agent (400 MY_AI_UNTRAINED)
 * while the generic engine selector `POST /api/trading/engines` wrote
 * `user_ai_agents.is_active_for_trading = 1` for the very same untrained agent, and the dashboard
 * then reported an agent that could not trade as active.
 *
 * These tests pin the unified answer across all five surfaces (bulk selector, single toggle,
 * my-ai activate, my-ai read, bot executor helper) plus the all-five-engine and concurrent cases
 * required by the report's Stage-A/B gates. Everything runs in PAPER with the bot STOPPED — no
 * LIVE authorization is requested anywhere in this file.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ensureUserDefaults } from '../auth.js';
import { signJwt } from '../crypto.js';
import { getActiveEngineState, setActiveTradingEngines } from '../engine/exclusive-engine.js';
import { resolveMyAiReadiness } from '../engine/my-ai-readiness.js';
import { DEFAULT_TRAINED_RULES } from '../engine/my-ai-rules.js';
import type { Env } from '../env.js';
import worker from '../index.js';
import { createTestMiniflare, type MiniflareInstance } from './helpers/miniflare';
import { splitSqlStatements } from './helpers/split-sql';

let mf: MiniflareInstance;
let db: D1Database;
const realFetch = globalThis.fetch;

function makeEnv(): Env {
  return {
    DB: db,
    TRADING_BOT_DO: {
      idFromName: (n: string) => n as unknown as DurableObjectId,
      get: () => ({ fetch: async () => new Response('{"ok":true}') }) as unknown as DurableObjectStub,
    } as unknown as DurableObjectNamespace,
    SESSION_JWT_SECRET: 'pt05-test-jwt-secret-key-2026',
    MASTER_ENCRYPTION_KEY: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
    ADMIN_BOOTSTRAP_SECRET: 'pt05-bootstrap-secret-only',
    ALLOW_LIVE_TRADING: 'false',
    PUBLIC_WEB_URL: 'https://dollarino.test',
  };
}

const ALL_FIVE = ['CENTRAL_AI', 'MY_AI', 'STRATEGY', 'COPY_TRADE', 'LISTING_SNIPER'];

describe('PT-05 MyAI unified readiness & activation invariant', () => {
  let env: Env;
  let userId: string;
  let authHeader: string;

  beforeAll(async () => {
    mf = createTestMiniflare({
      modules: true,
      script: 'export default { fetch() { return new Response("ok"); } }',
      d1Databases: { DB: 'dollarino-pt05-db' },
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
      return new Response(JSON.stringify({ ok: false }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }) as typeof fetch;

    env = makeEnv();
    userId = 'usr_pt05_user';
    await db
      .prepare(
        `INSERT INTO users (id, username, email, password_hash, role, ui_mode, risk_terms_accepted_at)
         VALUES (?, 'pt05_user', 'pt05_user@dollarino.test', 'x:y', 'user', 'pro', datetime('now'))`
      )
      .bind(userId)
      .run();
    await ensureUserDefaults(db, userId);
    await db
      .prepare(
        `UPDATE bot_configs
         SET trading_mode = 'PAPER', paper_balance = '10000', trading_mode_selected = 1,
             bot_state = 'STOPPED', direction_mode = 'BOTH', active_engines_json = '[]',
             risk_profile_json = ?
         WHERE user_id = ?`
      )
      .bind(JSON.stringify({ preset: 'balanced', riskTermsAcceptedAt: '2026-11-29T00:00:00Z' }), userId)
      .run();

    authHeader = `Bearer ${await signJwt(
      { sub: userId, email: 'pt05_user@dollarino.test', role: 'user', tok_ver: 1, exp: Math.floor(Date.now() / 1000) + 3600 },
      env.SESSION_JWT_SECRET
    )}`;
  });

  afterAll(async () => {
    globalThis.fetch = realFetch;
    await mf.dispose();
  });

  async function resetToUntrained() {
    await db.prepare(`DELETE FROM user_ai_agents WHERE user_id = ?`).bind(userId).run();
    await db.prepare(`DELETE FROM user_ai_messages WHERE user_id = ?`).bind(userId).run();
    await db
      .prepare(
        `UPDATE bot_configs
         SET strategy_key = 'dollarino_v01', active_engines_json = '[]', active_custom_strategy_id = NULL,
             my_ai_requested = 0, bot_state = 'STOPPED', sniper_enabled = 0, ai_gate_enabled = 0
         WHERE user_id = ?`
      )
      .bind(userId)
      .run();
    // Touch the read endpoint once so an agent row exists in the UNTRAINED state (as a real user
    // opening the My AI page for the first time would leave it).
    await api('/api/my-ai');
  }

  async function markTrained(rulesOverride: Record<string, unknown> = {}) {
    const rules = { ...DEFAULT_TRAINED_RULES, ...rulesOverride };
    await db
      .prepare(
        `UPDATE user_ai_agents
         SET training_notes = 'PT-05 trained: LONG only, RSI oversold, 2% risk',
             system_rules_json = ?, last_trained_at = datetime('now')
         WHERE user_id = ?`
      )
      .bind(JSON.stringify(rules), userId)
      .run();
  }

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

  async function readPersistedState() {
    const agent = await db
      .prepare(`SELECT is_active_for_trading, system_rules_json, training_notes, last_trained_at FROM user_ai_agents WHERE user_id = ?`)
      .bind(userId)
      .first<{ is_active_for_trading: number; system_rules_json: string; training_notes: string | null; last_trained_at: string | null }>();
    const cfg = await db
      .prepare(`SELECT strategy_key, active_engines_json, my_ai_requested, bot_state FROM bot_configs WHERE user_id = ?`)
      .bind(userId)
      .first<{ strategy_key: string; active_engines_json: string; my_ai_requested: number | null; bot_state: string }>();
    let engines: string[] = [];
    try {
      engines = JSON.parse(cfg?.active_engines_json || '[]') as string[];
    } catch {
      engines = [];
    }
    return { agent, cfg, engines };
  }

  beforeEach(async () => {
    await resetToUntrained();
  });

  it('refuses MY_AI on the bulk engine selector with the SAME code as /my-ai/activate, and never arms the flag', async () => {
    const enginesRes = await api('/api/trading/engines', 'POST', { engines: ['MY_AI'] });
    expect(enginesRes.status).toBe(400);
    expect(enginesRes.json.ok).toBe(false);
    expect(enginesRes.json.code).toBe('MY_AI_UNTRAINED');
    expect(String(enginesRes.json.error || '').length).toBeGreaterThan(10);
    expect(Array.isArray(enginesRes.json.blockedEngines)).toBe(true);
    expect(enginesRef(enginesRes.json.blockedEngines)).toContain('MY_AI');
    expect(enginesRes.json.myAiReadiness?.readyForTrading).toBe(false);
    expect(enginesRes.json.myAiReadiness?.blockedCode).toBe('MY_AI_UNTRAINED');

    const persisted = await readPersistedState();
    // The stored flag is NOT armed, the account is NOT keyed to my_custom_ai, and MY_AI is not tradable.
    expect(Number(persisted.agent?.is_active_for_trading ?? 0)).toBe(0);
    expect(persisted.cfg?.strategy_key).not.toBe('my_custom_ai');
    expect(persisted.engines).not.toContain('MY_AI');
    // ... but the user's INTENT survives a refresh, so the UI can say "selected, not ready".
    expect(Number(persisted.cfg?.my_ai_requested ?? 0)).toBe(1);

    const activateRes = await api('/api/my-ai/activate', 'POST', { active: true });
    expect(activateRes.status).toBe(400);
    expect(activateRes.json.code).toBe('MY_AI_UNTRAINED');
    expect(activateRes.json.readiness?.readyForTrading).toBe(false);

    const readRes = await api('/api/my-ai');
    expect(readRes.status).toBe(200);
    expect(readRes.json.readiness?.blockedCode).toBe('MY_AI_UNTRAINED');
    expect(readRes.json.readiness?.readyForTrading).toBe(false);
    expect(readRes.json.readiness?.isActiveForTrading).toBe(false);
    expect(readRes.json.readiness?.selectedButNotReady).toBe(true);
    expect(readRes.json.agent?.blockedCode).toBe('MY_AI_UNTRAINED');
  });

  it('refuses the single-engine toggle to enable an untrained MY_AI (400, same code)', async () => {
    const res = await api('/api/trading/engines/toggle', 'POST', { engine: 'MY_AI', enabled: true });
    expect(res.status).toBe(400);
    expect(res.json.code).toBe('MY_AI_UNTRAINED');
    const persisted = await readPersistedState();
    expect(Number(persisted.agent?.is_active_for_trading ?? 0)).toBe(0);
    expect(persisted.engines).not.toContain('MY_AI');
    expect(persisted.cfg?.strategy_key).not.toBe('my_custom_ai');
  });

  it('reports MY_AI_NEEDS_CLARIFICATION with the stored clarifying question on every surface', async () => {
    const question = 'منظورتان از «ریسک کم» دقیقاً چند درصد است؟ ۱٪ یا ۲٪؟';
    await markTrained({ needsClarification: true, clarificationQuestion: question, ambiguityCode: 'RISK_PCT_AMBIGUOUS' });

    const enginesRes = await api('/api/trading/engines', 'POST', { engines: ['MY_AI'] });
    expect(enginesRes.status).toBe(400);
    expect(enginesRes.json.code).toBe('MY_AI_NEEDS_CLARIFICATION');
    expect(enginesRes.json.error).toBe(question);

    const activateRes = await api('/api/my-ai/activate', 'POST', { active: true });
    expect(activateRes.status).toBe(400);
    expect(activateRes.json.code).toBe('MY_AI_NEEDS_CLARIFICATION');

    const readRes = await api('/api/my-ai');
    expect(readRes.json.readiness?.blockedCode).toBe('MY_AI_NEEDS_CLARIFICATION');
    expect(readRes.json.agent?.clarificationQuestion).toBe(question);

    const persisted = await readPersistedState();
    expect(Number(persisted.agent?.is_active_for_trading ?? 0)).toBe(0);
    expect(persisted.engines).not.toContain('MY_AI');
  });

  it('arms a TRAINED agent on every surface and keeps the stored flag, engine list and strategy_key in agreement', async () => {
    await markTrained();

    const activateRes = await api('/api/my-ai/activate', 'POST', { active: true });
    expect(activateRes.status).toBe(200);
    expect(activateRes.json.ok).toBe(true);

    const persisted = await readPersistedState();
    expect(Number(persisted.agent?.is_active_for_trading ?? 0)).toBe(1);
    expect(persisted.engines).toContain('MY_AI');
    expect(persisted.cfg?.strategy_key).toBe('my_custom_ai');

    const readRes = await api('/api/my-ai');
    expect(readRes.json.readiness?.readyForTrading).toBe(true);
    expect(readRes.json.readiness?.blockedCode).toBeNull();
    expect(readRes.json.readiness?.isActiveForTrading).toBe(true);
    expect(readRes.json.readiness?.selectedButNotReady).toBe(false);

    const engineState = await getActiveEngineState(db, userId);
    expect(engineState.myAiActive).toBe(true);
    expect(engineState.myAiTrained).toBe(true);
    expect(engineState.myAiSelectedButNotReady).toBe(false);
  });

  it('all-five-engine selection persists only the tradable engines and lists MY_AI as blocked', async () => {
    const res = await api('/api/trading/engines', 'POST', { engines: ALL_FIVE });
    expect(res.status).toBe(200);
    expect(res.json.ok).toBe(true);
    expect(enginesRef(res.json.blockedEngines)).toContain('MY_AI');
    expect(res.json.blockedEngines.find((b: any) => b.engine === 'MY_AI')?.selectedButNotReady).toBe(true);

    const persisted = await readPersistedState();
    expect(persisted.engines).not.toContain('MY_AI');
    expect(persisted.engines).toContain('CENTRAL_AI');
    expect(persisted.engines).toContain('COPY_TRADE');
    expect(persisted.engines).toContain('LISTING_SNIPER');
    expect(Number(persisted.agent?.is_active_for_trading ?? 0)).toBe(0);
    expect(persisted.cfg?.strategy_key).not.toBe('my_custom_ai');
    expect(Number(persisted.cfg?.my_ai_requested ?? 0)).toBe(1);
  });

  it('concurrent all-five selections from two callers converge on one consistent state (no half-armed MY_AI)', async () => {
    const [a, b] = await Promise.all([
      setActiveTradingEngines(db, userId, ALL_FIVE as any, { auditSource: 'pt05_concurrent_a' }),
      setActiveTradingEngines(db, userId, ALL_FIVE as any, { auditSource: 'pt05_concurrent_b' }),
    ]);

    // Both callers get the same answer about MY_AI, whichever write landed last.
    expect(a.blockedEngines.map((x) => x.code)).toEqual(['MY_AI_UNTRAINED']);
    expect(b.blockedEngines.map((x) => x.code)).toEqual(['MY_AI_UNTRAINED']);
    expect(a.myAiReadiness.readyForTrading).toBe(false);
    expect(b.myAiReadiness.readyForTrading).toBe(false);

    const persisted = await readPersistedState();
    expect(persisted.engines).not.toContain('MY_AI');
    expect(Number(persisted.agent?.is_active_for_trading ?? 0)).toBe(0);
    expect(persisted.cfg?.strategy_key).not.toBe('my_custom_ai');

    // The executor-side readiness helper agrees with what the API told both callers.
    const readiness = await resolveMyAiReadiness(db, userId);
    expect(readiness.readyForTrading).toBe(false);
    expect(readiness.blockedCode).toBe('MY_AI_UNTRAINED');
    const state = await getActiveEngineState(db, userId);
    expect(state.myAiActive).toBe(false);
    expect(state.myAiSelectedButNotReady).toBe(true);
  });

  it('reset clears the stored intent and returns the untrained readiness verdict', async () => {
    await api('/api/trading/engines', 'POST', { engines: ['MY_AI'] }).catch(() => null);
    const res = await api('/api/my-ai/reset', 'POST');
    expect(res.status).toBe(200);
    expect(res.json.readiness?.blockedCode).toBe('MY_AI_UNTRAINED');
    expect(res.json.readiness?.readyForTrading).toBe(false);

    const persisted = await readPersistedState();
    expect(Number(persisted.cfg?.my_ai_requested ?? 0)).toBe(0);
    expect(Number(persisted.agent?.is_active_for_trading ?? 0)).toBe(0);
    expect(persisted.engines).not.toContain('MY_AI');
  });

  it('repairs a legacy row that was armed by the old engine selector (flag forced back to 0)', async () => {
    // Simulate the pre-fix damage: an untrained agent with is_active_for_trading = 1 already stored.
    await db.prepare(`UPDATE user_ai_agents SET is_active_for_trading = 1 WHERE user_id = ?`).bind(userId).run();
    await db.prepare(`UPDATE bot_configs SET strategy_key = 'my_custom_ai' WHERE user_id = ?`).bind(userId).run();

    const readRes = await api('/api/my-ai');
    expect(readRes.json.readiness?.isActiveForTrading).toBe(false);
    expect(readRes.json.readiness?.blockedCode).toBe('MY_AI_UNTRAINED');

    const persisted = await readPersistedState();
    expect(Number(persisted.agent?.is_active_for_trading ?? 0)).toBe(0);

    const engineState = await getActiveEngineState(db, userId);
    expect(engineState.myAiActive).toBe(false);
    expect(engineState.activeEngines).not.toContain('MY_AI');
  });
});

function enginesRef(blocked: unknown): string[] {
  if (!Array.isArray(blocked)) return [];
  return blocked.map((b) => String((b as { engine?: unknown }).engine ?? ''));
}
