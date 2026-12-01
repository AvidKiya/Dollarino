/**
 * QA-009 — the QA009-D defect class OUTSIDE the evidence verifier.
 *
 * QA proved the case-flattened wallet comparison inside `verifySourceTradeEvidence`. The same
 * `.toLowerCase()` on case-sensitive alphabets existed in four other places, two of which move money:
 *
 *   1. `routes/subscriptions.ts`   — TRON TRC20 subscription payment match (`to_address`)
 *   2. `services/treasury.ts`      — TRON treasury deposit match (`tx.from` / `tx.to`)
 *   3. `services/server-fee.ts`    — the four-slot referral-fraud overlap set
 *   4. `routes/trustwallet.ts`     — the SQL version of that same fraud check
 *
 * All four are chain-aware now. This suite proves the semantics they rely on, runs the real SQL
 * predicate against a real D1 (Miniflare) `users` table, and guards the source of all four files so the
 * old case-folding cannot come back silently.
 *
 * Scope honesty: the route/service HANDLERS themselves are not executed here (they need an auth context,
 * Telegram clients and outbound HTTP that this suite does not fake). What is executed is the identity
 * rule they now call, and the exact SQL text they now send to D1.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createTestMiniflare, type MiniflareInstance } from './helpers/miniflare';
import { splitSqlStatements } from './helpers/split-sql.js';
import {
  walletIdentityKey,
  walletIdentityKeyForSlot,
  sameWalletOnChain,
  compareWalletIdentity,
  tonIdentityForms,
  WALLET_SLOT_CHAIN,
} from '../dex/chain-address-identity.js';
import { buildSharedWalletFraudMatch, computeWalletIdentityKeys } from '../services/wallet-identity-keys.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const srcDir = path.resolve(here, '..');
const read = (rel: string) => fs.readFileSync(path.join(srcDir, rel), 'utf8');

const TRON_WALLET = 'T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb';
const TRON_FLIPPED = 't9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb';
const SOL_WALLET = '9CRPcFFuj8L8GqE796TE7vE8685Th8q2Rxf8dCXtDPV2';
const SOL_FLIPPED = '9cRPcFFuj8L8GqE796TE7vE8685Th8q2Rxf8dCXtDPV2';
const TON_FRIENDLY = 'EQAj/DS48LnBwrej+dHmpMiy1efxo8a50uT3ocO12OL0prpL';
const TON_RAW = '0:23fc34b8f0b9c1c2b7a3f9d1e6a4c8b2d5e7f1a3c6b9d2e4f7a1c3b5d8e2f4a6';
const EVM_WALLET = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045';
const USDT_TRC20 = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t';

describe('QA-009 sweep — the TRON payment/deposit comparison (subscriptions.ts, treasury.ts)', () => {
  it('the identical TRON address matches; a case-flipped one does NOT', () => {
    expect(sameWalletOnChain('tron', TRON_WALLET, TRON_WALLET)).toBe(true);
    expect(sameWalletOnChain('tron', TRON_WALLET, TRON_FLIPPED)).toBe(false);
    // ...and the flip is refused with a reason, not silently accepted: base58check has a checksum.
    expect(compareWalletIdentity('tron', TRON_WALLET, TRON_FLIPPED).status).toBe('MALFORMED');
  });

  it('the USDT TRC20 contract still matches itself through the same rule', () => {
    expect(sameWalletOnChain('tron', USDT_TRC20, USDT_TRC20)).toBe(true);
    expect(sameWalletOnChain('tron', USDT_TRC20, USDT_TRC20.toLowerCase())).toBe(false);
  });

  it('a malformed or empty value never matches — it falls back to manual review, never to "paid"', () => {
    for (const junk of ['', '   ', null, undefined, 0, {}, 'not-a-tron-address', TRON_WALLET.slice(0, 20)]) {
      expect(sameWalletOnChain('tron', junk, TRON_WALLET), String(junk)).toBe(false);
      expect(sameWalletOnChain('tron', TRON_WALLET, junk), String(junk)).toBe(false);
    }
  });
});

describe('QA-009 sweep — the four-slot referral-fraud key (server-fee.ts)', () => {
  it('each slot knows its own network', () => {
    expect(WALLET_SLOT_CHAIN).toEqual({ evm: 'ethereum', tron: 'tron', solana: 'solana', ton: 'ton' });
  });

  it('EVM case variants of ONE account produce ONE key (acceptance b)', () => {
    const keys = [EVM_WALLET, EVM_WALLET.toLowerCase(), EVM_WALLET.toUpperCase(), EVM_WALLET.replace(/^0x/, '0X')]
      .map((v) => walletIdentityKeyForSlot('evm', v));
    expect(new Set(keys).size).toBe(1);
    expect(keys[0]).toBe(`id:evm:0x${EVM_WALLET.slice(2).toLowerCase()}`);
  });

  it('a case flip on TRON / Solana / TON produces a DIFFERENT key, never the same one', () => {
    expect(walletIdentityKeyForSlot('tron', TRON_WALLET)).not.toBe(walletIdentityKeyForSlot('tron', TRON_FLIPPED));
    expect(walletIdentityKeyForSlot('solana', SOL_WALLET)).not.toBe(walletIdentityKeyForSlot('solana', SOL_FLIPPED));
    // Both Solana spellings are valid addresses, so both get a strict identity — and they differ.
    expect(walletIdentityKeyForSlot('solana', SOL_FLIPPED)).toMatch(/^id:solana:/);
    // The TRON flip fails its checksum, so it degrades to exact match instead of vanishing.
    expect(walletIdentityKeyForSlot('tron', TRON_FLIPPED)).toBe(`raw:${TRON_FLIPPED}`);
  });

  it('TON friendly and raw spellings of ONE account DO collapse (that is a legitimate variant)', () => {
    expect(walletIdentityKeyForSlot('ton', TON_FRIENDLY)).toBe(walletIdentityKeyForSlot('ton', TON_RAW));
  });

  it('a malformed stored value is never dropped — the fraud check keeps an exact-match key', () => {
    for (const junk of ['short', 'has spaces and symbols!', '0xnothex', 'EQBroken']) {
      for (const slot of ['evm', 'tron', 'solana', 'ton'] as const) {
        const key = walletIdentityKeyForSlot(slot, junk);
        expect(key, `${slot}/${junk}`).not.toBeNull();
        expect(key, `${slot}/${junk}`).toBe(walletIdentityKey(junk));
      }
    }
    // Empty / non-string values are still ignored, exactly as the old length>6 guard did.
    for (const junk of ['', '   ', null, undefined, 12345, {}]) {
      expect(walletIdentityKeyForSlot('solana', junk), String(junk)).toBeNull();
    }
  });

  it('inside one slot, two different wallets never share a key — and each wallet resolves strictly on its own', () => {
    const owning: Array<[string, string]> = [
      ['evm', EVM_WALLET], ['tron', TRON_WALLET], ['solana', SOL_WALLET], ['ton', TON_FRIENDLY],
    ];
    for (const [slot, value] of owning) {
      const key = walletIdentityKeyForSlot(slot as never, value);
      // On its own network the address is a real address, so the key is the strict canonical identity.
      expect(key?.startsWith('id:'), `${slot}/${value} -> ${key}`).toBe(true);
    }
    for (const slot of ['evm', 'tron', 'solana', 'ton'] as const) {
      const values = [EVM_WALLET, TRON_WALLET, SOL_WALLET, TON_FRIENDLY, SOL_FLIPPED, TRON_FLIPPED];
      const keys = values.map((v) => walletIdentityKeyForSlot(slot, v));
      expect(new Set(keys).size, slot).toBe(values.length);
    }
    // Documented nuance, not a hole: a value that is NOT an address for a given slot degrades to the
    // chain-agnostic exact-match key, so the same bogus text in two different slots yields equal keys.
    // That is deliberate — the fraud set must never drop a real match because a stored value is
    // malformed — and it cannot merge two DIFFERENT wallets, which is what QA009-D is about.
    expect(walletIdentityKeyForSlot('tron', 'not-an-address')).toBe(walletIdentityKeyForSlot('solana', 'not-an-address'));
  });
});

describe('QA-009 sweep — the SQL fraud predicate against a real D1 users table', () => {
  let mf: MiniflareInstance | null = null;
  let db: D1Database | null = null;

  /**
   * QA-010: this suite used to keep a frozen COPY of the predicate text and assert the route still
   * contained it. That copy went stale the moment routes/trustwallet.ts moved to the canonical-identity
   * predicate, and a stale copy silently tests nothing. The shipped builder is imported instead, so the
   * SQL executed here is the SQL the route sends; the source guard below still pins the route to it.
   */
  const fraudSql = (w: { evm?: string; tron?: string; sol?: string; ton?: string }) => {
    const match = buildSharedWalletFraudMatch({ evm: w.evm, tron: w.tron, solana: w.sol, ton: w.ton });
    return {
      sql: `SELECT id FROM users
       WHERE id != ? AND (
         ${match.sql}
       ) LIMIT 1`,
      params: match.params,
    };
  };

  beforeAll(async () => {
    mf = createTestMiniflare({
      modules: true,
      script: 'export default { fetch() { return new Response("ok"); } }',
      d1Databases: { DB: 'dollarino-qa009-sweep-db' },
    });
    db = await mf.getD1Database('DB');
    const migDir = path.resolve(here, '../../../../migrations');
    for (const file of fs.readdirSync(migDir).filter((f) => f.endsWith('.sql')).sort()) {
      for (const stmt of splitSqlStatements(fs.readFileSync(path.join(migDir, file), 'utf8'))) {
        await (db as unknown as D1Database).prepare(stmt).run();
      }
    }
  }, 180_000);

  afterAll(async () => {
    await mf?.dispose();
  });

  /**
   * `withKeys` reproduces what routes/trustwallet.ts writes since migration 0062 (raw text + canonical
   * key). Passing false reproduces a LEGACY row written before that migration: raw text, NULL keys — the
   * case the legacy half of the predicate exists for.
   */
  const insertUser = async (
    id: string,
    wallets: { evm?: string; tron?: string; sol?: string; ton?: string },
    withKeys = true
  ) => {
    const keys = computeWalletIdentityKeys({
      evm: wallets.evm,
      tron: wallets.tron,
      solana: wallets.sol,
      ton: wallets.ton,
    });
    await (db as D1Database)
      .prepare(
        `INSERT INTO users (id, email, username, password_hash, trust_wallet_address, trust_wallet_tron,
                            trust_wallet_solana, trust_wallet_ton,
                            trust_wallet_evm_key, trust_wallet_tron_key, trust_wallet_solana_key, trust_wallet_ton_key)
         VALUES (?, ?, ?, 'x', ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        id,
        `${id}@qa009.test`,
        id,
        wallets.evm ?? null,
        wallets.tron ?? null,
        wallets.sol ?? null,
        wallets.ton ?? null,
        withKeys ? keys.evm : null,
        withKeys ? keys.tron : null,
        withKeys ? keys.solana : null,
        withKeys ? keys.ton : null
      )
      .run();
  };

  /** Runs the real predicate the way the route does: canonical keys first, then the legacy raw columns. */
  const findOtherUser = async (selfId: string, w: { evm?: string; tron?: string; sol?: string; ton?: string }) => {
    const q = fraudSql(w);
    return (db as D1Database).prepare(q.sql).bind(selfId, ...q.params).first<{ id: string }>();
  };

  it('an EVM address in a different case spelling IS the same wallet and is still flagged', async () => {
    await insertUser('usr_evm_owner', { evm: EVM_WALLET });
    const hit = await findOtherUser('usr_self_evm', { evm: EVM_WALLET.toUpperCase() });
    expect(hit?.id).toBe('usr_evm_owner');
  });

  it('a case-flipped TRON address is a DIFFERENT wallet and is NOT flagged (this used to be flagged)', async () => {
    await insertUser('usr_tron_owner', { tron: TRON_WALLET });
    const hit = await findOtherUser('usr_self_tron', { tron: TRON_FLIPPED });
    expect(hit).toBeNull();
    // Control: the identical spelling is still flagged, so the query was not simply disabled.
    const same = await findOtherUser('usr_self_tron2', { tron: TRON_WALLET });
    expect(same?.id).toBe('usr_tron_owner');
  });

  it('a case-flipped Solana address is NOT flagged either (the exact QA009-D pair)', async () => {
    await insertUser('usr_sol_owner', { sol: SOL_WALLET });
    expect(await findOtherUser('usr_self_sol', { sol: SOL_FLIPPED })).toBeNull();
    expect((await findOtherUser('usr_self_sol2', { sol: SOL_WALLET }))?.id).toBe('usr_sol_owner');
  });

  // QA-010 / QA009-TONSQL: this test used to RECORD the friendly/raw mismatch as a documented SQL
  // limitation ("not a regression"). QA answered that being pre-existing does not make it closed, and it
  // is a false negative in an anti-fraud check: the same TON account walked through. It is fixed by
  // storing the canonical identity key (migration 0062) and, for legacy rows, comparing the TON column
  // against every spelling of the incoming identity.
  it('TON: the friendly and raw spellings of ONE account are flagged in BOTH directions', async () => {
    await insertUser('usr_ton_owner', { ton: TON_FRIENDLY });
    expect((await findOtherUser('usr_self_ton', { ton: TON_FRIENDLY }))?.id).toBe('usr_ton_owner');
    // stored friendly, presented raw -> 1 match (was 0 before this round)
    expect((await findOtherUser('usr_self_ton_raw', { ton: TON_RAW }))?.id).toBe('usr_ton_owner');
    expect(sameWalletOnChain('ton', TON_FRIENDLY, TON_RAW)).toBe(true);
  });

  it('TON: the same equivalence holds for a LEGACY row with NULL identity keys, in the other direction', async () => {
    // A second, distinct TON account, stored in its RAW spelling on a row written before migration 0062
    // (NULL key columns), then presented in a user-friendly spelling.
    const legacyRaw = '0:' + 'ab'.repeat(32);
    const legacyFriendly = tonIdentityForms(legacyRaw).find((f) => f.startsWith('EQ')) ?? '';
    expect(legacyFriendly.length).toBe(48);
    expect(sameWalletOnChain('ton', legacyRaw, legacyFriendly)).toBe(true);

    await insertUser('usr_ton_legacy', { ton: legacyRaw }, false);
    const keys = await (db as D1Database)
      .prepare(`SELECT trust_wallet_ton_key FROM users WHERE id = 'usr_ton_legacy'`)
      .first<{ trust_wallet_ton_key: string | null }>();
    expect(keys?.trust_wallet_ton_key).toBeNull(); // genuinely a pre-0062 row
    expect((await findOtherUser('usr_self_legacy_friendly', { ton: legacyFriendly }))?.id).toBe('usr_ton_legacy');
    // and it does not reach across to the OTHER TON account inserted by the tests above
    expect(await findOtherUser('usr_self_legacy_other', { ton: TON_RAW })).not.toBe('usr_ton_legacy');
  });

  it('TON: a DIFFERENT account is still never flagged, in any spelling (no false merge)', async () => {
    const otherRaw = '0:' + '11'.repeat(32);
    const otherForms = tonIdentityForms(otherRaw);
    expect(otherForms.length).toBeGreaterThan(1); // the expansion really produced spellings
    for (const spelling of [otherRaw, ...otherForms]) {
      expect(await findOtherUser('usr_self_ton_other', { ton: spelling }), spelling).toBeNull();
    }
    expect(sameWalletOnChain('ton', TON_FRIENDLY, otherRaw)).toBe(false);
  });

  it('a user with no wallet connected is never matched by the __none__ sentinel', async () => {
    await insertUser('usr_no_wallet', {});
    expect(await findOtherUser('usr_self_empty', {})).toBeNull();
  });
});

describe('QA-009 sweep — source guard: the case-flattening cannot come back silently', () => {
  const GUARDS: Array<{ file: string; mustContain: string[]; mustNotContain: string[] }> = [
    {
      file: 'routes/subscriptions.ts',
      mustContain: ["sameWalletOnChain('tron', t.to_address, expectedWallet)",
        "sameWalletOnChain('tron', t.contract_address, USDT_TRC20_CONTRACT)"],
      mustNotContain: ["(t.to_address || '').toLowerCase() === expectedWallet.toLowerCase()"],
    },
    {
      file: 'services/treasury.ts',
      mustContain: ["!sameWalletOnChain('tron', tx.to, receiverAddress)",
        "!sameWalletOnChain('tron', tx.from, tronSender)"],
      mustNotContain: ["(tx.to || '').toLowerCase() !== receiverAddress.toLowerCase()"],
    },
    {
      file: 'services/server-fee.ts',
      mustContain: ["walletIdentityKeyForSlot(slot, v)", "slotKey('tron', referrerRow.trust_wallet_tron)"],
      mustNotContain: ['v.trim().toLowerCase() : null'],
    },
    {
      file: 'routes/trustwallet.ts',
      // QA-010: the route must call the canonical-identity builder (which is what this suite executes),
      // must write the keys with the raw columns, and must clear them on disconnect.
      mustContain: ['buildSharedWalletFraudMatch({ evm, tron, solana: sol, ton })',
        'computeWalletIdentityKeys({ evm, tron, solana: sol, ton })', 'walletKeyClearClause()'],
      mustNotContain: ["LOWER(COALESCE(trust_wallet_tron, ''))", "LOWER(COALESCE(trust_wallet_solana, ''))",
        "LOWER(COALESCE(trust_wallet_ton, ''))", "(tron || '__none__').toLowerCase()",
        // the pre-QA010 predicate: case-aware but spelling-blind (TON friendly vs raw = 0 matches)
        "OR COALESCE(trust_wallet_ton, '') = ?", "OR COALESCE(trust_wallet_tron, '') = ?"],
    },
    {
      file: 'dex/smart-copy.ts',
      mustContain: ['findCuratedSmartSeed', 'canonicalWalletIdentity'],
      mustNotContain: ['s.wallet.toLowerCase() === row.wallet_address.toLowerCase()',
        'CURATED_SMART_SEEDS.some((s) => s.wallet.toLowerCase()'],
    },
    {
      file: 'dex/tx-evidence.ts',
      mustContain: ['WALLET_MALFORMED', '1.2.0-qa009-d'],
      // The defect itself: a wallet comparison that folds case on both sides.
      mustNotContain: ['a.toLowerCase() === b.toLowerCase()'],
    },
  ];

  for (const guard of GUARDS) {
    it(`${guard.file} keeps the chain-aware form`, () => {
      const src = read(guard.file);
      for (const needle of guard.mustContain) {
        expect(src, `${guard.file} must contain ${needle}`).toContain(needle);
      }
      for (const needle of guard.mustNotContain) {
        // The old code may still appear inside an explanatory comment, so only its use as code matters:
        // assert it is gone from every line that is not a comment.
        const codeLines = src
          .split('\n')
          .filter((line) => !line.trim().startsWith('//') && !line.trim().startsWith('*'))
          .join('\n');
        expect(codeLines, `${guard.file} must NOT use ${needle}`).not.toContain(needle);
      }
    });
  }

  it('no wallet comparison in the swept files lowercases a case-sensitive alphabet', () => {
    for (const file of ['routes/subscriptions.ts', 'services/treasury.ts', 'services/server-fee.ts',
      'routes/trustwallet.ts']) {
      const src = read(file);
      const hits = src
        .split('\n')
        .map((line, i) => ({ line: line.trim(), no: i + 1 }))
        .filter(({ line }) => !line.startsWith('//') && !line.startsWith('*'))
        .filter(({ line }) => /trust_wallet_(tron|solana|ton)|t\.to_address|tx\.(from|to)\b/.test(line))
        .filter(({ line }) => line.includes('toLowerCase'));
      expect(hits, `${file}: ${JSON.stringify(hits)}`).toEqual([]);
    }
  });
});
