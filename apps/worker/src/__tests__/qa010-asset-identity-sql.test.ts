/**
 * QA-010 / QA009-ASSET (P1) — asset identity is a COMPOSITE of network + address, in the SQL that
 * selects which row to act on.
 *
 * What QA-010 reproduced with real SQL (SQLite, schema from all migrations, query text taken straight
 * from the source template literals): three predicates matched an asset by `LOWER(token_address)` with
 * no chain term at all.
 *
 *   dex/smart-copy.ts        copy-sell close-match      (user_id, rule_id, LOWER(token_address), OPEN)
 *   dex/smart-copy.ts        only-new-positions filter  (user_id, LOWER(token_address), OPEN|PENDING)
 *   engine/listing-sniper.ts 24h de-duplication         (user_id, LOWER(token_address), opened_at)
 *
 * Consequences QA measured: storing one Solana address and querying its case-flipped twin returned
 * 1 match where 0 is correct, and an Ethereum row matched a Base signal because `chain_id` was not in
 * the predicate at all. QA was explicit about the limit of that finding — the effect proven is WRONG ROW
 * SELECTION by SQL; no position was closed and no swap was sent in their run, and none is sent here.
 *
 * This suite therefore proves three layers, in increasing realism:
 *   1. the shipped builder (`assetSqlMatch` / `compositeAssetKey`) against the published rules table;
 *   2. the composed predicate executed against a real D1 (Miniflare) with the real schema and real rows;
 *   3. the UPSTREAM FUNCTIONS at the real call sites — `executeSmartCopySignalForRule` (copy-sell) and
 *      `executeSniperBuyForCandidate` (24h dedupe) — with a MOCKED market-data provider, in PAPER mode.
 *
 * A source guard pins each call site to the builder, so layer 3 cannot silently stop being the code that
 * layer 2 measured. (QA-010 lesson applied: the QA-009 sweep suite kept a frozen COPY of a SQL predicate
 * and the copy went stale; nothing here re-asserts a copied string as if it were the shipped one.)
 *
 * PAPER only, ALLOW_LIVE_TRADING=false, no LIVE authorization, no real swap, no outbound network.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ensureUserDefaults } from '../auth.js';
import {
  ASSET_IDENTITY_RULES,
  assetSqlMatch,
  compositeAssetKey,
  canonicalChainMatchForms,
  sqlNormalizeChainIdExpr,
} from '../dex/chain-address-identity.js';
import type { Env } from '../env.js';
import { executeSniperBuyForCandidate, type SniperCandidate } from '../engine/listing-sniper.js';
import { executeSmartCopySignalForRule } from '../dex/smart-copy.js';
import { getDexTokenPools } from '../dex/screener.js';
import { createTestMiniflare, type MiniflareInstance } from './helpers/miniflare';
import { splitSqlStatements } from './helpers/split-sql';

// The market-data provider is MOCKED at module level: the copy-sell path asks it for a live price before
// closing a position, and this suite must not reach a real RPC/DEX API. Every other outbound call is
// answered by the fetch stub below and counted, so "no provider was hit" is an assertion, not a hope.
vi.mock('../dex/screener.js', async (importActual) => {
  const actual = await importActual<typeof import('../dex/screener.js')>();
  return {
    ...actual,
    getDexTokenPools: vi.fn(async () => [{ priceUsd: '2.50' } as never]),
  };
});

const here = path.dirname(fileURLToPath(import.meta.url));
const srcDir = path.resolve(here, '..');
const read = (rel: string) => fs.readFileSync(path.join(srcDir, rel), 'utf8');

/** The exact QA009-D pair: two DIFFERENT Solana addresses, one letter of case apart. */
const SOL_A = '9CRPcFFuj8L8GqE796TE7vE8685Th8q2Rxf8dCXtDPV2';
const SOL_B = '9cRPcFFuj8L8GqE796TE7vE8685Th8q2Rxf8dCXtDPV2';
/** One hex address that exists on two different networks — two assets, not one. */
const HEX = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045';

let mf: MiniflareInstance;
let db: D1Database;
let env: Env;
const realFetch = globalThis.fetch;
let outboundCalls: string[] = [];

function buildEnv(d1: D1Database): Env {
  return {
    DB: d1,
    TRADING_BOT_DO: {
      idFromName: () => ({ toString: () => 'qa010-asset' } as unknown as DurableObjectId),
      get: () => ({ fetch: async () => new Response('{"ok":true}', { status: 200 }) }) as unknown as DurableObjectStub,
    } as unknown as DurableObjectNamespace,
    SESSION_JWT_SECRET: 'qa010-asset-identity-jwt-secret-min-32-chars',
    MASTER_ENCRYPTION_KEY: 'qa010-master-key-32-chars-minimum-ok',
    ALLOW_LIVE_TRADING: 'false',
    PUBLIC_WEB_URL: 'https://dollarino.test',
  } as unknown as Env;
}

const mkUser = async (id: string) => {
  await db
    .prepare(`INSERT INTO users (id, email, username, password_hash) VALUES (?, ?, ?, 'x')`)
    .bind(id, `${id}@qa010.test`, id)
    .run();
  await ensureUserDefaults(db, id);
  // PAPER wallet with room to open a position, bot STOPPED, sniper auto-execute off.
  // `trading_mode_selected` + `risk_terms_accepted_at` satisfy the pre-trade onboarding gate, which runs
  // BEFORE the de-duplication this suite is about — leaving it closed would test the gate, not the asset
  // identity (and every assertion would read ONBOARDING_GATE_REQUIRED).
  await db
    .prepare(`UPDATE bot_configs SET trading_mode = 'PAPER', trading_mode_selected = 1, paper_balance = 5000,
              bot_state = 'STOPPED', sniper_min_safety_score = 30, sniper_min_liquidity_usd = 1000,
              sniper_max_open_positions = 10, bot_budget_mode = 'FIXED_USD', bot_budget_usd = 500
              WHERE user_id = ?`)
    .bind(id)
    .run();
  await db
    .prepare(`UPDATE users SET risk_terms_accepted_at = datetime('now') WHERE id = ?`)
    .bind(id)
    .run();
};

const mkRule = async (
  id: string,
  userId: string,
  opts: { traderId: string; chainId: string; copySells?: number; onlyNew?: number }
) => {
  await db
    .prepare(
      `INSERT INTO copy_follow_rules (id, user_id, trader_kind, trader_id, trader_label, chain_id,
        execution_mode, allocated_margin_usd, used_margin_usd, only_new_positions, copy_sells, is_active)
       VALUES (?, ?, 'SMART_WALLET', ?, ?, ?, 'PAPER_SIMULATOR', 500, 0, ?, ?, 1)`
    )
    .bind(id, userId, opts.traderId, opts.traderId, opts.chainId, opts.onlyNew ?? 1, opts.copySells ?? 1)
    .run();
  return (await db.prepare(`SELECT * FROM copy_follow_rules WHERE id = ?`).bind(id).first()) as never;
};

const mkPosition = async (p: {
  id: string;
  userId: string;
  ruleId: string;
  chainId: string;
  tokenAddress: string;
  symbol?: string;
  status?: string;
}) => {
  await db
    .prepare(
      `INSERT INTO copy_positions_v2 (id, user_id, rule_id, trader_kind, trader_id, trader_label,
        execution_mode, chain_id, dex_name, token_address, token_symbol, token_name, direction,
        margin_usd, entry_price_usd, current_price_usd, qty_tokens, remaining_pct, status, tx_hash)
       VALUES (?, ?, ?, 'SMART_WALLET', ?, ?, 'PAPER_SIMULATOR', ?, 'raydium', ?, ?, ?, 'BUY',
        100, 1, 1, 100, 100, ?, 'paper_qa010_seed')`
    )
    .bind(
      p.id,
      p.userId,
      p.ruleId,
      p.ruleId,
      p.ruleId,
      p.chainId,
      p.tokenAddress,
      p.symbol ?? 'QATOK',
      p.tokenAddress.slice(0, 4),
      p.status ?? 'OPEN'
    )
    .run();
};

const mkDexTrade = async (p: {
  id: string;
  userId: string;
  chainId: string;
  tokenAddress: string;
  openedAt?: string;
}) => {
  await db
    .prepare(
      `INSERT INTO dex_trades (id, user_id, chain_id, dex_id, pair_address, token_address, token_symbol,
        quote_symbol, direction, amount_usd, token_qty, entry_price_usd, peak_price_usd, stop_loss_usd,
        tp1_usd, tx_hash, status, note, opened_at)
       VALUES (?, ?, ?, 'dex', ?, ?, 'QATOK', 'USDT', 'BUY', 25, 25, 1, 1, 0.9, 1.35,
        'paper_qa010_seed', 'OPEN', '[شکارچی دمو] test', COALESCE(?, datetime('now')))`
    )
    .bind(p.id, p.userId, p.chainId, p.tokenAddress, p.tokenAddress, p.openedAt ?? null)
    .run();
};

const positionStatus = async (id: string) =>
  (await db.prepare(`SELECT status FROM copy_positions_v2 WHERE id = ?`).bind(id).first<{ status: string }>())?.status;

const sniperPick = (over: Partial<SniperCandidate> = {}): SniperCandidate =>
  ({
    candidateId: 'qa010_cand',
    discoveredAtMs: Date.now(),
    provenance: 'QA010_TEST',
    symbol: 'QATOK',
    name: 'QA010 Token',
    chainId: 'solana',
    tokenAddress: SOL_A,
    pairAddress: SOL_A,
    dexId: 'raydium',
    source: 'DEX_BOOM_MEME',
    safetyScore: 85,
    liquidityUsd: 250_000,
    priceUsd: 1,
    change5mPct: 1,
    change1hPct: 2,
    change24hPct: 3,
    volume24hUsd: 900_000,
    buys1h: 40,
    sells1h: 10,
    ageHours: 3,
    mcapUsd: 900_000,
    isOnCentralizedHint: false,
    riskFlags: [],
    trustWalletSwapUrl: 'https://dollarino.test/swap',
    dexScreenerUrl: 'https://dollarino.test/pair',
    ...over,
  }) as SniperCandidate;

beforeAll(async () => {
  mf = createTestMiniflare({
    modules: true,
    script: 'export default { fetch() { return new Response("ok"); } }',
    d1Databases: { DB: 'dollarino-qa010-asset-db' },
  });
  db = await mf.getD1Database('DB');
  const migDir = path.resolve(here, '../../../../migrations');
  for (const file of fs.readdirSync(migDir).filter((f) => f.endsWith('.sql')).sort()) {
    for (const stmt of splitSqlStatements(fs.readFileSync(path.join(migDir, file), 'utf8'))) {
      await db.prepare(stmt).run();
    }
  }
  env = buildEnv(db);

  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    outboundCalls.push(url);
    return new Response(JSON.stringify({ ok: true, data: [], pairs: [], result: {} }), {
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
  vi.mocked(getDexTokenPools).mockClear();
});

/* ------------------------------------------------------------------ 1. the rule, as published */

describe('QA010-C01 asset rule — the shipped builder matches the published ASSET_IDENTITY_RULES table', () => {
  const cols = { chainColumn: 'chain_id', addressColumn: 'token_address' };

  it('Solana: address compared byte-exactly, chain compared by alias set', () => {
    const m = assetSqlMatch(cols, 'solana', SOL_A);
    const rule = ASSET_IDENTITY_RULES.find((r) => r.family === 'solana')!;
    expect(m.mode).toBe('CANONICAL_EXACT');
    expect(m.sql).toContain('token_address = ?');
    expect(m.sql).not.toContain('LOWER(token_address)');
    expect(m.sql).toContain(sqlNormalizeChainIdExpr('chain_id'));
    expect(rule.addressCaseFolded).toBe(false);
    expect(rule.networkPartOfIdentity).toBe(true);
  });

  it('EVM: hex case still folds to ONE asset (one key per wallet is preserved)', () => {
    const m = assetSqlMatch(cols, 'ethereum', HEX);
    expect(m.mode).toBe('CANONICAL_EVM');
    expect(m.sql).toContain('LOWER(token_address) = LOWER(?)');
    expect(compositeAssetKey('ethereum', HEX)).toBe(compositeAssetKey('eth', HEX.toLowerCase()));
    expect(compositeAssetKey('ethereum', HEX.toUpperCase().replace('0X', '0x'))).toBe(compositeAssetKey('ethereum', HEX));
  });

  it('network is part of the identity: the same hex on Ethereum and on Base are two assets', () => {
    expect(compositeAssetKey('ethereum', HEX)).not.toBe(compositeAssetKey('base', HEX));
    const eth = assetSqlMatch(cols, 'ethereum', HEX);
    expect(eth.params.slice(0, -1)).toEqual(canonicalChainMatchForms('ethereum'));
    expect(canonicalChainMatchForms('ethereum')).not.toContain('base');
    expect(canonicalChainMatchForms('base')).toContain('8453');
  });

  it('chain labels are alias-tolerant, so a real match is not lost: solana == sol == solana-mainnet == 101', () => {
    const forms = canonicalChainMatchForms('solana');
    for (const label of ['solana', 'SOL', 'solana-mainnet', 'mainnet-beta', 'sol-mainnet', '101']) {
      expect(canonicalChainMatchForms(label), label).toEqual(forms);
    }
    expect(compositeAssetKey('sol-mainnet', SOL_A)).toBe(compositeAssetKey('101', SOL_A));
    // ...but Solana devnet is a DIFFERENT network from mainnet and must not share the alias set.
    expect(canonicalChainMatchForms('solana-devnet')).not.toEqual(forms);
  });

  it('an unresolvable chain fails closed instead of widening: exact label + exact address, never folded', () => {
    const m = assetSqlMatch(cols, '900', SOL_A);
    expect(m.mode).toBe('LABEL_EXACT');
    expect(m.sql).not.toContain('LOWER(token_address)');
    expect(m.params).toEqual(['900', SOL_A]);
  });

  it('no chain label at all matches nothing — networks cannot be separated, so nothing may be selected', () => {
    for (const chain of ['', null, undefined, '   ']) {
      const m = assetSqlMatch(cols, chain, SOL_A);
      expect(m.sql, String(chain)).toBe('1 = 0');
      expect(m.params).toEqual([]);
      expect(compositeAssetKey(chain, SOL_A)).toBeNull();
    }
    expect(assetSqlMatch(cols, 'solana', '').sql).toBe('1 = 0');
  });

  it('the composite key separates the QA009-D pair and keeps one key per EVM asset', () => {
    expect(compositeAssetKey('solana', SOL_A)).not.toBe(compositeAssetKey('solana', SOL_B));
    expect(compositeAssetKey('solana', SOL_A)).toBe(compositeAssetKey('solana', SOL_A));
  });
});

/* ------------------------------------------------------- 2. the predicate, executed on a real D1 */

describe('QA009-ASSET — the three predicates against a real D1 with the real schema', () => {
  const cols = { chainColumn: 'chain_id', addressColumn: 'token_address' };

  const selectPositions = async (userId: string, ruleId: string, chainId: string, tokenAddress: string, statuses: string[]) => {
    const m = assetSqlMatch(cols, chainId, tokenAddress);
    const res = await db
      .prepare(
        `SELECT id FROM copy_positions_v2 WHERE user_id = ? AND rule_id = ? AND ${m.sql}
         AND status IN (${statuses.map(() => '?').join(', ')})`
      )
      .bind(userId, ruleId, ...m.params, ...statuses)
      .all<{ id: string }>();
    return (res.results || []).map((r) => r.id);
  };

  const selectRecentSnipes = async (userId: string, chainId: string, tokenAddress: string) => {
    const m = assetSqlMatch(cols, chainId, tokenAddress);
    const res = await db
      .prepare(
        `SELECT id FROM dex_trades WHERE user_id = ? AND ${m.sql}
         AND opened_at >= datetime('now', '-24 hours') LIMIT 1`
      )
      .bind(userId, ...m.params)
      .all<{ id: string }>();
    return (res.results || []).map((r) => r.id);
  };

  it('copy-sell close-match: the case-flipped Solana mint is NOT selected (was 1 match, is 0)', async () => {
    await mkUser('usr_asset_sql_a');
    const rule = await mkRule('rule_asset_sql_a', 'usr_asset_sql_a', { traderId: SOL_A, chainId: 'solana' });
    await mkPosition({ id: 'pos_sql_a', userId: 'usr_asset_sql_a', ruleId: 'rule_asset_sql_a', chainId: 'solana', tokenAddress: SOL_A });

    // the trader sold SOL_B — a DIFFERENT asset that only looks alike when case is folded
    expect(await selectPositions('usr_asset_sql_a', 'rule_asset_sql_a', 'solana', SOL_B, ['OPEN'])).toEqual([]);
    // positive control: the same asset is still selected, so the predicate was not simply disabled
    expect(await selectPositions('usr_asset_sql_a', 'rule_asset_sql_a', 'solana', SOL_A, ['OPEN'])).toEqual(['pos_sql_a']);
    expect(rule).toBeTruthy();
  });

  it('only-new-positions filter: a case-flipped mint no longer blocks a genuinely new token', async () => {
    await mkUser('usr_asset_sql_b');
    await mkRule('rule_asset_sql_b', 'usr_asset_sql_b', { traderId: SOL_A, chainId: 'solana' });
    await mkPosition({ id: 'pos_sql_b', userId: 'usr_asset_sql_b', ruleId: 'rule_asset_sql_b', chainId: 'solana', tokenAddress: SOL_A });
    const statuses = ['OPEN', 'PENDING_TRUST_SIGN'];

    expect(await selectPositions('usr_asset_sql_b', 'rule_asset_sql_b', 'solana', SOL_B, statuses)).toEqual([]);
    expect(await selectPositions('usr_asset_sql_b', 'rule_asset_sql_b', 'solana', SOL_A, statuses)).toEqual(['pos_sql_b']);
  });

  it('24h sniper dedupe: same asset is deduped, a case-flipped mint and another network are not', async () => {
    await mkUser('usr_asset_sql_c');
    await mkDexTrade({ id: 'dtr_sql_c', userId: 'usr_asset_sql_c', chainId: 'solana', tokenAddress: SOL_A });

    expect(await selectRecentSnipes('usr_asset_sql_c', 'solana', SOL_A)).toEqual(['dtr_sql_c']);
    expect(await selectRecentSnipes('usr_asset_sql_c', 'solana', SOL_B)).toEqual([]);
  });

  it('chain predicate: an Ethereum row does not match a Base signal for the same hex (and vice versa)', async () => {
    await mkUser('usr_asset_sql_d');
    await mkRule('rule_asset_sql_d', 'usr_asset_sql_d', { traderId: SOL_A, chainId: 'ethereum' });
    await mkPosition({ id: 'pos_sql_eth', userId: 'usr_asset_sql_d', ruleId: 'rule_asset_sql_d', chainId: 'ethereum', tokenAddress: HEX });
    await mkPosition({ id: 'pos_sql_base', userId: 'usr_asset_sql_d', ruleId: 'rule_asset_sql_d', chainId: 'base', tokenAddress: HEX });
    await mkDexTrade({ id: 'dtr_sql_eth', userId: 'usr_asset_sql_d', chainId: 'ethereum', tokenAddress: HEX });

    expect(await selectPositions('usr_asset_sql_d', 'rule_asset_sql_d', 'base', HEX, ['OPEN'])).toEqual(['pos_sql_base']);
    expect(await selectPositions('usr_asset_sql_d', 'rule_asset_sql_d', 'ethereum', HEX, ['OPEN'])).toEqual(['pos_sql_eth']);
    expect(await selectRecentSnipes('usr_asset_sql_d', 'base', HEX)).toEqual([]);
    expect(await selectRecentSnipes('usr_asset_sql_d', 'ethereum', HEX)).toEqual(['dtr_sql_eth']);
    // EVM case variants of ONE asset still dedupe to one row (acceptance: keep one key per EVM wallet)
    expect(await selectRecentSnipes('usr_asset_sql_d', 'ethereum', HEX.toLowerCase())).toEqual(['dtr_sql_eth']);
  });

  it('a legacy/odd chain label degrades to exact matching, never to a folded cross-network match', async () => {
    await mkUser('usr_asset_sql_e');
    await mkDexTrade({ id: 'dtr_sql_e', userId: 'usr_asset_sql_e', chainId: '900', tokenAddress: SOL_A });
    expect(await selectRecentSnipes('usr_asset_sql_e', '900', SOL_A)).toEqual(['dtr_sql_e']);
    expect(await selectRecentSnipes('usr_asset_sql_e', '900', SOL_B)).toEqual([]);
    expect(await selectRecentSnipes('usr_asset_sql_e', 'solana', SOL_A)).toEqual([]);
  });
});

/* ------------------------------------- 3. the upstream functions, at the real call sites (mocked provider) */

describe('QA009-ASSET — upstream functions with a mocked provider (PAPER only, no swap, no network)', () => {
  it('copy-sell closes ONLY the position of the asset the trader sold', async () => {
    await mkUser('usr_asset_up_a');
    const rule = (await mkRule('rule_asset_up_a', 'usr_asset_up_a', {
      traderId: SOL_A,
      chainId: 'solana',
      copySells: 1,
    })) as never;
    await mkPosition({ id: 'pos_up_a', userId: 'usr_asset_up_a', ruleId: 'rule_asset_up_a', chainId: 'solana', tokenAddress: SOL_A });
    await mkPosition({ id: 'pos_up_b', userId: 'usr_asset_up_a', ruleId: 'rule_asset_up_a', chainId: 'solana', tokenAddress: SOL_B });

    const res = await executeSmartCopySignalForRule(env, rule, {
      chainId: 'solana',
      tokenAddress: SOL_B,
      side: 'SELL',
      tokenSymbol: 'QATOK',
    });

    // The trader sold SOL_B, so SOL_B closes and the look-alike SOL_A stays open. Before this round the
    // folded predicate selected BOTH rows and closed a position nobody sold.
    expect(res.status).toBe('COPY_SELL_EXECUTED');
    expect(await positionStatus('pos_up_b')).toBe('CLOSED');
    expect(await positionStatus('pos_up_a')).toBe('OPEN');
    // the mocked provider was asked for a price once — for the one row that was actually selected
    expect(vi.mocked(getDexTokenPools)).toHaveBeenCalledTimes(1);
    expect(outboundCalls).toEqual([]);
  });

  it('copy-sell does not cross networks: a Base signal leaves the Ethereum position open', async () => {
    await mkUser('usr_asset_up_c');
    const rule = (await mkRule('rule_asset_up_c', 'usr_asset_up_c', {
      traderId: SOL_A,
      chainId: 'base',
      copySells: 1,
    })) as never;
    await mkPosition({ id: 'pos_up_eth', userId: 'usr_asset_up_c', ruleId: 'rule_asset_up_c', chainId: 'ethereum', tokenAddress: HEX });
    await mkPosition({ id: 'pos_up_base', userId: 'usr_asset_up_c', ruleId: 'rule_asset_up_c', chainId: 'base', tokenAddress: HEX });

    await executeSmartCopySignalForRule(env, rule, { chainId: 'base', tokenAddress: HEX, side: 'SELL' });

    expect(await positionStatus('pos_up_base')).toBe('CLOSED');
    expect(await positionStatus('pos_up_eth')).toBe('OPEN');
    expect(outboundCalls).toEqual([]);
  });

  it('sniper dedupe: the identical asset is refused, the case-flipped mint is a new listing', async () => {
    await mkUser('usr_asset_up_d');
    const cfg = (await db.prepare(`SELECT * FROM bot_configs WHERE user_id = 'usr_asset_up_d'`).first()) as never;
    await mkDexTrade({ id: 'dtr_up_d', userId: 'usr_asset_up_d', chainId: 'solana', tokenAddress: SOL_A });

    const dup = await executeSniperBuyForCandidate({ env, userId: 'usr_asset_up_d', cfg, pick: sniperPick() });
    expect(dup.ok).toBe(false);
    expect(dup.reason).toBe('ALREADY_SNIPED_24H');

    // the case-flipped mint is a DIFFERENT asset: it used to be refused as "already sniped"
    const fresh = await executeSniperBuyForCandidate({
      env,
      userId: 'usr_asset_up_d',
      cfg,
      pick: sniperPick({ candidateId: 'qa010_cand_b', tokenAddress: SOL_B, pairAddress: SOL_B }),
    });
    expect(fresh.reason, JSON.stringify(fresh)).not.toBe('ALREADY_SNIPED_24H');
    expect(outboundCalls).toEqual([]);
  });

  it('sniper dedupe: an Ethereum row does not block a Base pick, but an EVM case variant still does', async () => {
    await mkUser('usr_asset_up_e');
    const cfg = (await db.prepare(`SELECT * FROM bot_configs WHERE user_id = 'usr_asset_up_e'`).first()) as never;
    await mkDexTrade({ id: 'dtr_up_e', userId: 'usr_asset_up_e', chainId: 'ethereum', tokenAddress: HEX });

    const basePick = await executeSniperBuyForCandidate({
      env,
      userId: 'usr_asset_up_e',
      cfg,
      pick: sniperPick({ candidateId: 'qa010_cand_base', chainId: 'base', tokenAddress: HEX, pairAddress: HEX }),
    });
    expect(basePick.reason, JSON.stringify(basePick)).not.toBe('ALREADY_SNIPED_24H');

    const evmCasePick = await executeSniperBuyForCandidate({
      env,
      userId: 'usr_asset_up_e',
      cfg,
      pick: sniperPick({ candidateId: 'qa010_cand_case', chainId: 'eth', tokenAddress: HEX.toLowerCase(), pairAddress: HEX.toLowerCase() }),
    });
    expect(evmCasePick.ok).toBe(false);
    expect(evmCasePick.reason).toBe('ALREADY_SNIPED_24H');
    expect(outboundCalls).toEqual([]);
  });

  it('a pick older than the 24h window is not a duplicate (the time bound still works)', async () => {
    await mkUser('usr_asset_up_f');
    const cfg = (await db.prepare(`SELECT * FROM bot_configs WHERE user_id = 'usr_asset_up_f'`).first()) as never;
    await mkDexTrade({
      id: 'dtr_up_f',
      userId: 'usr_asset_up_f',
      chainId: 'solana',
      tokenAddress: SOL_A,
      // SQLite datetime() text, computed here because a bound parameter is data, never SQL.
      openedAt: new Date(Date.now() - 25 * 3600 * 1000).toISOString().replace('T', ' ').slice(0, 19),
    });
    const res = await executeSniperBuyForCandidate({ env, userId: 'usr_asset_up_f', cfg, pick: sniperPick() });
    expect(res.reason, JSON.stringify(res)).not.toBe('ALREADY_SNIPED_24H');
  });
});

/* ------------------------------------------------------------- 4. source guards on the call sites */

describe('QA009-ASSET — source guard: the folded, chain-blind predicate cannot come back', () => {
  const GUARDS: Array<{ file: string; mustContain: string[]; mustNotContain: string[] }> = [
    {
      file: 'dex/smart-copy.ts',
      mustContain: [
        'assetSqlMatch(',
        "{ chainColumn: 'chain_id', addressColumn: 'token_address' },\n      signal.chainId,\n      signal.tokenAddress",
        '${sellAssetMatch.sql}',
        '${dupAssetMatch.sql}',
      ],
      mustNotContain: ['LOWER(token_address) = LOWER(?)'],
    },
    {
      file: 'engine/listing-sniper.ts',
      mustContain: ['assetSqlMatch(', '${dedupeAssetMatch.sql}', 'compositeAssetKey(found.candidate.chainId'],
      mustNotContain: [
        'LOWER(token_address) = LOWER(?)',
        'String(clientCandidate.tokenAddress).trim().toLowerCase() !== found.candidate.tokenAddress.toLowerCase()',
      ],
    },
    {
      file: 'dex/screener.ts',
      mustContain: ['assetDedupeKey(', 'compositeAssetKey'],
      mustNotContain: [':${p.baseToken.address.toLowerCase()}'],
    },
    {
      file: 'engine/executor.ts',
      mustContain: ['compositeAssetKey(', 'priceKey(d.chain_id, d.token_address)'],
      mustNotContain: [
        "`${String(d.chain_id || '').toLowerCase()}:${String(d.token_address || '').toLowerCase()}`",
      ],
    },
    {
      file: 'routes/trading.ts',
      mustContain: ['dexQuoteKey(', 'compositeAssetKey'],
      mustNotContain: ['dexPricesRecord[k.toLowerCase()] = v;'],
    },
    {
      file: 'services/portfolio-accounting.ts',
      mustContain: ['dexPriceLookup(', 'compositeAssetKey'],
      mustNotContain: [
        "`${String(d.chain_id || '').toLowerCase()}:${String(d.token_address || '').toLowerCase()}`",
        "`${String(cp.chain_id || '').toLowerCase()}:${String(cp.token_address || '').toLowerCase()}`",
      ],
    },
  ];

  for (const guard of GUARDS) {
    it(`${guard.file} uses the composite asset identity`, () => {
      const src = read(guard.file);
      for (const needle of guard.mustContain) {
        expect(src, `${guard.file} must contain ${needle}`).toContain(needle);
      }
      const codeLines = src
        .split('\n')
        .filter((line) => !line.trim().startsWith('//') && !line.trim().startsWith('*'))
        .join('\n');
      for (const needle of guard.mustNotContain) {
        expect(codeLines, `${guard.file} must NOT use ${needle}`).not.toContain(needle);
      }
    });
  }

  it('no asset predicate in the worker lowercases a token address without a chain term', () => {
    const files = ['dex/smart-copy.ts', 'engine/listing-sniper.ts', 'engine/executor.ts', 'routes/trading.ts'];
    for (const file of files) {
      const hits = read(file)
        .split('\n')
        .map((line, i) => ({ line: line.trim(), no: i + 1 }))
        .filter(({ line }) => !line.startsWith('//') && !line.startsWith('*'))
        .filter(({ line }) => /token_address|tokenAddress/.test(line))
        .filter(({ line }) => /LOWER\(|toLowerCase\(\)/.test(line));
      expect(hits, `${file}: ${JSON.stringify(hits)}`).toEqual([]);
    }
  });
});
