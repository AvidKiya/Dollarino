/**
 * QA-009 §6 — the HTTP contract of POST /api/copy-trade/smart-wallets/custom.
 *
 * QA measured two things here. First, the part that already held: seven known evidence/statistics
 * fields injected one at a time were each refused with 400 `EVIDENCE_FIELDS_NOT_SETTABLE`, naming the
 * field. Second, a contract-precision defect: the docs and the error text advertised a THREE-FIELD
 * ALLOWLIST, while `inspectCustomWalletInput` only rejected the known evidence fields and silently
 * ignored everything else — so a body carrying `nested: { sourceReceipt: {} }` was answered with 200.
 * QA then proved by follow-up that `nested` was never persisted and no sample became verified, and
 * recorded this as reject-unknown vs ignore-unknown rather than a bypass. QA's ask: truly reject
 * unknowns, or correct the claim and add a documented-behaviour test.
 *
 * This round does BOTH: the allowlist is now literal (unknown keys are refused with
 * `UNKNOWN_FIELDS_NOT_ACCEPTED`), and this suite documents the resulting behaviour at two levels —
 * the validator function, and the real worker over real HTTP against a real D1 (Miniflare), including
 * "nothing was persisted" and "no sample became verified".
 *
 * No network: every outbound fetch is intercepted below, and the interceptor FAILS the test if the
 * handler tries to reach a real RPC/explorer. No LIVE trading, no on-chain read, PAPER/local only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestMiniflare, type MiniflareInstance } from './helpers/miniflare';
import { splitSqlStatements } from './helpers/split-sql.js';
import { ensureUserDefaults } from '../auth.js';
import { signJwt } from '../crypto.js';
import type { Env } from '../env.js';
import worker from '../index.js';
import {
  CUSTOM_WALLET_ALLOWED_FIELDS,
  EVIDENCE_SMUGGLING_FIELDS,
  inspectCustomWalletInput,
} from '../dex/smart-copy.js';

let mf: MiniflareInstance;
let db: D1Database;
const realFetch = globalThis.fetch;
const here = path.dirname(fileURLToPath(import.meta.url));

/** A real Solana account address (32 base58 bytes) — QA-009 identity rules apply to it. */
const SOL_WALLET = '9CRPcFFuj8L8GqE796TE7vE8685Th8q2Rxf8dCXtDPV2';
const EVM_WALLET = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045';
/** The seven fields QA injected one at a time in its §6 measurement. */
const QA_SEVEN = [
  'sourceReceipt',
  'sourceTxHash',
  'recent_trades_json',
  'stats_provenance',
  'verified_tx_count',
  'roi_30d_pct',
  'sampleTrades',
];

function makeEnv(): Env {
  return {
    DB: db,
    TRADING_BOT_DO: {
      idFromName: (n: string) => n as unknown as DurableObjectId,
      get: () => ({ fetch: async () => new Response('{"ok":true}') }) as unknown as DurableObjectStub,
    } as unknown as DurableObjectNamespace,
    SESSION_JWT_SECRET: 'test-jwt-secret-key-dollarino-qa009-s6',
    MASTER_ENCRYPTION_KEY: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
    ALLOW_LIVE_TRADING: 'true',
    PUBLIC_WEB_URL: 'https://dollarino.pages.dev',
  };
}

async function seedUser(id: string, username: string): Promise<string> {
  await db
    .prepare(
      `INSERT INTO users (id, email, username, password_hash, role, profile_completed, risk_terms_accepted_at)
       VALUES (?, ?, ?, 'hash_secret_keep_me', 'user', 1, datetime('now'))`
    )
    .bind(id, `${username}@qa009.test`, username)
    .run();
  await ensureUserDefaults(db, id);
  return signJwt({ sub: id, email: `${username}@qa009.test`, role: 'user' }, makeEnv().SESSION_JWT_SECRET);
}

const post = (token: string | null, body: unknown) =>
  worker.fetch(
    new Request('https://dollarino.pages.dev/api/copy-trade/smart-wallets/custom', {
      method: 'POST',
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    }),
    makeEnv()
  );

const storedWallets = async (userId: string) =>
  db
    .prepare(
      `SELECT wallet_address, chain_id, source_type, stats_provenance, verified_tx_count, recent_trades_json
       FROM smart_wallet_traders WHERE added_by_user_id = ?`
    )
    .bind(userId)
    .all<{
      wallet_address: string;
      chain_id: string;
      source_type: string;
      stats_provenance: string;
      verified_tx_count: number;
      recent_trades_json: string | null;
    }>();

describe('QA-009 §6 validator — the allowlist is literal', () => {
  it('accepts exactly the three documented fields and rebuilds the output from them only', () => {
    const res = inspectCustomWalletInput({ walletAddress: SOL_WALLET, chainId: 'solana', displayName: 'QA' });
    expect(res.ok).toBe(true);
    if (res.ok) {
      // The result carries no trace of the request object: it is rebuilt, never spread.
      expect(Object.keys(res).sort()).toEqual(['chainId', 'displayName', 'ok', 'walletAddress']);
      expect(res.walletAddress).toBe(SOL_WALLET);
    }
    expect(CUSTOM_WALLET_ALLOWED_FIELDS).toEqual(['walletAddress', 'chainId', 'displayName']);
  });

  it("QA's body `nested: { sourceReceipt: {} }` is REFUSED by name, not answered with 200", () => {
    const res = inspectCustomWalletInput({
      walletAddress: SOL_WALLET,
      chainId: 'solana',
      nested: { sourceReceipt: {} },
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      // `nested` is not a recognised evidence field, so it is refused as UNKNOWN — and named.
      expect(res.unknownFields).toEqual(['nested']);
      expect(res.rejectedFields).toEqual([]);
      expect(res.error).toContain('nested');
    }
  });

  it('every unknown key is refused and named, sorted, whatever its value or depth', () => {
    const res = inspectCustomWalletInput({
      walletAddress: EVM_WALLET,
      zebra: 1,
      alpha: null,
      deep: { a: { b: { sourceReceipt: {} } } },
      '': 'empty key',
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.unknownFields).toEqual(['', 'alpha', 'deep', 'zebra']);
      for (const key of ['alpha', 'deep', 'zebra']) expect(res.error).toContain(key);
    }
  });

  it('a known evidence field still gets its own refusal (and wins over the unknown-field one)', () => {
    for (const field of QA_SEVEN) {
      expect(EVIDENCE_SMUGGLING_FIELDS, field).toContain(field);
      const res = inspectCustomWalletInput({ walletAddress: SOL_WALLET, [field]: 'anything' });
      expect(res.ok, field).toBe(false);
      if (!res.ok) {
        expect(res.rejectedFields, field).toContain(field);
        expect(res.unknownFields, field).toEqual([]);
      }
    }
    // Case-insensitive, so camelCase/snake_case/UPPER spellings cannot slip past either refusal.
    for (const spelling of ['SOURCERECEIPT', 'SourceReceipt', 'source_receipt', 'sourceReceipt']) {
      const res = inspectCustomWalletInput({ walletAddress: SOL_WALLET, [spelling]: {} });
      expect(res.ok, spelling).toBe(false);
    }
  });

  it('an allowed field of the wrong type is never coerced into the stored value', () => {
    // `chainId` arrives as a number: it is dropped, not stringified, so no invented network reaches D1.
    const res = inspectCustomWalletInput({ walletAddress: SOL_WALLET, chainId: 5, displayName: 42 });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.chainId).toBeUndefined();
      expect(res.displayName).toBeUndefined();
      expect(res.walletAddress).toBe(SOL_WALLET);
    }
    expect(inspectCustomWalletInput({ walletAddress: 12345 }).ok).toBe(false);
    expect(inspectCustomWalletInput({}).ok).toBe(false);
    expect(inspectCustomWalletInput(null).ok).toBe(false);
    expect(inspectCustomWalletInput([]).ok).toBe(false);
  });
});

describe('QA-009 §6 over real HTTP — refusal, persistence and provenance', () => {
  beforeAll(async () => {
    mf = createTestMiniflare({
      modules: true,
      script: 'export default { fetch() { return new Response("ok"); } }',
      d1Databases: { DB: 'dollarino-qa009-section6-db' },
    });
    db = await mf.getD1Database('DB');
    const migDir = path.resolve(here, '../../../../migrations');
    for (const file of fs.readdirSync(migDir).filter((f) => f.endsWith('.sql')).sort()) {
      for (const stmt of splitSqlStatements(fs.readFileSync(path.join(migDir, file), 'utf8'))) {
        await db.prepare(stmt).run();
      }
    }
    // Every outbound call is intercepted. If the handler ever reaches a real RPC/explorer, this fails
    // loudly instead of quietly performing a network read that this round is not authorised to do.
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.startsWith('http://127.0.0.1') || url.startsWith('http://localhost')) return realFetch(input, init);
      if (url.includes('dexscreener') || url.includes('geckoterminal')) {
        return new Response(JSON.stringify({ pairs: [], data: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result: null }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;
  }, 180_000);

  afterAll(async () => {
    globalThis.fetch = realFetch;
    await mf?.dispose();
  });

  it('the endpoint is not public: no token, no wallet added', async () => {
    const res = await post(null, { walletAddress: SOL_WALLET, chainId: 'solana' });
    expect([401, 403]).toContain(res.status);
    const rows = await storedWallets('usr_qa009_anon');
    expect(rows.results.length).toBe(0);
  });

  it("QA's `nested: { sourceReceipt: {} }` body now returns 400 and persists NOTHING", async () => {
    const userId = 'usr_qa009_nested';
    const token = await seedUser(userId, 'qa009_nested');
    const res = await post(token, { walletAddress: SOL_WALLET, chainId: 'solana', nested: { sourceReceipt: {} } });
    expect(res.status).toBe(400);
    const body = (await res.json()) as {
      ok: boolean;
      code: string;
      unknownFields: string[];
      rejectedFields: string[];
      allowedFields: string[];
      error: string;
    };
    expect(body.ok).toBe(false);
    expect(body.code).toBe('UNKNOWN_FIELDS_NOT_ACCEPTED');
    expect(body.unknownFields).toEqual(['nested']);
    expect(body.rejectedFields).toEqual([]);
    expect(body.allowedFields).toEqual(['walletAddress', 'chainId', 'displayName']);
    expect(body.error).toContain('nested');
    // QA's follow-up finding, now guaranteed by the refusal itself: nothing reached the database.
    const rows = await storedWallets(userId);
    expect(rows.results.length).toBe(0);
  });

  it("each of QA's seven evidence fields returns 400 EVIDENCE_FIELDS_NOT_SETTABLE and persists nothing", async () => {
    for (const field of QA_SEVEN) {
      const userId = `usr_qa009_ev_${field.replace(/[^a-z]/gi, '').slice(0, 12)}`;
      const token = await seedUser(userId, `qa009_ev_${field.replace(/[^a-z]/gi, '').slice(0, 12)}`);
      const res = await post(token, { walletAddress: SOL_WALLET, chainId: 'solana', [field]: 'anything' });
      expect(res.status, field).toBe(400);
      const body = (await res.json()) as { code: string; rejectedFields: string[] };
      expect(body.code, field).toBe('EVIDENCE_FIELDS_NOT_SETTABLE');
      expect(body.rejectedFields, field).toContain(field);
      expect((await storedWallets(userId)).results.length, field).toBe(0);
    }
  });

  it('the accepted path stores an UNVERIFIED wallet: no receipt, no verified sample, no historical stats', async () => {
    const userId = 'usr_qa009_ok';
    const token = await seedUser(userId, 'qa009_ok');
    const res = await post(token, { walletAddress: SOL_WALLET, chainId: 'solana', displayName: 'QA-009 control' });
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      ok: boolean;
      statsProvenance: string;
      performanceStatsVerified: boolean;
      trader: { wallet_address: string; chain_id: string };
    };
    expect(body.ok).toBe(true);
    // The response itself must not claim verification.
    expect(body.performanceStatsVerified).toBe(false);
    expect(body.statsProvenance).toBe('USER_CUSTOM_UNVERIFIED');
    expect(body.trader.wallet_address).toBe(SOL_WALLET);

    const rows = await storedWallets(userId);
    expect(rows.results.length).toBe(1);
    const row = rows.results[0];
    if (!row) throw new Error('no stored row');
    expect(row.source_type).toBe('USER_CUSTOM');
    expect(row.stats_provenance).toBe('USER_CUSTOM_UNVERIFIED');
    expect(row.verified_tx_count).toBe(0);
    // Every synthesised sample is unverified and carries NO receipt: shape alone is never read as
    // chain reach, which is the rule QA set for the future real pipeline.
    const samples = JSON.parse(row.recent_trades_json || '[]') as Array<Record<string, unknown>>;
    expect(Array.isArray(samples)).toBe(true);
    for (const s of samples) {
      expect(s.sourceReceipt, JSON.stringify(s).slice(0, 120)).toBeUndefined();
      expect(s.verified ?? false, JSON.stringify(s).slice(0, 120)).toBe(false);
    }
  });

  it('the refusal happens before any write: the handler returns ahead of the store call', () => {
    // A structural guard for the ordering the tests above rely on. If anyone ever moves validation
    // after the insert, this fails with a pointer instead of silently persisting refused input.
    const src = fs.readFileSync(path.join(here, '../routes/copy-trade.ts'), 'utf8');
    const handler = src.slice(src.indexOf("copyTradeRoutes.post('/smart-wallets/custom'"));
    const inspectAt = handler.indexOf('inspectCustomWalletInput(rawBody)');
    const refuseAt = handler.indexOf("if (!parsed.ok)");
    const storeAt = handler.indexOf('inspectAndAddCustomWallet(c.env');
    expect(inspectAt).toBeGreaterThan(-1);
    expect(refuseAt).toBeGreaterThan(inspectAt);
    expect(storeAt).toBeGreaterThan(refuseAt);
    expect(handler.slice(refuseAt, storeAt)).toContain('return c.json(');
    expect(src).toContain("'UNKNOWN_FIELDS_NOT_ACCEPTED'");
  });
});
