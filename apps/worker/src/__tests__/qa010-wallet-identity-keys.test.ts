/**
 * QA-010 / QA009-TONSQL (P2, anti-fraud) — the shared-wallet check must equate every spelling of ONE
 * identity and never equate two different wallets.
 *
 * QA-010 reproduced the false NEGATIVE that QA-009 left open and explicitly recorded as a limitation:
 *
 *   stored   trust_wallet_ton = 'EQAj/DS48LnBwrej+dHmpMiy1efxo8a50uT3ocO12OL0prpL'   (user-friendly)
 *   incoming                   '0:23fc34b8f0b9c1c2b7a3f9d1e6a4c8b2d5e7f1a3c6b9d2e4f7a1c3b5d8e2f4a6' (raw)
 *   -> 0 matches, expected 1
 *
 * One TON account therefore walked straight through the duplicate-wallet referral check, because no SQL
 * string comparison converts between TON's spellings. QA's answer to "it behaved the same before" was that
 * being pre-existing does not make it closed; this suite is the closure.
 *
 * Layers proven here:
 *   1. `tonIdentityForms` — the expansion itself: one identity, all spellings, no cross-identity overlap;
 *   2. the REAL route `POST /api/trustwallet/connect` on a real D1 (Miniflare) with the real schema —
 *      the canonical key is stored with the raw text, and the fraud flag really lands on the referral row;
 *   3. LEGACY rows (raw text, NULL keys, i.e. written before migration 0062) are still matched, so the
 *      fix does not depend on a backfill;
 *   4. the QA-009 false POSITIVE stays closed: a case-flipped Solana or Tron address flags nobody;
 *   5. disconnect clears the keys, so a cleared wallet cannot keep matching through a stale key.
 *
 * PAPER/local only. No LIVE authorization, no payment, no outbound network: `fetch` is stubbed and every
 * call it receives is recorded and asserted empty where the path must not leave the process.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ensureUserDefaults, resetPrivilegedUserAccountToFreshState } from '../auth.js';
import { signJwt } from '../crypto.js';
import { canonicalWalletIdentity, tonIdentityForms, walletSlotMatchForms } from '../dex/chain-address-identity.js';
import { isValidTon } from '../routes/trustwallet.js';
import {
  buildWalletLookupMatch,
  computeWalletIdentityKeys,
  WALLET_MATCH_SENTINEL,
} from '../services/wallet-identity-keys.js';
import type { Env } from '../env.js';
import worker from '../index.js';
import { createTestMiniflare, type MiniflareInstance } from './helpers/miniflare';
import { splitSqlStatements } from './helpers/split-sql';

const here = path.dirname(fileURLToPath(import.meta.url));
const srcDir = path.resolve(here, '..');
const read = (rel: string) => fs.readFileSync(path.join(srcDir, rel), 'utf8');

const JWT_SECRET = 'qa010-ton-identity-jwt-secret-min-32-chars';

/** ONE TON account in the spellings a user, an explorer and a wallet each produce. */
const TON_FRIENDLY = 'EQAj/DS48LnBwrej+dHmpMiy1efxo8a50uT3ocO12OL0prpL';
const TON_FRIENDLY_URL = 'EQAj_DS48LnBwrej-dHmpMiy1efxo8a50uT3ocO12OL0prpL';
const TON_RAW = '0:23fc34b8f0b9c1c2b7a3f9d1e6a4c8b2d5e7f1a3c6b9d2e4f7a1c3b5d8e2f4a6';
/** A DIFFERENT TON account. */
const TON_OTHER_RAW = '0:' + 'ab'.repeat(32);

const SOL_A = '9CRPcFFuj8L8GqE796TE7vE8685Th8q2Rxf8dCXtDPV2';
const SOL_B = '9cRPcFFuj8L8GqE796TE7vE8685Th8q2Rxf8dCXtDPV2';
const TRON_A = 'T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb';
const TRON_FLIPPED = 't9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb';
const EVM_A = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045';

let mf: MiniflareInstance;
let db: D1Database;
let env: Env;
const realFetch = globalThis.fetch;
let outboundCalls: string[] = [];

function buildEnv(d1: D1Database): Env {
  return {
    DB: d1,
    TRADING_BOT_DO: {
      idFromName: () => ({ toString: () => 'qa010-ton' } as unknown as DurableObjectId),
      get: () => ({ fetch: async () => new Response('{"ok":true}', { status: 200 }) }) as unknown as DurableObjectStub,
    } as unknown as DurableObjectNamespace,
    SESSION_JWT_SECRET: JWT_SECRET,
    MASTER_ENCRYPTION_KEY: 'qa010-master-key-32-chars-minimum-ok',
    ALLOW_LIVE_TRADING: 'false',
    PUBLIC_WEB_URL: 'https://dollarino.test',
  } as unknown as Env;
}

const mkUser = async (id: string) => {
  await db
    .prepare(
      `INSERT INTO users (id, username, email, password_hash, role, ui_mode, risk_terms_accepted_at, email_verified)
       VALUES (?, ?, ?, 'x:y', 'user', 'pro', datetime('now'), 1)`
    )
    .bind(id, id, `${id}@qa010.test`)
    .run();
  await ensureUserDefaults(db, id);
  return signJwt(
    { sub: id, email: `${id}@qa010.test`, role: 'user', tok_ver: 1, exp: Math.floor(Date.now() / 1000) + 3600 },
    JWT_SECRET
  );
};

/** The connecting user is the referred side of a referral, which is what the fraud flag lands on. */
const mkReferral = async (referredId: string, referrerId: string) => {
  await db
    .prepare(
      `INSERT INTO referrals (id, referrer_user_id, referred_user_id, referral_code, status)
       VALUES (?, ?, ?, ?, 'REGISTERED')`
    )
    .bind(`ref_${referredId}`, referrerId, referredId, `CODE_${referredId}`.toUpperCase())
    .run();
};

const referralState = async (referredId: string) =>
  db
    .prepare(`SELECT fraud_flag, status, fraud_reason FROM referrals WHERE referred_user_id = ?`)
    .bind(referredId)
    .first<{ fraud_flag: number; status: string; fraud_reason: string | null }>();

const walletRow = async (id: string) =>
  db
    .prepare(
      `SELECT trust_wallet_address, trust_wallet_tron, trust_wallet_solana, trust_wallet_ton,
              trust_wallet_evm_key, trust_wallet_tron_key, trust_wallet_solana_key, trust_wallet_ton_key
       FROM users WHERE id = ?`
    )
    .bind(id)
    .first<Record<string, string | null>>();

const api = async (token: string, url: string, body?: unknown, method = 'POST') => {
  const res = await worker.fetch(
    new Request(`https://dollarino.test${url}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),
    env
  );
  return { status: res.status, json: (await res.json().catch(() => ({}))) as Record<string, unknown> };
};

beforeAll(async () => {
  mf = createTestMiniflare({
    modules: true,
    script: 'export default { fetch() { return new Response("ok"); } }',
    d1Databases: { DB: 'dollarino-qa010-ton-db' },
  });
  db = await mf.getD1Database('DB');
  const migDir = path.resolve(here, '../../../../migrations');
  for (const file of fs.readdirSync(migDir).filter((f) => f.endsWith('.sql')).sort()) {
    for (const stmt of splitSqlStatements(fs.readFileSync(path.join(migDir, file), 'utf8'))) {
      await db.prepare(stmt).run();
    }
  }
  env = buildEnv(db);
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    outboundCalls.push(url);
    return new Response(JSON.stringify({ ok: true, jsonrpc: '2.0', result: { value: 0 } }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as unknown as typeof fetch;
}, 240_000);

afterAll(async () => {
  globalThis.fetch = realFetch;
  await mf?.dispose();
});

beforeEach(() => {
  outboundCalls = [];
});

/* --------------------------------------------------------------------- 1. the expansion itself */

describe('QA009-TONSQL — tonIdentityForms enumerates one identity and never two', () => {
  it('every spelling of ONE account is present, in both alphabets and both bounceable tags', () => {
    const forms = tonIdentityForms(TON_FRIENDLY);
    expect(forms).toContain(TON_FRIENDLY);
    expect(forms).toContain(TON_FRIENDLY_URL);
    expect(forms).toContain(TON_RAW);
    expect(forms).toContain(TON_RAW.toUpperCase());
    // 2 raw hex cases + 4 tag bytes x 2 alphabets, minus the spellings whose base64 and base64url
    // encodings are identical (they contain neither `+`/`/` nor `-`/`_`), which a Set collapses.
    expect(forms.length).toBeGreaterThanOrEqual(6);
    expect(forms.length).toBeLessThanOrEqual(10);
    expect(new Set(forms).size).toBe(forms.length);
    for (const f of forms) {
      expect(canonicalWalletIdentity('ton', f).canonical, f).toBe(`ton:0:${'23fc34b8f0b9c1c2b7a3f9d1e6a4c8b2d5e7f1a3c6b9d2e4f7a1c3b5d8e2f4a6'}`);
    }
  });

  it('the raw spelling expands to the SAME set (the equivalence is symmetric)', () => {
    expect([...tonIdentityForms(TON_RAW)].sort()).toEqual([...tonIdentityForms(TON_FRIENDLY)].sort());
  });

  it('two different accounts have disjoint spelling sets — no false merge is possible', () => {
    const a = tonIdentityForms(TON_FRIENDLY);
    const b = tonIdentityForms(TON_OTHER_RAW);
    expect(a.filter((x) => b.includes(x))).toEqual([]);
    expect(b.length).toBeGreaterThanOrEqual(6);
    for (const f of b) expect(canonicalWalletIdentity('ton', f).canonical).toBe(`ton:0:${'ab'.repeat(32)}`);
  });

  it('an invalid value is returned as ONE exact form: no guessing, no expansion', () => {
    expect(tonIdentityForms('not-a-ton-address')).toEqual(['not-a-ton-address']);
    expect(tonIdentityForms('EQBroken')).toEqual(['EQBroken']);
    expect(tonIdentityForms('')).toEqual([]);
    expect(tonIdentityForms(null)).toEqual([]);
    expect(tonIdentityForms(42)).toEqual([]);
  });

  it('slot match forms: EVM folds hex case, base58 slots stay exact, TON expands', () => {
    expect(walletSlotMatchForms('evm', EVM_A).legacyForms).toEqual([EVM_A.toLowerCase()]);
    expect(walletSlotMatchForms('tron', TRON_A).legacyForms).toEqual([TRON_A]);
    expect(walletSlotMatchForms('solana', SOL_A).legacyForms).toEqual([SOL_A]);
    expect(walletSlotMatchForms('ton', TON_RAW).legacyForms.length).toBe(10);
    expect(walletSlotMatchForms('ton', null)).toEqual({ key: null, legacyForms: [] });
    // one key per wallet, whatever the spelling
    expect(walletSlotMatchForms('ton', TON_RAW).key).toBe(walletSlotMatchForms('ton', TON_FRIENDLY).key);
    expect(walletSlotMatchForms('evm', EVM_A).key).toBe(walletSlotMatchForms('evm', EVM_A.toUpperCase()).key);
    expect(walletSlotMatchForms('solana', SOL_A).key).not.toBe(walletSlotMatchForms('solana', SOL_B).key);
  });

  // Dev find next to QA009-TONSQL: the INPUT layer refused spellings the identity layer accepts, which is
  // one of the ways a wallet ends up stored in one spelling and compared in another.
  it('isValidTon now accepts every spelling the identity layer canonicalises', () => {
    const accepted = [
      TON_FRIENDLY, // standard base64, contains + and /
      TON_FRIENDLY_URL, // base64url
      TON_RAW, // raw workchain 0
      '0:' + 'ab'.repeat(32),
      '-1:' + 'cd'.repeat(32), // masterchain raw
      'EQDI9KHZK35QY/Go1MK55/OhXYwrTm8anTx7Xi+KTRybbquf', // one of this product's own curated seeds
      'UQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAJKZ', // structurally valid, checksum not checked here
    ];
    for (const v of accepted) expect(isValidTon(v), v).toBe(true);

    const rejected = ['', '   ', 'EQtooshort', 'EQ' + 'A'.repeat(47), 'not-a-ton-address', '1:' + 'zz'.repeat(32),
      TON_FRIENDLY.slice(0, 47)];
    for (const v of rejected) expect(isValidTon(v), v).toBe(false);

    // and every accepted friendly spelling of ONE account canonicalises to ONE identity
    for (const v of [TON_FRIENDLY, TON_FRIENDLY_URL, TON_RAW]) {
      expect(canonicalWalletIdentity('ton', v).canonical, v).toBe(
        'ton:0:23fc34b8f0b9c1c2b7a3f9d1e6a4c8b2d5e7f1a3c6b9d2e4f7a1c3b5d8e2f4a6'
      );
    }
  });

  it('the sentinel can never equal a computed key, so an empty column cannot match', () => {
    const keys = computeWalletIdentityKeys({ evm: EVM_A, tron: TRON_A, solana: SOL_A, ton: TON_RAW });
    expect(Object.values(keys)).not.toContain(WALLET_MATCH_SENTINEL);
    expect(computeWalletIdentityKeys({})).toEqual({ evm: null, tron: null, solana: null, ton: null });
  });
});

/* ------------------------------------------------- 2. the real route, the real schema, the real flag */

describe('QA009-TONSQL — POST /api/trustwallet/connect stores the key and the fraud check fires', () => {
  it('connecting stores the canonical key next to the raw text, for every slot supplied', async () => {
    const token = await mkUser('usr_ton_a');
    const res = await api(token, '/api/trustwallet/connect', {
      tonAddress: TON_FRIENDLY,
      solanaAddress: SOL_A,
      evmAddress: EVM_A,
      tronAddress: TRON_A,
    });
    expect(res.status, JSON.stringify(res.json)).toBe(200);

    const row = await walletRow('usr_ton_a');
    expect(row?.trust_wallet_ton).toBe(TON_FRIENDLY); // the text the user sent is preserved verbatim
    expect(row?.trust_wallet_ton_key).toBe('id:ton:0:23fc34b8f0b9c1c2b7a3f9d1e6a4c8b2d5e7f1a3c6b9d2e4f7a1c3b5d8e2f4a6');
    expect(row?.trust_wallet_solana_key).toBe(`id:solana:${SOL_A}`);
    expect(row?.trust_wallet_evm_key).toBe(`id:evm:0x${EVM_A.slice(2).toLowerCase()}`);
    expect(row?.trust_wallet_tron_key).toBe(`id:tron:${TRON_A}`);
    // identity is computed locally (base58/base64/bech32 + CRC in-process): nothing was fetched
    expect(outboundCalls).toEqual([]);
  });

  it('a SECOND account presenting the same TON account in RAW form is flagged (this was 0 matches before)', async () => {
    const token = await mkUser('usr_ton_b');
    await mkReferral('usr_ton_b', 'usr_ton_a');

    const res = await api(token, '/api/trustwallet/connect', { tonAddress: TON_RAW });
    expect(res.status, JSON.stringify(res.json)).toBe(200);

    const ref = await referralState('usr_ton_b');
    expect(ref?.fraud_flag).toBe(1);
    expect(ref?.status).toBe('FLAGGED_DUPLICATE');
    expect(ref?.fraud_reason).toBe('SHARED_TRUST_WALLET_SELF_REFERRAL');
  });

  it('a THIRD spelling (base64url) of the same account is flagged too', async () => {
    const token = await mkUser('usr_ton_c');
    await mkReferral('usr_ton_c', 'usr_ton_a');
    await api(token, '/api/trustwallet/connect', { tonAddress: TON_FRIENDLY_URL });
    expect((await referralState('usr_ton_c'))?.fraud_flag).toBe(1);
  });

  it('a DIFFERENT TON account is not flagged — the expansion never merges identities', async () => {
    const token = await mkUser('usr_ton_d');
    await mkReferral('usr_ton_d', 'usr_ton_a');
    await api(token, '/api/trustwallet/connect', { tonAddress: TON_OTHER_RAW });
    const ref = await referralState('usr_ton_d');
    expect(ref?.fraud_flag).toBe(0);
    expect(ref?.status).toBe('REGISTERED');
  });

  it('QA-009 stays closed: a case-flipped Solana or Tron address flags nobody', async () => {
    const solToken = await mkUser('usr_ton_sol_flip');
    await mkReferral('usr_ton_sol_flip', 'usr_ton_a');
    await api(solToken, '/api/trustwallet/connect', { solanaAddress: SOL_B });
    expect((await referralState('usr_ton_sol_flip'))?.fraud_flag).toBe(0);

    const tronToken = await mkUser('usr_ton_tron_flip');
    await mkReferral('usr_ton_tron_flip', 'usr_ton_a');
    const tronRes = await api(tronToken, '/api/trustwallet/connect', { tronAddress: TRON_FLIPPED });
    // a case-flipped base58check address is not a valid Tron address at all: rejected, never matched
    expect([200, 400]).toContain(tronRes.status);
    expect((await referralState('usr_ton_tron_flip'))?.fraud_flag).toBe(0);
  });

  it('the identical Solana address IS still flagged (positive control, so the query is not merely disabled)', async () => {
    const token = await mkUser('usr_ton_sol_same');
    await mkReferral('usr_ton_sol_same', 'usr_ton_a');
    await api(token, '/api/trustwallet/connect', { solanaAddress: SOL_A });
    expect((await referralState('usr_ton_sol_same'))?.fraud_flag).toBe(1);
  });

  it('an EVM address in a different case spelling is ONE wallet and is still flagged', async () => {
    const token = await mkUser('usr_ton_evm_case');
    await mkReferral('usr_ton_evm_case', 'usr_ton_a');
    const res = await api(token, '/api/trustwallet/connect', { evmAddress: EVM_A.toLowerCase() });
    expect(res.status, JSON.stringify(res.json)).toBe(200);
    expect((await referralState('usr_ton_evm_case'))?.fraud_flag).toBe(1);
    // the stored text keeps the spelling the user sent; only the KEY is canonical
    const row = await walletRow('usr_ton_evm_case');
    expect(row?.trust_wallet_address).toBe(EVM_A.toLowerCase());
    expect(row?.trust_wallet_evm_key).toBe(`id:evm:0x${EVM_A.slice(2).toLowerCase()}`);
  });

  it('the EVM input layer still refuses a 0X prefix — documented, not the identity defect', async () => {
    // `isValidEvm` requires a literal lowercase `0x`, so `0X…` is rejected at the door with 400 and never
    // stored. That is input strictness (it fails closed), NOT the QA009-TONSQL class of bug: nothing is
    // matched wrongly, the request is simply refused. Recorded so it is not mistaken for one later.
    const token = await mkUser('usr_ton_evm_0x');
    await mkReferral('usr_ton_evm_0x', 'usr_ton_a');
    const res = await api(token, '/api/trustwallet/connect', { evmAddress: EVM_A.toUpperCase() });
    expect(res.status).toBe(400);
    expect((await referralState('usr_ton_evm_0x'))?.fraud_flag).toBe(0);
    expect((await walletRow('usr_ton_evm_0x'))?.trust_wallet_address).toBeNull();
  });

  it('disconnect clears the keys with the text, so a cleared wallet stops matching', async () => {
    // an account no other user in this suite holds, so "not flagged" can only mean the cleared row stopped
    // matching (usr_ton_d connected TON_OTHER_RAW above and would otherwise be the match)
    const dedicated = '0:' + 'ef'.repeat(32);
    const token = await mkUser('usr_ton_disc');
    await api(token, '/api/trustwallet/connect', { tonAddress: dedicated });
    expect((await walletRow('usr_ton_disc'))?.trust_wallet_ton_key).toBe(`id:ton:0:${'ef'.repeat(32)}`);

    const res = await api(token, '/api/trustwallet/disconnect', {});
    expect(res.status).toBe(200);
    const row = await walletRow('usr_ton_disc');
    expect(row?.trust_wallet_ton).toBeNull();
    expect(row?.trust_wallet_ton_key).toBeNull();

    // and a new account presenting that same identity is no longer flagged by the cleared row
    const other = await mkUser('usr_ton_after_disc');
    await mkReferral('usr_ton_after_disc', 'usr_ton_disc');
    await api(other, '/api/trustwallet/connect', { tonAddress: dedicated });
    expect((await referralState('usr_ton_after_disc'))?.fraud_flag).toBe(0);
  });
});

/* --------------------------------------------------------------- 3. legacy rows (pre-migration 0062) */

describe('QA009-TONSQL — legacy coverage without a backfill', () => {
  it('a row written before migration 0062 (NULL keys) is still matched through the legacy branch', async () => {
    await db
      .prepare(
        `INSERT INTO users (id, username, email, password_hash, role, ui_mode, trust_wallet_ton, trust_wallet_ton_key)
         VALUES ('usr_ton_legacy', 'legacy', 'legacy@qa010.test', 'x:y', 'user', 'pro', ?, NULL)`
      )
      .bind(TON_FRIENDLY)
      .run();
    expect((await walletRow('usr_ton_legacy'))?.trust_wallet_ton_key).toBeNull();

    const token = await mkUser('usr_ton_legacy_probe');
    await mkReferral('usr_ton_legacy_probe', 'usr_ton_legacy');
    await api(token, '/api/trustwallet/connect', { tonAddress: TON_RAW });
    expect((await referralState('usr_ton_legacy_probe'))?.fraud_flag).toBe(1);
  });

  it('a legacy row is NOT matched through a key it does not have, and a different account never matches it', async () => {
    const token = await mkUser('usr_ton_legacy_other');
    await mkReferral('usr_ton_legacy_other', 'usr_ton_legacy');
    await api(token, '/api/trustwallet/connect', { tonAddress: '0:' + 'cd'.repeat(32) });
    expect((await referralState('usr_ton_legacy_other'))?.fraud_flag).toBe(0);
  });

  it('a user with no wallet connected is never matched by the sentinel', async () => {
    const token = await mkUser('usr_ton_empty');
    await mkReferral('usr_ton_empty', 'usr_ton_a');
    const res = await api(token, '/api/trustwallet/connect', {});
    expect(res.status).toBe(400); // the route requires at least one address
    expect((await referralState('usr_ton_empty'))?.fraud_flag).toBe(0);
  });
});

/* ------------------------------------------------------------------------- 4. source guards */

describe('QA009-TONSQL — source guard: every wallet writer stores the key, the route uses the builder', () => {
  it('routes/trustwallet.ts writes keys with the text and builds the predicate from the service', () => {
    const src = read('routes/trustwallet.ts');
    expect(src).toContain('buildSharedWalletFraudMatch({ evm, tron, solana: sol, ton })');
    expect(src).toContain('computeWalletIdentityKeys({ evm, tron, solana: sol, ton })');
    expect(src).toContain('walletKeyClearClause()');
    // the pre-QA010 spelling-blind predicate must not come back
    expect(src).not.toContain("OR COALESCE(trust_wallet_ton, '') = ?");
  });

  it('the Telegram bot writes the key in the same statement as each slot', () => {
    const src = read('telegram/handler.ts');
    for (const [slot, col] of [
      ['evm', 'trust_wallet_evm_key'],
      ['tron', 'trust_wallet_tron_key'],
      ['solana', 'trust_wallet_solana_key'],
      ['ton', 'trust_wallet_ton_key'],
    ] as const) {
      expect(src, slot).toContain(`${col} = ?`);
      expect(src, slot).toContain(`walletIdentityKeyForSlot('${slot}', addr)`);
    }
  });

  it('the admin write path and the stale-address cleanup keep the key in step with the text', () => {
    expect(read('routes/admin.ts')).toContain('trust_wallet_evm_key = COALESCE(?, trust_wallet_evm_key)');
    expect(read('auth.ts')).toContain('trust_wallet_address = NULL, trust_wallet_evm_key = NULL');
  });

  it('migration 0062 exists and adds the four key columns with indexes', () => {
    const mig = fs.readFileSync(path.resolve(here, '../../../../migrations/0062_qa010_wallet_identity_keys.sql'), 'utf8');
    for (const col of ['trust_wallet_evm_key', 'trust_wallet_tron_key', 'trust_wallet_solana_key', 'trust_wallet_ton_key']) {
      expect(mig, col).toContain(`ALTER TABLE users ADD COLUMN ${col} TEXT;`);
      expect(mig, col).toContain(`ON users(${col})`);
    }
  });
});

/**
 * Two more instances of the SAME defect class, found by scripts/reverify-qa010.py while sweeping every
 * statement that touches a wallet column — not reported by QA, and fixed here because leaving them would
 * make the sweep claim false:
 *
 *   auth.ts          the privileged-account reset cleared the four address columns and left the four
 *                    canonical key columns behind. A key that outlives its address is a FALSE POSITIVE in
 *                    the shared-wallet fraud predicate: the account would keep "sharing" a wallet it no
 *                    longer holds. The wallet-auth registration INSERT and the returning-login UPDATE also
 *                    wrote addresses without keys, so those accounts were only matchable through the
 *                    legacy text branch (TON spelling equivalence lost).
 *   public-proof.ts  the public audit lookup ("who owns this wallet?") compared each column against ONE
 *                    exact string, so a TON account stored raw was not found when the friendly spelling
 *                    was pasted — the same spelling blindness, in the opposite direction (false negative).
 */
describe('QA-010 sweep — wallet keys stay paired with their address, in both directions', () => {
  /** Run the shipped lookup predicate against the real table and return every user it matches. */
  const lookupOwner = async (value: string): Promise<string[]> => {
    const m = buildWalletLookupMatch(value);
    // no LIMIT-5: earlier tests in this file deliberately bind the same TON account to several users, so a
    // small limit would return an arbitrary subset and hide the row under assertion.
    const res = await db.prepare(`SELECT id FROM users WHERE (${m.sql}) LIMIT 500`).bind(...m.params).all<{ id: string }>();
    return (res.results || []).map((r) => r.id);
  };

  it('finds a TON account by ANY of its spellings, through the key columns', async () => {
    const token = await mkUser('usr_look_ton_key');
    const res = await api(token, '/api/trustwallet/connect', { tonAddress: TON_FRIENDLY });
    expect(res.status, JSON.stringify(res.json)).toBe(200);

    expect(await lookupOwner(TON_FRIENDLY)).toContain('usr_look_ton_key');
    expect(await lookupOwner(TON_FRIENDLY_URL)).toContain('usr_look_ton_key');
    expect(await lookupOwner(TON_RAW)).toContain('usr_look_ton_key');
    expect(await lookupOwner(TON_OTHER_RAW)).not.toContain('usr_look_ton_key');
  });

  it('finds a LEGACY TON row (NULL key, raw text) by the friendly spelling — no backfill needed', async () => {
    await db
      .prepare(`INSERT INTO users (id, username, email, password_hash, role, ui_mode, trust_wallet_ton)
                VALUES ('usr_look_ton_legacy', 'usr_look_ton_legacy', 'l@qa010.test', 'x:y', 'user', 'pro', ?)`)
      .bind(TON_RAW)
      .run();
    const row = await walletRow('usr_look_ton_legacy');
    expect(row?.trust_wallet_ton_key).toBeNull();          // really a pre-0062 shape

    expect(await lookupOwner(TON_FRIENDLY)).toContain('usr_look_ton_legacy');
    expect(await lookupOwner(TON_RAW)).toContain('usr_look_ton_legacy');
    expect(await lookupOwner(TON_OTHER_RAW)).not.toContain('usr_look_ton_legacy');
  });

  it('keeps EVM case-insensitive and Solana/TRON case-SENSITIVE in the lookup direction too', async () => {
    const token = await mkUser('usr_look_case');
    expect((await api(token, '/api/trustwallet/connect', { evmAddress: EVM_A })).status).toBe(200);
    expect(await lookupOwner(EVM_A.toLowerCase())).toContain('usr_look_case');
    expect(await lookupOwner(EVM_A.toUpperCase().replace('0X', '0x'))).toContain('usr_look_case');

    const token2 = await mkUser('usr_look_sol');
    expect((await api(token2, '/api/trustwallet/connect', { solanaAddress: SOL_A })).status).toBe(200);
    expect(await lookupOwner(SOL_A)).toContain('usr_look_sol');
    // QA-009's pair: one letter's case apart, two DIFFERENT accounts — must not be conflated
    expect(await lookupOwner(SOL_B)).not.toContain('usr_look_sol');

    const token3 = await mkUser('usr_look_tron');
    expect((await api(token3, '/api/trustwallet/connect', { tronAddress: TRON_A })).status).toBe(200);
    expect(await lookupOwner(TRON_A)).toContain('usr_look_tron');
    expect(await lookupOwner(TRON_FLIPPED)).not.toContain('usr_look_tron');
  });

  it('an empty or unusable value fails closed instead of matching every empty column', () => {
    expect(buildWalletLookupMatch('')).toEqual({ sql: '1 = 0', params: [] });
    expect(buildWalletLookupMatch(null)).toEqual({ sql: '1 = 0', params: [] });
    expect(buildWalletLookupMatch('   ')).toEqual({ sql: '1 = 0', params: [] });
    // a junk string still yields a predicate whose params can never equal a NULL column
    const junk = buildWalletLookupMatch('not-an-address');
    expect(junk.sql).toContain('trust_wallet_ton_key = ?');
    expect(junk.params.length).toBeGreaterThan(0);
    expect(junk.params).not.toContain(null);
  });

  it('the privileged-account reset clears the four keys WITH the four addresses (no stale key survives)', async () => {
    const token = await mkUser('usr_look_reset');
    for (const body of [
      { evmAddress: EVM_A },
      { tronAddress: TRON_A },
      { solanaAddress: SOL_A },
      { tonAddress: TON_FRIENDLY },
    ]) {
      expect((await api(token, '/api/trustwallet/connect', body)).status, JSON.stringify(body)).toBe(200);
    }
    const before = await walletRow('usr_look_reset');
    expect(before?.trust_wallet_ton_key).toBeTruthy();
    expect(await lookupOwner(TON_FRIENDLY)).toContain('usr_look_reset');

    await resetPrivilegedUserAccountToFreshState(db, 'usr_look_reset');

    const after = await walletRow('usr_look_reset');
    for (const col of [
      'trust_wallet_address', 'trust_wallet_tron', 'trust_wallet_solana', 'trust_wallet_ton',
      'trust_wallet_evm_key', 'trust_wallet_tron_key', 'trust_wallet_solana_key', 'trust_wallet_ton_key',
    ]) {
      expect(after?.[col], col).toBeNull();
    }
    // the consequence: a reset account can no longer be matched as sharing anybody's wallet
    expect(await lookupOwner(TON_FRIENDLY)).not.toContain('usr_look_reset');
    expect(await lookupOwner(EVM_A)).not.toContain('usr_look_reset');
  });

  it('auth.ts pairs every wallet column it writes with its key column (source guard)', () => {
    const src = read('auth.ts');
    // registration INSERT: four addresses, four keys, in one statement
    const insert = src.slice(src.indexOf('INSERT INTO users (\n         id, email, username, display_name, auth_provider, password_hash, role,'));
    expect(insert.slice(0, 1400)).toContain(
      'trust_wallet_evm_key, trust_wallet_solana_key, trust_wallet_tron_key, trust_wallet_ton_key'
    );
    expect(insert.slice(0, 2200)).toContain("walletIdentityKeyForSlot('evm', address)");
    expect(insert.slice(0, 2200)).toContain("walletIdentityKeyForSlot('ton', body.tonAddress?.trim() || null)");
    // returning-login UPDATE: COALESCE on the text AND on the key
    expect(src).toContain('trust_wallet_solana_key = COALESCE(?, trust_wallet_solana_key)');
    expect(src).toContain('trust_wallet_tron_key = COALESCE(?, trust_wallet_tron_key)');
    expect(src).toContain('trust_wallet_ton_key = COALESCE(?, trust_wallet_ton_key)');
    // reset: the four keys are cleared next to the four addresses
    const resetStart = src.indexOf('export async function resetPrivilegedUserAccountToFreshState');
    const reset = src.slice(resetStart, src.indexOf('\nexport ', resetStart + 10) > 0
      ? src.indexOf('\nexport ', resetStart + 10)
      : src.length);
    expect(reset).toContain('trust_wallet_evm_key = NULL');
    expect(reset).toContain('trust_wallet_tron_key = NULL');
    expect(reset).toContain('trust_wallet_solana_key = NULL');
    expect(reset).toContain('trust_wallet_ton_key = NULL');
  });

  it('public-proof.ts asks the identity module instead of carrying its own spelling-blind predicate', () => {
    const src = read('services/public-proof.ts');
    expect(src).toContain("import { buildWalletLookupMatch } from './wallet-identity-keys.js'");
    expect(src).toContain('const walletMatch = buildWalletLookupMatch(q)');
    expect(src).toContain('.bind(...walletMatch.params)');
    expect(src).not.toContain("OR COALESCE(trust_wallet_ton, '') = ?");
    expect(read('services/wallet-identity-keys.ts')).toContain('export function buildWalletLookupMatch');
  });
});
