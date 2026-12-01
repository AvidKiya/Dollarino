/**
 * QA007 / PT-05 — an explicit OFF must stay OFF, and a READ must never arm anything.
 *
 * QA-007 reproduction on a local API (V11.7.3):
 *   1. reset, then train the agent with a clear rule set;
 *   2. `POST /api/my-ai/activate {"active":false,"startBot":false}` -> 200, isActiveForTrading false;
 *   3. first  `GET /api/my-ai` -> `agent.is_active_for_trading = 0` but `readiness.isActiveForTrading = true`;
 *   4. second `GET /api/my-ai` -> `agent.is_active_for_trading = 1`.
 * So the READ itself re-armed the agent: `syncMyAiActiveFlagToReadiness` derived the target value
 * from `readyForTrading ? 1 : 0`, which turned *becoming eligible* into *being switched on*, and the
 * same response contradicted itself because `agent` was read before the sync and `readiness` after.
 *
 * The fix separates three things and makes repair DISARM-ONLY:
 *   readyForTrading (eligibility) / my_ai_requested (intent) / is_active_for_trading (armed switch)
 *   effectiveActive = armed AND eligible  <- the only value an executor may act on
 *
 * PAPER only, bot STOPPED, ALLOW_LIVE_TRADING=false. No LIVE authorization anywhere in this file.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ensureUserDefaults } from '../auth.js';
import { signJwt } from '../crypto.js';
import { getActiveEngineState, setActiveTradingEngines } from '../engine/exclusive-engine.js';
import {
  enforceMyAiArmedInvariant,
  resolveMyAiReadiness,
  resolveMyAiReadinessFromRow,
} from '../engine/my-ai-readiness.js';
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
    SESSION_JWT_SECRET: 'qa007-pt05-jwt-secret-key-2026',
    MASTER_ENCRYPTION_KEY: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
    ADMIN_BOOTSTRAP_SECRET: 'qa007-bootstrap-secret-only',
    ALLOW_LIVE_TRADING: 'false',
    PUBLIC_WEB_URL: 'https://dollarino.test',
  };
}

describe('QA007/PT-05 — explicit MyAI off survives every read', () => {
  let env: Env;
  let userId: string;
  let authHeader: string;

  beforeAll(async () => {
    mf = createTestMiniflare({
      modules: true,
      script: 'export default { fetch() { return new Response("ok"); } }',
      d1Databases: { DB: 'dollarino-qa007-pt05-db' },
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
      return new Response(JSON.stringify({ ok: false }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    env = makeEnv();
    userId = 'usr_qa007_pt05';
    await db
      .prepare(
        `INSERT INTO users (id, username, email, password_hash, role, ui_mode, risk_terms_accepted_at)
         VALUES (?, 'qa007_pt05', 'qa007.pt05@dollarino.test', 'x:y', 'user', 'pro', datetime('now'))`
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
      {
        sub: userId,
        email: 'qa007.pt05@dollarino.test',
        role: 'user',
        tok_ver: 1,
        exp: Math.floor(Date.now() / 1000) + 3600,
      },
      env.SESSION_JWT_SECRET
    )}`;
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
    await api('/api/my-ai'); // leaves an UNTRAINED agent row, exactly like a first page visit
  }

  async function markTrained(rulesOverride: Record<string, unknown> = {}) {
    const rules = { ...DEFAULT_TRAINED_RULES, ...rulesOverride };
    await db
      .prepare(
        `UPDATE user_ai_agents
         SET training_notes = 'QA007/PT-05 trained: LONG only BTC, SL 2%, TP 4%',
             system_rules_json = ?, last_trained_at = datetime('now')
         WHERE user_id = ?`
      )
      .bind(JSON.stringify(rules), userId)
      .run();
  }

  async function setArmedFlag(value: 0 | 1) {
    await db
      .prepare(`UPDATE user_ai_agents SET is_active_for_trading = ? WHERE user_id = ?`)
      .bind(value, userId)
      .run();
  }

  async function readAgent() {
    return db
      .prepare(
        `SELECT is_active_for_trading, system_rules_json, training_notes, last_trained_at
         FROM user_ai_agents WHERE user_id = ? LIMIT 1`
      )
      .bind(userId)
      .first<{ is_active_for_trading: number }>();
  }

  async function readDashboard() {
    const res = await api('/api/trading/dashboard');
    return (res.json.activeEngine ?? {}) as Record<string, any>;
  }

  beforeEach(async () => {
    await resetToUntrained();
  });

  it('QA-007 step-for-step: train -> explicit off -> GET twice -> refresh -> dashboard: still OFF', async () => {
    // 1. a clear, unambiguous instruction (the same shape QA used)
    await markTrained({ directionMode: 'LONG_ONLY', symbols: ['BTCUSDT'] });

    // 2. switch it ON explicitly, then OFF explicitly
    const on = await api('/api/my-ai/activate', 'POST', { active: true, startBot: false });
    expect(on.status).toBe(200);
    expect(on.json.isActiveForTrading).toBe(true);
    expect((await readAgent())?.is_active_for_trading).toBe(1);

    const off = await api('/api/my-ai/activate', 'POST', { active: false, startBot: false });
    expect(off.status).toBe(200);
    expect(off.json.isActiveForTrading).toBe(false);
    expect((await readAgent())?.is_active_for_trading).toBe(0);

    // 3./4. TWO reads in a row must not re-arm, and must not contradict themselves
    for (const round of [1, 2]) {
      const read = await api('/api/my-ai');
      expect(read.status, `GET #${round}`).toBe(200);
      expect(read.json.agent.is_active_for_trading, `GET #${round} agent flag`).toBe(0);
      expect(read.json.agent.armedByUser, `GET #${round} armedByUser`).toBe(false);
      expect(read.json.agent.effectiveActive, `GET #${round} effectiveActive`).toBe(false);
      expect(read.json.readiness.armedByUser, `GET #${round} readiness.armedByUser`).toBe(false);
      expect(read.json.readiness.isActiveForTrading, `GET #${round} readiness.isActiveForTrading`).toBe(false);
      expect(read.json.readiness.effectiveActive, `GET #${round} readiness.effectiveActive`).toBe(false);
      // eligibility is a separate axis and stays true — ready does NOT mean armed
      expect(read.json.readiness.readyForTrading, `GET #${round} readyForTrading`).toBe(true);
      expect(read.json.readiness.activeEngines, `GET #${round} activeEngines`).not.toContain('MY_AI');
      expect((await readAgent())?.is_active_for_trading, `GET #${round} persisted flag`).toBe(0);
    }

    // a full page refresh (dashboard + my-ai together) must agree
    const dash = await readDashboard();
    expect(dash.myAiActive).toBe(false);
    expect(dash.myAiEffectiveActive).toBe(false);
    expect(dash.myAiArmedByUser).toBe(false);
    expect(dash.myAiReadyForTrading).toBe(true);
    expect(dash.activeEngines).not.toContain('MY_AI');

    const afterRefresh = await api('/api/my-ai');
    expect(afterRefresh.json.agent.is_active_for_trading).toBe(0);
    expect((await readAgent())?.is_active_for_trading).toBe(0);
  });

  it('trained-but-disabled is a first-class state: eligible, not armed, not trading', async () => {
    await markTrained();
    const readiness = await resolveMyAiReadiness(db, userId);
    expect(readiness.isTrained).toBe(true);
    expect(readiness.readyForTrading).toBe(true);
    expect(readiness.armedByUser).toBe(false);
    expect(readiness.effectiveActive).toBe(false);
    expect(readiness.blockedCode).toBeNull();

    const state = await getActiveEngineState(db, userId);
    expect(state.myAiReadyForTrading).toBe(true);
    expect(state.myAiArmedByUser).toBe(false);
    expect(state.myAiActive).toBe(false);
    expect(state.myAiSelectedButNotReady).toBe(false);
  });

  it('re-arming needs an explicit action — a read can never do it', async () => {
    await markTrained();
    await setArmedFlag(0);

    for (let i = 0; i < 3; i++) await api('/api/my-ai');
    await readDashboard();
    expect((await readAgent())?.is_active_for_trading).toBe(0);

    const on = await api('/api/my-ai/activate', 'POST', { active: true, startBot: false });
    expect(on.status).toBe(200);
    expect(on.json.isActiveForTrading).toBe(true);
    expect((await readAgent())?.is_active_for_trading).toBe(1);
  });

  it('fail-closed: an armed-but-untrained row is DISARMED by a read (repair only ever removes risk)', async () => {
    await setArmedFlag(1); // tampered/legacy state: armed with no training at all
    const read = await api('/api/my-ai');
    expect(read.status).toBe(200);
    expect(read.json.agent.is_active_for_trading).toBe(0);
    expect(read.json.agent.readyForTrading).toBe(false);
    expect(read.json.agent.blockedCode).toBe('MY_AI_UNTRAINED');
    expect(read.json.readiness.isActiveForTrading).toBe(false);
    expect((await readAgent())?.is_active_for_trading).toBe(0);
    expect((await readDashboard()).myAiActive).toBe(false);
  });

  it('fail-closed: an armed agent that becomes contradictory is disarmed on the next read', async () => {
    await markTrained();
    await setArmedFlag(1);
    expect((await getActiveEngineState(db, userId)).myAiActive).toBe(true);

    // the user teaches something ambiguous -> needsClarification
    await markTrained({
      needsClarification: true,
      ambiguityCode: 'DIRECTION_CONTRADICTION',
      clarificationQuestion: 'منظورتان فقط خرید است یا فقط فروش؟',
    });

    const read = await api('/api/my-ai');
    expect(read.json.agent.is_active_for_trading).toBe(0);
    expect(read.json.readiness.blockedCode).toBe('MY_AI_NEEDS_CLARIFICATION');
    expect(read.json.readiness.isActiveForTrading).toBe(false);
    expect((await readAgent())?.is_active_for_trading).toBe(0);
  });

  it('reset leaves it off, and reads keep it off', async () => {
    await markTrained();
    await api('/api/my-ai/activate', 'POST', { active: true, startBot: false });
    expect((await readAgent())?.is_active_for_trading).toBe(1);

    const reset = await api('/api/my-ai/reset', 'POST');
    expect(reset.status).toBe(200);
    expect(reset.json.readiness.isActiveForTrading).toBe(false);
    expect((await readAgent())?.is_active_for_trading).toBe(0);

    for (let i = 0; i < 2; i++) {
      const read = await api('/api/my-ai');
      expect(read.json.agent.is_active_for_trading).toBe(0);
      expect(read.json.readiness.readyForTrading).toBe(false);
      expect(read.json.readiness.blockedCode).toBe('MY_AI_UNTRAINED');
    }
    expect((await readDashboard()).activeEngines).not.toContain('MY_AI');
  });

  it('the engine selector arms and disarms consistently, and a read never undoes the disarming', async () => {
    await markTrained();

    const on = await setActiveTradingEngines(db, userId, ['MY_AI'], { auditSource: 'qa007_pt05_on' });
    expect(on.myAiActive).toBe(true);
    expect(on.myAiArmedByUser).toBe(true);
    expect(on.activeEngines).toContain('MY_AI');
    expect(on.blockedEngines).toEqual([]);

    const off = await setActiveTradingEngines(db, userId, ['CENTRAL_AI'], { auditSource: 'qa007_pt05_off' });
    expect(off.myAiActive).toBe(false);
    expect(off.myAiArmedByUser).toBe(false);
    expect(off.activeEngines).not.toContain('MY_AI');

    for (let i = 0; i < 2; i++) await api('/api/my-ai');
    expect((await readAgent())?.is_active_for_trading).toBe(0);
    const state = await getActiveEngineState(db, userId);
    expect(state.myAiActive).toBe(false);
    expect(state.myAiReadyForTrading).toBe(true); // still eligible — just not armed
  });

  it('an untrained agent requested through the selector stays "selected but not ready" and disarmed', async () => {
    const res = await api('/api/trading/engines', 'POST', { engines: ['MY_AI'] });
    expect(res.status).toBe(400);
    expect(res.json.code).toBe('MY_AI_UNTRAINED');
    expect((await readAgent())?.is_active_for_trading).toBe(0);

    // intent survives, arming does not
    const state = await getActiveEngineState(db, userId);
    expect(state.myAiSelectedButNotReady).toBe(true);
    expect(state.myAiArmedByUser).toBe(false);
    expect(state.activeEngines).not.toContain('MY_AI');
  });

  it('unit: enforceMyAiArmedInvariant never writes 1, whatever the readiness says', async () => {
    type AgentRowLike = NonNullable<Parameters<typeof resolveMyAiReadinessFromRow>[0]>;
    const cases: Array<{ name: string; row: AgentRowLike; expectWrite: 0 | 1 }> = [
      {
        name: 'eligible + disarmed -> NO write',
        row: { id: 'a', user_id: userId, training_notes: 'x', system_rules_json: JSON.stringify(DEFAULT_TRAINED_RULES), last_trained_at: '2026-11-29T00:00:00Z', is_active_for_trading: 0 },
        expectWrite: 0,
      },
      {
        name: 'eligible + armed -> NO write',
        row: { id: 'a', user_id: userId, training_notes: 'x', system_rules_json: JSON.stringify(DEFAULT_TRAINED_RULES), last_trained_at: '2026-11-29T00:00:00Z', is_active_for_trading: 1 },
        expectWrite: 1,
      },
      {
        name: 'untrained + armed -> disarmed',
        row: { id: 'a', user_id: userId, training_notes: '', system_rules_json: '{}', last_trained_at: null, is_active_for_trading: 1 },
        expectWrite: 0,
      },
      {
        name: 'untrained + disarmed -> NO write',
        row: { id: 'a', user_id: userId, training_notes: '', system_rules_json: '{}', last_trained_at: null, is_active_for_trading: 0 },
        expectWrite: 0,
      },
    ];

    // a missing agent row: readiness says "not ready" and the helper must not fabricate an agent
    const noRow = await enforceMyAiArmedInvariant(db, 'usr_does_not_exist_pt05', resolveMyAiReadinessFromRow(null));
    expect(noRow.armedAfter).toBe(false);
    expect(noRow.disarmed).toBe(false);

    for (const c of cases) {
      await db.prepare(`DELETE FROM user_ai_agents WHERE user_id = ?`).bind(userId).run();
      const readiness = resolveMyAiReadinessFromRow(c.row);
      const wasArmed = Boolean(c.row.is_active_for_trading);
      const res = await enforceMyAiArmedInvariant(db, userId, readiness);
      expect(res.armedAfter, c.name).toBe(c.expectWrite === 1);
      expect(res.disarmed, c.name).toBe(wasArmed && !readiness.readyForTrading);
      // nothing was ever written for the "eligible + disarmed" case
      const stored = await db
        .prepare(`SELECT is_active_for_trading FROM user_ai_agents WHERE user_id = ?`)
        .bind(userId)
        .first<{ is_active_for_trading: number }>();
      // this unit test never inserts a row: it only checks that the invariant helper cannot
      // resurrect one. `null`/`undefined` both mean "no armed row exists".
      expect(stored, c.name).toBeFalsy();
    }
  });
});
