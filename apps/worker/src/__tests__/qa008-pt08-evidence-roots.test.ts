/**
 * QA-008 / PT-08 — the three remaining evidence roots, with positive AND negative controls.
 *
 * QA-008 accepted the QA-007 work (fake hashes no longer verify, empty history stays
 * INSUFFICIENT_HISTORY, seed rows stay labelled) and then found three further defects with real
 * fixtures against the real module:
 *
 *   A. chain identity was compared by FAMILY, so a Base receipt verified an Ethereum sample
 *      (both are `evm`), and an unresolvable receipt family skipped the comparison entirely;
 *      `opts.chainId` was only a fallback, so a trader row and a sample naming different
 *      networks were never compared at all.
 *   B. `Number(null)`, `Number('')` and `Number(false)` are all `0`, so a fee that was never
 *      supplied was indistinguishable from a genuine zero fee — and the sample was promoted to
 *      OK_VERIFIED / HISTORICAL_VERIFIED / isHistoricalPerformance: true.
 *   C. the Solana "tx hash" pattern was `{32,44}` base58 CHARACTERS, which is the size of a
 *      32-byte ACCOUNT ADDRESS. A real 64-byte Ed25519 transaction signature (87–88 chars) was
 *      rejected, while a 41-char address-shaped string was accepted as a transaction id.
 *
 * This suite is the acceptance evidence for all three, plus the reachability boundary QA asked to
 * be made explicit: no public path may write a receipt.
 *
 * Pure unit level — no HTTP, no DB, no network, no chain. Every hash here is a deterministic
 * locally-computed fixture; NO on-chain existence is claimed for any of them.
 */
import { describe, expect, it } from 'vitest';
import {
  SOLANA_ADDRESS_BYTE_LENGTH,
  SOLANA_SIGNATURE_BYTE_LENGTH,
  TX_EVIDENCE_POLICY_VERSION,
  TX_VERIFICATION_REASON_FA,
  base58Decode,
  canonicalChainId,
  chainFamilyOf,
  inspectFeeUsd,
  isValidSolanaAddress,
  isValidSolanaSignature,
  isValidTxHashFormat,
  knownCanonicalChainIds,
  parseStrictNumber,
  verificationCodeReasonsFa,
  verifySourceTradeEvidence,
  type SourceTradeReceipt,
} from '../dex/tx-evidence.js';
import {
  CUSTOM_WALLET_ALLOWED_FIELDS,
  EVIDENCE_SMUGGLING_FIELDS,
  enrichSmartTraderRow,
  inspectCustomWalletInput,
  parseCopyBacktestSettings,
  simulateWalletCopyBacktest,
  type SmartWalletTraderRow,
} from '../dex/smart-copy.js';

/**
 * QA-009 MIGRATION — this fixture used to be `'QA008WalletAddress11111111111111111111'`, a string that
 * is not an address on ANY chain (and its Solana companion `'AnotherWallet111…'` is not even base58:
 * `l` is not in the alphabet). Wallet ownership was compared case-insensitively, so those positive
 * controls only ever proved "two identical strings are equal", never "two identical ADDRESSES are the
 * same wallet". QA009-D made identity chain-aware, so every wallet below is a real address that passes
 * its own chain's format and checksum rules — the EVM one is EIP-55 valid, the Solana ones decode to 32
 * base58 bytes, the Tron one is base58check valid, the TON one carries a valid CRC16/XMODEM and the
 * Cosmos one a valid bech32 polymod.
 */
// QA-009 note: the first candidate here was `0x71C7656EC7ab88b098defB751B7401B5f6d8976F`, which IS one
// of the shipped CURATED_SMART_SEEDS — and a demo seed is deliberately never `statsVerifiable`, so the
// list surface would have failed its positive control for the RIGHT reason. This one is a valid EIP-55
// address that is not a seed, which is what an ownership fixture needs to be.
const WALLET_EVM = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045';
const WALLET_SOL = '9CRPcFFuj8L8GqE796TE7vE8685Th8q2Rxf8dCXtDPV2';
/** A genuinely DIFFERENT Solana wallet (also 32 valid bytes) — the WALLET_MISMATCH fixture. */
const WALLET_SOL_OTHER = 'So11111111111111111111111111111111111111112';
const WALLET_TRON = 'T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb';
const WALLET_TON = 'EQAj/DS48LnBwrej+dHmpMiy1efxo8a50uT3ocO12OL0prpL';
const WALLET_COSMOS = 'cosmos1qv9pzxqlyckngw6zf9g9whn9d3eh4qvg3he2nj';
/** Most fixtures in this suite are ethereum/base, so `WALLET` keeps meaning "the EVM wallet". */
const WALLET = WALLET_EVM;
/** Keyed by CANONICAL network id, so aliases (`101`, `mainnet-beta`, `eth`) resolve like the verifier. */
const WALLET_BY_CANONICAL_CHAIN: Record<string, string> = {
  ethereum: WALLET_EVM, base: WALLET_EVM, bsc: WALLET_EVM, polygon: WALLET_EVM,
  'solana-mainnet': WALLET_SOL, tron: WALLET_TRON, ton: WALLET_TON, 'cosmos-hub': WALLET_COSMOS,
};
/** The wallet fixture that is a REAL address on the chain a given test names (alias-aware). */
const walletFor = (chainId: unknown): string =>
  WALLET_BY_CANONICAL_CHAIN[canonicalChainId(chainId) ?? ''] ?? WALLET_EVM;
const EVM_TX = `0x${'cd'.repeat(32)}`;
/** sha512('qa008-fixture-signature-1') — exactly 64 bytes, 88 base58 characters. */
const SOL_SIG = '2GUwupKVab3jcuEso9JdQd9TgKCGzKABi4ZDgPBEjHF85BQM5hd9qFtj5v9xAet5T9csuJycQom7Gc5kdBDuPKzw';
/** sha256('qa008-fixture-address') — exactly 32 bytes, 44 base58 characters. A key, not a tx. */
const SOL_ADDR = '2ZddFsZ6b7bQwWZy81svR5WsAZtCJd1wzSksiWXXQDtK';
const PAST = '2026-11-18T00:00:00Z';
const NOW = Date.parse('2026-11-29T00:00:00Z');

function receipt(over: Partial<SourceTradeReceipt> = {}): SourceTradeReceipt {
  const base: SourceTradeReceipt = {
    chainId: 'ethereum',
    wallet: WALLET,
    blockRef: 21_000_000,
    status: 'CONFIRMED',
    timestamp: PAST,
    feeUsd: 0.25,
    fills: [
      { side: 'BUY', priceUsd: 1, amountUsd: 100 },
      { side: 'SELL', priceUsd: 1.08, amountUsd: 108 },
    ],
    verifier: 'qa008-fixture',
    verifiedAt: '2026-11-18T00:05:00Z',
  };
  const merged = { ...base, ...over };
  // QA-009: a receipt whose chain was overridden but whose wallet was not used to carry an EVM-shaped
  // string onto (say) a Solana receipt. Identity is chain-aware now, so the wallet follows the chain.
  if (over.wallet === undefined && over.chainId !== undefined) merged.wallet = walletFor(over.chainId);
  return merged;
}

function sample(over: Record<string, unknown> = {}) {
  return {
    symbol: 'QA',
    tokenAddress: 'qa1',
    chainId: 'ethereum',
    side: 'BUY' as const,
    entryUsd: 1,
    maxGainPct: 12,
    minDrawdownPct: -3,
    finalReturnPct: 8,
    holdMins: 30,
    safetyScore: 90,
    timestamp: PAST,
    ...over,
  };
}

function traderRow(recentTrades: unknown[], over: Partial<SmartWalletTraderRow> = {}): SmartWalletTraderRow {
  const base: SmartWalletTraderRow = {
    id: 'swt_qa008',
    source_type: 'USER_CUSTOM',
    added_by_user_id: 'usr_qa008',
    wallet_address: WALLET,
    chain_id: 'ethereum',
    display_name: 'QA-008 fixture wallet',
    style_tag: 'Swing',
    roi_7d_pct: 0,
    roi_30d_pct: 0,
    realized_pnl_usd: 0,
    win_rate: 0,
    avg_hold_mins: 60,
    trades_30d: 5,
    safety_discipline_score: 90,
    is_bot_filtered: 1,
    top_tokens_json: '[]',
    recent_trades_json: JSON.stringify(recentTrades),
    last_seen_tx_hash: null,
    last_synced_at: PAST,
    is_active: 1,
    stats_provenance: 'HISTORICAL_VERIFIED',
    verified_tx_count: 0,
  };
  const merged = { ...base, ...over };
  // QA-009: same rule as `receipt()` — the trader row's wallet must be real on the row's own chain.
  if (over.wallet_address === undefined && over.chain_id !== undefined) {
    merged.wallet_address = walletFor(over.chain_id);
  }
  return merged;
}

const OPTS = {
  orderSizeUsd: 100,
  tp1Pct: 30,
  tp2Pct: 75,
  stopLossPct: 20,
  trailingActivatePct: 25,
  trailingDropPct: 10,
  breakEvenPct: 18,
  minSafetyScore: 60,
  reverseCopy: false,
};

const verify = (trade: unknown, chainId: unknown) =>
  verifySourceTradeEvidence(trade as never, { walletAddress: walletFor(chainId), chainId, now: NOW });

describe('QA-008/PT-08 root A — canonical NETWORK identity, not chain family', () => {
  it('resolves aliases of ONE network to the same canonical id, and keeps networks distinct', () => {
    // Real aliases must still match — this is the positive control that keeps the fix from being
    // "reject everything".
    expect(canonicalChainId('ethereum')).toBe('ethereum');
    expect(canonicalChainId('ETH')).toBe('ethereum');
    expect(canonicalChainId('mainnet')).toBe('ethereum');
    expect(canonicalChainId(1)).toBe('ethereum');
    expect(canonicalChainId(' 1 ')).toBe('ethereum');
    expect(canonicalChainId('Solana-Mainnet')).toBe('solana-mainnet');
    expect(canonicalChainId('mainnet-beta')).toBe('solana-mainnet');
    expect(canonicalChainId('solana_mainnet')).toBe('solana-mainnet');
    expect(canonicalChainId(101)).toBe('solana-mainnet');
    // Regression found while writing this suite: `chainFamilyOf` normalises its input, so the
    // separator-bearing entries in SOLANA_IDS could never match and these aliases were DEAD —
    // they resolved to family `unknown` and therefore to CHAIN_UNSUPPORTED_FOR_VERIFICATION.
    for (const solanaAlias of ['solana-mainnet', 'mainnet-beta', 'solana_mainnet', 'Solana-Mainnet']) {
      expect(chainFamilyOf(solanaAlias), solanaAlias).toBe('solana');
      expect(canonicalChainId(solanaAlias), solanaAlias).toBe('solana-mainnet');
    }
    expect(chainFamilyOf('arbitrum-one')).toBe('evm');
    expect(chainFamilyOf('zksync-era')).toBe('evm');
    expect(chainFamilyOf('cosmos-hub')).toBe('cosmos');
    // Distinct networks never collapse into each other, even inside one family.
    expect(canonicalChainId('base')).not.toBe(canonicalChainId('ethereum'));
    expect(canonicalChainId(8453)).toBe('base');
    expect(canonicalChainId(1)).not.toBe(canonicalChainId(8453));
    expect(canonicalChainId('bsc')).not.toBe(canonicalChainId('ethereum'));
    expect(canonicalChainId('solana-mainnet')).not.toBe(canonicalChainId('solana-devnet'));
    // Every Cosmos-ecosystem chain is its own network.
    expect(new Set(['cosmos', 'osmosis', 'injective', 'sei', 'celestia'].map(canonicalChainId)).size).toBe(5);
    // Unresolvable is null, never "compatible with everything".
    for (const bad of ['not-a-real-chain', 'made-up-chain', '', null, undefined, 0, {}, [], false]) {
      expect(canonicalChainId(bad), String(bad)).toBeNull();
    }
    // The legacy `900` alias keeps its family (so hash format is still checkable) but has NO
    // canonical identity, so it fails closed instead of silently matching mainnet.
    expect(chainFamilyOf('900')).toBe('solana');
    expect(canonicalChainId('900')).toBeNull();
  });

  it('invariant: every resolvable canonical alias also has a known chain family', () => {
    // Guards against future drift between the format table and the identity table. An alias with a
    // canonical id but an unknown family would validate nothing while claiming an identity.
    const aliases = ['ethereum', 'eth', 'mainnet', '1', 'base', '8453', 'bsc', '56', 'polygon', '137',
      'arbitrum', '42161', 'optimism', '10', 'avalanche', '43114', 'fantom', '250', 'cronos', '25',
      'linea', '59144', 'blast', '81457', 'scroll', '534352', 'zksync', '324', 'gnosis', '100',
      'celo', '42220', 'moonbeam', '1284', 'solana', 'sol', 'solana-mainnet', 'mainnet-beta', '101',
      'solana-devnet', 'solana-testnet', 'tron', 'trx', '728126424', 'ton', 'theopennetwork', '607',
      'cosmos', 'osmosis', 'injective', 'sei', 'celestia', 'juno', 'kujira', 'dymension'];
    for (const a of aliases) {
      expect(canonicalChainId(a), a).not.toBeNull();
      expect(chainFamilyOf(a), a).not.toBe('unknown');
    }
    expect(knownCanonicalChainIds().length).toBeGreaterThan(20);
  });

  it('QA fixture A1: a Base receipt for an Ethereum sample is a CHAIN_MISMATCH, not verified', () => {
    const res = verify(sample({ chainId: 'ethereum', sourceTxHash: EVM_TX, sourceWallet: WALLET,
      sourceReceipt: receipt({ chainId: 'base' }) }), 'ethereum');
    expect(res.verified).toBe(false);
    expect(res.codes).toContain('CHAIN_MISMATCH');
    // Both are `evm`, which is exactly why the old family comparison accepted this.
    expect(chainFamilyOf('ethereum')).toBe('evm');
    expect(chainFamilyOf('base')).toBe('evm');
  });

  it('QA fixture A2: a sample chain that contradicts the trader row is a CHAIN_MISMATCH', () => {
    const res = verify(sample({ chainId: 'ethereum', sourceTxHash: EVM_TX, sourceWallet: WALLET,
      sourceReceipt: receipt({ chainId: 'ethereum' }) }), 'base');
    expect(res.verified).toBe(false);
    expect(res.codes).toContain('CHAIN_MISMATCH');
    // Numeric form of the same contradiction. The `as never` casts are deliberate: `chainId` is
    // typed `string` because that is what a well-formed receipt carries, but the value arrives over
    // JSON from an untrusted writer, so the validator must survive a numeric one too.
    expect(
      verify(sample({ chainId: 1, sourceTxHash: EVM_TX, sourceReceipt: receipt({ chainId: 1 as never }) }), 8453)
        .codes
    ).toContain('CHAIN_MISMATCH');
    expect(canonicalChainId(1)).toBe(canonicalChainId('1'));
  });

  it('QA fixture A3: an unresolvable receipt chain FAILS CLOSED instead of skipping the check', () => {
    const res = verify(sample({ chainId: 'ethereum', sourceTxHash: EVM_TX, sourceWallet: WALLET,
      sourceReceipt: receipt({ chainId: 'not-a-real-chain' }) }), 'ethereum');
    expect(res.verified).toBe(false);
    expect(res.codes).toContain('CHAIN_UNRESOLVED');
    expect(res.codes).not.toContain('VERIFIED');
  });

  it('an absent or unresolvable TRADER chain also fails closed', () => {
    for (const traderChain of [undefined, null, '', 'not-a-real-chain', '900']) {
      const res = verifySourceTradeEvidence(
        sample({ chainId: 'ethereum', sourceTxHash: EVM_TX, sourceWallet: WALLET, sourceReceipt: receipt() }) as never,
        { walletAddress: WALLET, chainId: traderChain, now: NOW }
      );
      expect(res.verified, String(traderChain)).toBe(false);
      expect(res.codes, String(traderChain)).toContain('CHAIN_UNRESOLVED');
    }
  });

  it('POSITIVE CONTROL: real aliases of one network still verify end to end', () => {
    const aliasTriples: Array<[unknown, unknown, unknown]> = [
      ['ethereum', 'eth', '1'],
      ['1', 'ethereum', 'mainnet'],
      ['solana', '101', 'mainnet-beta'],
      ['base', '8453', 'base'],
    ];
    for (const [sampleChain, traderChain, receiptChain] of aliasTriples) {
      const hash = chainFamilyOf(sampleChain) === 'solana' ? SOL_SIG : EVM_TX;
      // QA-009: the wallet must be a real address for THIS alias triple's network. The EVM fixture
      // cannot be pasted onto a Solana receipt any more than a chain id can.
      const wallet = walletFor(sampleChain);
      const res = verifySourceTradeEvidence(
        sample({ chainId: sampleChain, sourceTxHash: hash, sourceWallet: wallet, sourceFeeUsd: 0.25,
          sourceReceipt: receipt({ chainId: receiptChain as string, wallet }) }) as never,
        { walletAddress: wallet, chainId: traderChain, now: NOW }
      );
      const label = `${String(sampleChain)}/${String(traderChain)}/${String(receiptChain)}`;
      expect(res.verified, label).toBe(true);
      expect(res.code, label).toBe('VERIFIED');
      expect(res.codes, label).toEqual([]);
    }
  });

  it('BACKTEST LEVEL: QA\'s exact A1 case can no longer reach OK_VERIFIED / HISTORICAL_VERIFIED', () => {
    const sim = simulateWalletCopyBacktest(
      traderRow(
        [sample({ chainId: 'ethereum', sourceTxHash: EVM_TX, sourceWallet: WALLET, sourceFeeUsd: 0.25,
          sourceReceipt: receipt({ chainId: 'base' }) })],
        { chain_id: 'ethereum', stats_provenance: 'HISTORICAL_VERIFIED', verified_tx_count: 1 }
      ),
      OPTS
    );
    expect(sim.status).not.toBe('OK_VERIFIED');
    expect(sim.historySource).not.toBe('ONCHAIN_VERIFIED');
    expect(sim.dataProvenance).not.toBe('HISTORICAL_VERIFIED');
    expect(sim.isHistoricalPerformance).toBe(false);
    expect(sim.walletStatsVerifiable).toBe(false);
    expect(sim.verifiedTradeCount).toBe(0);
    expect(sim.verification?.policyVersion).toBe(TX_EVIDENCE_POLICY_VERSION);
    // The unearned stamp on the row is downgraded, not echoed back.
    expect(enrichSmartTraderRow(
      traderRow([sample({ chainId: 'ethereum', sourceTxHash: EVM_TX, sourceReceipt: receipt({ chainId: 'base' }) })],
        { chain_id: 'ethereum', stats_provenance: 'HISTORICAL_VERIFIED' })
    ).statsVerifiable).toBe(false);
  });
});

describe('QA-008/PT-08 root B — a fee nobody supplied is NOT a fee of zero', () => {
  it('parseStrictClass refuses every JavaScript coercion that yields 0', () => {
    const table: Array<[unknown, boolean, string | null]> = [
      [0, true, null],
      [0.25, true, null],
      [-0, true, null],
      ['0', true, null],
      ['0.25', true, null],
      ['  1.5  ', true, null],
      ['1e-3', true, null],
      [null, false, 'NULL'],
      [undefined, false, 'ABSENT'],
      ['', false, 'EMPTY_STRING'],
      ['   ', false, 'EMPTY_STRING'],
      [false, false, 'BOOLEAN'],
      [true, false, 'BOOLEAN'],
      [{}, false, 'OBJECT'],
      [[], false, 'ARRAY'],
      [[0], false, 'ARRAY'],
      [() => 0, false, 'SYMBOL_OR_FUNCTION'],
      [BigInt(1), false, 'BIGINT'],
      ['abc', false, 'NON_NUMERIC_STRING'],
      ['0x10', false, 'NON_NUMERIC_STRING'],
      ['1,5', false, 'NON_NUMERIC_STRING'],
      ['12px', false, 'NON_NUMERIC_STRING'],
      ['Infinity', false, 'NON_NUMERIC_STRING'],
      ['NaN', false, 'NON_NUMERIC_STRING'],
      [Number.NaN, false, 'NOT_FINITE'],
      [Number.POSITIVE_INFINITY, false, 'NOT_FINITE'],
    ];
    for (const [input, ok, reason] of table) {
      const r = parseStrictNumber(input);
      const label =
        typeof input === 'function' ? 'fn'
        : typeof input === 'bigint' ? `${input}n`
        : (JSON.stringify(input) ?? String(input));
      expect(r.ok, label).toBe(ok);
      expect(r.reason, label).toBe(reason);
      expect(r.present, label).toBe(input !== undefined);
      if (ok) expect(typeof r.value, label).toBe('number');
    }
    // The exact coercions QA named.
    expect(Number(null)).toBe(0);
    expect(Number('')).toBe(0);
    expect(Number(false)).toBe(0);
    expect(parseStrictNumber(null).ok).toBe(false);
    expect(parseStrictNumber('').ok).toBe(false);
    expect(parseStrictNumber(false).ok).toBe(false);
  });

  it('inspectFeeUsd accepts a genuine numeric zero and refuses everything that is not a number', () => {
    expect(inspectFeeUsd(0)).toMatchObject({ present: true, ok: true, value: 0, reason: null });
    expect(inspectFeeUsd('0')).toMatchObject({ present: true, ok: true, value: 0 });
    expect(inspectFeeUsd(0.25)).toMatchObject({ ok: true, value: 0.25 });
    expect(inspectFeeUsd(undefined)).toMatchObject({ present: false, ok: false, reason: 'ABSENT' });
    expect(inspectFeeUsd(null)).toMatchObject({ present: true, ok: false, reason: 'NULL' });
    expect(inspectFeeUsd('')).toMatchObject({ present: true, ok: false, reason: 'EMPTY_STRING' });
    expect(inspectFeeUsd(false)).toMatchObject({ present: true, ok: false, reason: 'BOOLEAN' });
    expect(inspectFeeUsd(-1)).toMatchObject({ present: true, ok: false, reason: 'NEGATIVE' });
    expect(inspectFeeUsd({})).toMatchObject({ present: true, ok: false, reason: 'OBJECT' });
  });

  it('QA fixture B: feeUsd null / "" / false are rejected; a completely absent fee stays rejected', () => {
    const bad: Array<[string, unknown]> = [
      ['null', null], ['empty-string', ''], ['false', false], ['true', true],
      ['object', {}], ['array', []], ['NaN', Number.NaN], ['negative', -1],
      ['non-numeric-string', 'free'], ['hex-string', '0x0'],
    ];
    for (const [label, feeUsd] of bad) {
      const res = verify(sample({ sourceTxHash: EVM_TX, sourceWallet: WALLET,
        sourceReceipt: receipt({ feeUsd: feeUsd as never }) }), 'ethereum');
      expect(res.verified, label).toBe(false);
      // The PRIMARY code names the real problem: the cost data, not a generic incomplete receipt.
      expect(res.code, label).toBe('COST_DATA_INCOMPLETE');
      expect(res.codes, label).toContain('COST_DATA_INCOMPLETE');
      expect(res.codes, label).not.toContain('RECEIPT_INCOMPLETE');
      expect(res.codes, label).not.toContain('VERIFIED');
      expect(res.reasonFa, label).toBeTruthy();
    }
    const absent = verify(sample({ sourceTxHash: EVM_TX, sourceWallet: WALLET,
      sourceReceipt: receipt({ feeUsd: undefined as never }) }), 'ethereum');
    expect(absent.verified).toBe(false);
    expect(absent.code).toBe('RECEIPT_INCOMPLETE');
    expect(absent.codes).toContain('COST_DATA_INCOMPLETE');
  });

  it('POSITIVE CONTROL: feeUsd = 0 (a genuinely free trade) verifies with complete evidence', () => {
    const res = verify(sample({ sourceTxHash: EVM_TX, sourceWallet: WALLET, sourceFeeUsd: 0,
      sourceReceipt: receipt({ feeUsd: 0 }) }), 'ethereum');
    expect(res.verified).toBe(true);
    expect(res.code).toBe('VERIFIED');
    expect(res.codes).toEqual([]);
  });

  it('an explicitly null SAMPLE fee is incomplete cost data, exactly like the receipt fee', () => {
    // Before: `sourceFeeUsd !== null` made an explicit null "no opinion", so sample and receipt were
    // interpreted differently. Now both use one contract.
    for (const sourceFeeUsd of [null, '', false, -3, 'free']) {
      const res = verify(sample({ sourceTxHash: EVM_TX, sourceWallet: WALLET,
        sourceFeeUsd: sourceFeeUsd as never, sourceReceipt: receipt() }), 'ethereum');
      expect(res.verified, String(sourceFeeUsd)).toBe(false);
      expect(res.codes, String(sourceFeeUsd)).toContain('COST_DATA_INCOMPLETE');
    }
    // Absent stays absent: a sample simply not carrying a fee is not a cost-data failure.
    expect(verify(sample({ sourceTxHash: EVM_TX, sourceWallet: WALLET, sourceReceipt: receipt() }), 'ethereum')
      .verified).toBe(true);
  });

  it('fill prices and amounts obey the same contract — a boolean is not a price', () => {
    const bad: Array<Partial<SourceTradeReceipt>['fills']> = [
      [{ side: 'BUY', priceUsd: true as never, amountUsd: 100 }, { side: 'SELL', priceUsd: 1.08, amountUsd: 108 }],
      [{ side: 'BUY', priceUsd: 1, amountUsd: null }, { side: 'SELL', priceUsd: 1.08, amountUsd: false as never }],
      [{ side: 'BUY', priceUsd: 1, amountUsd: {} as never }, { side: 'SELL', priceUsd: 1.08, amountUsd: 108 }],
    ];
    for (const fills of bad) {
      const res = verify(sample({ sourceTxHash: EVM_TX, sourceWallet: WALLET,
        sourceReceipt: receipt({ fills: fills as never }) }), 'ethereum');
      expect(res.verified, JSON.stringify(fills)).toBe(false);
      expect(res.codes, JSON.stringify(fills)).toContain('FILL_EVIDENCE_MISSING');
    }
    // A numeric string is accepted (documented, bounded) — D1/JSON transports carry decimals as text.
    expect(verify(sample({ sourceTxHash: EVM_TX, sourceWallet: WALLET, sourceReceipt: receipt({
      fills: [{ side: 'BUY', priceUsd: '1' as never, amountUsd: '100' as never },
        { side: 'SELL', priceUsd: '1.08' as never, amountUsd: '108' as never }],
    }) }), 'ethereum').verified).toBe(true);
  });

  it('BACKTEST LEVEL: QA\'s exact B case (feeUsd null) never reaches HISTORICAL_VERIFIED', () => {
    const sim = simulateWalletCopyBacktest(
      traderRow([sample({ sourceTxHash: EVM_TX, sourceWallet: WALLET, sourceFeeUsd: 0.25,
        sourceReceipt: receipt({ feeUsd: null as never }) })],
        { chain_id: 'ethereum', stats_provenance: 'HISTORICAL_VERIFIED', verified_tx_count: 1 }),
      OPTS
    );
    expect(sim.status).not.toBe('OK_VERIFIED');
    expect(sim.dataProvenance).toBe('DEMO_SYNTHETIC');
    expect(sim.isHistoricalPerformance).toBe(false);
    expect(sim.walletStatsVerifiable).toBe(false);
    expect(sim.verifiedTradeCount).toBe(0);
    expect(sim.verification?.reasonFa).not.toBeNull();
  });

  it('net/gross: a cost nobody supplied falls back to the documented default, never to zero', () => {
    const clean = simulateWalletCopyBacktest(traderRow([], { chain_id: 'ethereum' }), OPTS);
    for (const gasFeeUsd of [null, '', false, {}, 'free']) {
      const sim = simulateWalletCopyBacktest(
        traderRow([], { chain_id: 'ethereum' }),
        { ...OPTS, gasFeeUsd: gasFeeUsd as never }
      );
      expect(sim.costs.gasFeeUsd, String(gasFeeUsd)).toBe(clean.costs.gasFeeUsd);
      expect(sim.costs.gasFeeUsd, String(gasFeeUsd)).toBe(0.25);
    }
    for (const slippagePct of [null, '', false]) {
      const sim = simulateWalletCopyBacktest(
        traderRow([], { chain_id: 'ethereum' }),
        { ...OPTS, slippagePct: slippagePct as never }
      );
      expect(sim.costs.slippagePct, String(slippagePct)).toBe(1.0);
      expect(sim.costs.roundTripCostPct, String(slippagePct)).toBe(clean.costs.roundTripCostPct);
    }
    // A deliberate zero is still honoured — the fix is about MISSING values, not cheap ones.
    expect(simulateWalletCopyBacktest(traderRow([], { chain_id: 'ethereum' }),
      { ...OPTS, gasFeeUsd: 0 }).costs.gasFeeUsd).toBe(0);
    // A numeric STRING zero is accepted too (documented, bounded: D1/JSON carry decimals as text).
    expect(simulateWalletCopyBacktest(traderRow([], { chain_id: 'ethereum' }),
      { ...OPTS, gasFeeUsd: '0' as never }).costs.gasFeeUsd).toBe(0);
  });
});

describe('QA-008/PT-08 root C — a Solana signature is 64 bytes, an address is 32', () => {
  it('decodes base58 strictly and separates the two types', () => {
    expect(base58Decode(SOL_SIG)!.length).toBe(SOLANA_SIGNATURE_BYTE_LENGTH);
    expect(base58Decode(SOL_ADDR)!.length).toBe(SOLANA_ADDRESS_BYTE_LENGTH);
    expect(isValidSolanaSignature(SOL_SIG)).toBe(true);
    expect(isValidSolanaAddress(SOL_SIG)).toBe(false);
    expect(isValidSolanaAddress(SOL_ADDR)).toBe(true);
    expect(isValidSolanaSignature(SOL_ADDR)).toBe(false);
    // Character length is not the criterion: 86 and 89 chars decode to 63 and 65 bytes.
    expect(isValidSolanaSignature('XCaMVtJNqk3iembytuQbSvafqsHyLc2JF8wDw8dPiVqsCQmBZvzQHBYaVVvunj3u15VpTauvswoj3YJHNgYCDv')).toBe(false);
    expect(isValidSolanaSignature('A3HSZQixceezZUMDcgqSdKJRb7SKX3WeXbXA8fX4iCdAZsaTPUiEPX2grVh1g4KQeuyhcrc9NNEqnUKetCY1Q4pnJ')).toBe(false);
    for (const bad of ['', '   ', null, undefined, 42, {}, '0OIl', `0x${'ab'.repeat(32)}`]) {
      expect(base58Decode(bad as never), String(bad)).toBeNull();
      expect(isValidSolanaSignature(bad), String(bad)).toBe(false);
    }
  });

  it('BACKTEST LEVEL: an address-shaped "tx hash" no longer verifies, a real signature does', () => {
    const addrShaped = simulateWalletCopyBacktest(
      traderRow([sample({ chainId: 'solana', sourceTxHash: SOL_ADDR, sourceWallet: WALLET_SOL,
        sourceFeeUsd: 0.25, sourceReceipt: receipt({ chainId: 'solana', blockRef: 268435456 }) })],
        { chain_id: 'solana', stats_provenance: 'HISTORICAL_VERIFIED', verified_tx_count: 1 }),
      OPTS
    );
    expect(addrShaped.status).not.toBe('OK_VERIFIED');
    expect(addrShaped.isHistoricalPerformance).toBe(false);
    expect(addrShaped.samples[0]?.verificationCode).toBe('TX_HASH_FORMAT_INVALID');

    const realSig = simulateWalletCopyBacktest(
      traderRow([sample({ chainId: 'solana', sourceTxHash: SOL_SIG, sourceWallet: WALLET_SOL,
        sourceFeeUsd: 0.25, sourceReceipt: receipt({ chainId: 'solana', blockRef: 268435456 }) })],
        { chain_id: 'solana', stats_provenance: 'HISTORICAL_VERIFIED', verified_tx_count: 1 }),
      OPTS
    );
    expect(realSig.status).toBe('OK_VERIFIED');
    expect(realSig.historySource).toBe('ONCHAIN_VERIFIED');
    expect(realSig.isHistoricalPerformance).toBe(true);
    expect(realSig.samples[0]?.verificationCode).toBe('VERIFIED');
  });

  it('format success alone is never VERIFIED — a well-formed signature with no receipt is NO_RECEIPT', () => {
    expect(isValidTxHashFormat(SOL_SIG, 'solana')).toBe(true);
    const res = verify(sample({ chainId: 'solana', sourceTxHash: SOL_SIG, sourceWallet: WALLET_SOL }), 'solana');
    expect(res.verified).toBe(false);
    expect(res.code).toBe('NO_RECEIPT');
    // A fabricated receipt around a well-formed hash is still only shape-checking; the wallet must
    // match, the chain must match, and both fill legs must exist.
    expect(verify(sample({ chainId: 'solana', sourceTxHash: SOL_SIG, sourceWallet: WALLET_SOL,
      sourceReceipt: receipt({ chainId: 'solana', wallet: WALLET_SOL_OTHER }) }),
      'solana').codes).toContain('WALLET_MISMATCH');
    // QA-009: a wallet that is not even a valid address for its chain is a DIFFERENT failure from a
    // wallet that is valid but belongs to somebody else. `'AnotherWallet111…'` (the old fixture) is not
    // base58 at all — `l` is not in the alphabet — so it now reports WALLET_MALFORMED instead of
    // pretending to be a plain mismatch.
    expect(verify(sample({ chainId: 'solana', sourceTxHash: SOL_SIG, sourceWallet: WALLET_SOL,
      sourceReceipt: receipt({ chainId: 'solana', wallet: 'AnotherWallet1111111111111111111111111' }) }),
      'solana').codes).toContain('WALLET_MALFORMED');
  });
});

describe('QA-008/PT-08 acceptance — the three surfaces cannot disagree about `verified`', () => {
  /**
   * The list endpoint (`enrichSmartTraderRow` → `statsVerifiable` / `verified_tx_count`), the
   * backtest report (what the UI block renders verbatim) and the per-sample verdict all go through
   * ONE function, `verifySourceTradeEvidence`. These cases pin that: a row whose evidence fails any
   * of the three roots must fail on every surface at once — no "green badge in the list, red text in
   * the report" combination, which is what QA meant by UI/API/report agreeing.
   */
  const cases: Array<{
    name: string;
    trade: Record<string, unknown>;
    rowChain: string;
    expectVerified: boolean;
    expectCode: string;
  }> = [
    {
      name: 'positive control: matching network, real fee, EVM hash',
      trade: sample({ chainId: 'ethereum', sourceTxHash: EVM_TX, sourceWallet: WALLET,
        sourceFeeUsd: 0.25, sourceReceipt: receipt() }),
      rowChain: 'ethereum', expectVerified: true, expectCode: 'VERIFIED',
    },
    {
      name: 'positive control: Solana mainnet with a real 64-byte signature',
      trade: sample({ chainId: 'solana', sourceTxHash: SOL_SIG, sourceWallet: WALLET_SOL,
        sourceFeeUsd: 0.25, sourceReceipt: receipt({ chainId: 'solana', blockRef: 268435456 }) }),
      rowChain: 'solana', expectVerified: true, expectCode: 'VERIFIED',
    },
    {
      name: 'positive control: a genuinely free trade (fee exactly 0)',
      trade: sample({ chainId: 'ethereum', sourceTxHash: EVM_TX, sourceWallet: WALLET,
        sourceFeeUsd: 0, sourceReceipt: receipt({ feeUsd: 0 }) }),
      rowChain: 'ethereum', expectVerified: true, expectCode: 'VERIFIED',
    },
    {
      name: 'root A: Ethereum sample, Base receipt',
      trade: sample({ chainId: 'ethereum', sourceTxHash: EVM_TX, sourceWallet: WALLET,
        sourceFeeUsd: 0.25, sourceReceipt: receipt({ chainId: 'base' }) }),
      rowChain: 'ethereum', expectVerified: false, expectCode: 'CHAIN_MISMATCH',
    },
    {
      name: 'root A: sample chain contradicts the trader row',
      trade: sample({ chainId: 'ethereum', sourceTxHash: EVM_TX, sourceWallet: WALLET,
        sourceFeeUsd: 0.25, sourceReceipt: receipt() }),
      rowChain: 'base', expectVerified: false, expectCode: 'CHAIN_MISMATCH',
    },
    {
      name: 'root A: unresolvable receipt chain fails closed',
      trade: sample({ chainId: 'ethereum', sourceTxHash: EVM_TX, sourceWallet: WALLET,
        sourceFeeUsd: 0.25, sourceReceipt: receipt({ chainId: 'not-a-real-chain' }) }),
      rowChain: 'ethereum', expectVerified: false, expectCode: 'CHAIN_UNRESOLVED',
    },
    {
      name: 'root B: fee null',
      trade: sample({ chainId: 'ethereum', sourceTxHash: EVM_TX, sourceWallet: WALLET,
        sourceFeeUsd: 0.25, sourceReceipt: receipt({ feeUsd: null as never }) }),
      rowChain: 'ethereum', expectVerified: false, expectCode: 'COST_DATA_INCOMPLETE',
    },
    {
      name: 'root B: fee empty string',
      trade: sample({ chainId: 'ethereum', sourceTxHash: EVM_TX, sourceWallet: WALLET,
        sourceFeeUsd: 0.25, sourceReceipt: receipt({ feeUsd: '' as never }) }),
      rowChain: 'ethereum', expectVerified: false, expectCode: 'COST_DATA_INCOMPLETE',
    },
    {
      name: 'root B: fee false',
      trade: sample({ chainId: 'ethereum', sourceTxHash: EVM_TX, sourceWallet: WALLET,
        sourceFeeUsd: 0.25, sourceReceipt: receipt({ feeUsd: false as never }) }),
      rowChain: 'ethereum', expectVerified: false, expectCode: 'COST_DATA_INCOMPLETE',
    },
    {
      name: 'root C: an account address used as a tx id',
      trade: sample({ chainId: 'solana', sourceTxHash: SOL_ADDR, sourceWallet: WALLET_SOL,
        sourceFeeUsd: 0.25, sourceReceipt: receipt({ chainId: 'solana', blockRef: 268435456 }) }),
      rowChain: 'solana', expectVerified: false, expectCode: 'TX_HASH_FORMAT_INVALID',
    },
    {
      name: 'root C: a 63-byte signature',
      trade: sample({ chainId: 'solana',
        sourceTxHash: 'XCaMVtJNqk3iembytuQbSvafqsHyLc2JF8wDw8dPiVqsCQmBZvzQHBYaVVvunj3u15VpTauvswoj3YJHNgYCDv',
        sourceWallet: WALLET_SOL, sourceFeeUsd: 0.25,
        sourceReceipt: receipt({ chainId: 'solana', blockRef: 268435456 }) }),
      rowChain: 'solana', expectVerified: false, expectCode: 'TX_HASH_FORMAT_INVALID',
    },
    {
      name: 'no receipt at all',
      trade: sample({ chainId: 'ethereum', sourceTxHash: EVM_TX, sourceWallet: WALLET }),
      rowChain: 'ethereum', expectVerified: false, expectCode: 'NO_RECEIPT',
    },
    {
      name: 'no source tx hash at all (what every synthesised row looks like)',
      trade: sample({ chainId: 'ethereum' }),
      rowChain: 'ethereum', expectVerified: false, expectCode: 'NO_SOURCE_TX',
    },
  ];

  for (const tc of cases) {
    it(`${tc.name} → one verdict on all three surfaces`, () => {
      // Surface 1 — the per-sample verdict used by every consumer.
      const evidence = verifySourceTradeEvidence(tc.trade as never, {
        // QA-009: was `walletAddress: WALLET` for every case, including the Solana ones — the EVM
        // fixture string is not a Solana address, so the acceptance harness would have asserted on a
        // malformed wallet instead of on the case under test.
        walletAddress: walletFor(tc.rowChain), chainId: tc.rowChain, now: NOW,
      });
      expect(evidence.verified).toBe(tc.expectVerified);
      expect(evidence.code).toBe(tc.expectCode);

      const row = traderRow([tc.trade], {
        chain_id: tc.rowChain,
        stats_provenance: 'HISTORICAL_VERIFIED',
        verified_tx_count: 1,
      });

      // Surface 2 — the API list row (what the wallet list card renders).
      const enriched = enrichSmartTraderRow(row);
      expect(enriched.verified_tx_count).toBe(tc.expectVerified ? 1 : 0);
      expect(enriched.statsVerifiable).toBe(tc.expectVerified);
      if (!tc.expectVerified) {
        expect(enriched.stats_provenance).not.toBe('HISTORICAL_VERIFIED');
      }

      // Surface 3 — the backtest report the UI prints verbatim.
      const sim = simulateWalletCopyBacktest(row, OPTS);
      expect(sim.samples[0]?.verified).toBe(tc.expectVerified);
      expect(sim.samples[0]?.verificationCode).toBe(tc.expectCode);
      expect(sim.verifiedTradeCount).toBe(tc.expectVerified ? 1 : 0);
      expect(sim.unverifiedTradeCount).toBe(tc.expectVerified ? 0 : 1);
      expect(sim.walletStatsVerifiable).toBe(tc.expectVerified);
      expect(sim.isHistoricalPerformance).toBe(tc.expectVerified);
      expect(sim.historySource).toBe(tc.expectVerified ? 'ONCHAIN_VERIFIED' : 'UNVERIFIED_MODEL');
      expect(sim.dataProvenance).toBe(tc.expectVerified ? 'HISTORICAL_VERIFIED' : 'DEMO_SYNTHETIC');
      expect(sim.status).toBe(tc.expectVerified ? 'OK_VERIFIED' : 'OK_UNVERIFIED');
      // The reason a user sees is always a real sentence, never a bare enum.
      if (!tc.expectVerified) expect(sim.verification?.reasonFa).toBeTruthy();
    });
  }
});

describe('QA-008/PT-08 root B at the HTTP boundary — the backtest request body', () => {
  /**
   * The route used to do `Number(body.x ?? 25)` per field. `null ?? 25` is 25, so null happened to
   * work — but `Number('')` is 0 and `'' ?? 25` is `''`, so an empty string produced a gas fee of 0
   * and a take-profit of 0%, i.e. a free, instantly-profitable simulation. The body now goes through
   * ONE strict parser that both the route and this test share.
   */
  const DEFAULTS = {
    orderSizeUsd: 25, tp1Pct: 30, tp2Pct: 75, stopLossPct: 20, trailingActivatePct: 25,
    trailingDropPct: 10, breakEvenPct: 18, minSafetyScore: 60, reverseCopy: false,
    slippagePct: 1.0, swapFeePct: 0.3, gasFeeUsd: 0.25,
  };

  it('an empty or junk body yields exactly the documented defaults', () => {
    for (const body of [undefined, null, {}, [], 'nope', 42, { gasFeeUsd: '' }, { gasFeeUsd: null },
      { gasFeeUsd: false }, { gasFeeUsd: {} }, { gasFeeUsd: 'free' }, { tp1Pct: '' },
      { orderSizeUsd: false }, { slippagePct: null }, { swapFeePct: [] }]) {
      const parsed = parseCopyBacktestSettings(body);
      expect(parsed.gasFeeUsd, JSON.stringify(body)).toBe(DEFAULTS.gasFeeUsd);
      expect(parsed.slippagePct, JSON.stringify(body)).toBe(DEFAULTS.slippagePct);
      expect(parsed.swapFeePct, JSON.stringify(body)).toBe(DEFAULTS.swapFeePct);
      expect(parsed.tp1Pct, JSON.stringify(body)).toBe(DEFAULTS.tp1Pct);
      expect(parsed.orderSizeUsd, JSON.stringify(body)).toBe(DEFAULTS.orderSizeUsd);
      expect(parsed, JSON.stringify(body)).toEqual(DEFAULTS);
    }
  });

  it('real numbers are honoured, including a deliberate zero cost, and out-of-range values clamp', () => {
    expect(parseCopyBacktestSettings({ gasFeeUsd: 0 }).gasFeeUsd).toBe(0);
    expect(parseCopyBacktestSettings({ gasFeeUsd: '0' }).gasFeeUsd).toBe(0);
    expect(parseCopyBacktestSettings({ gasFeeUsd: 1.5, slippagePct: 2, swapFeePct: 0.5,
      orderSizeUsd: 500, tp1Pct: 40, minSafetyScore: 80, reverseCopy: true }))
      .toEqual({ ...DEFAULTS, gasFeeUsd: 1.5, slippagePct: 2, swapFeePct: 0.5, orderSizeUsd: 500,
        tp1Pct: 40, minSafetyScore: 80, reverseCopy: true });
    expect(parseCopyBacktestSettings({ gasFeeUsd: 99999 }).gasFeeUsd).toBe(500);
    expect(parseCopyBacktestSettings({ orderSizeUsd: -5 }).orderSizeUsd).toBe(5);
    expect(parseCopyBacktestSettings({ slippagePct: 90 }).slippagePct).toBe(25);
    expect(parseCopyBacktestSettings({ reverseCopy: 'yes' }).reverseCopy).toBe(false);
  });

  it('the parsed settings reach the report, so net is never computed from an invisible zero cost', () => {
    // One unverified sample: an empty history returns INSUFFICIENT_HISTORY before the cost line, and
    // this check is about the cost line the user actually reads.
    const row = traderRow([sample({ chainId: 'ethereum' })], { chain_id: 'ethereum' });
    const junk = simulateWalletCopyBacktest(row, parseCopyBacktestSettings({ gasFeeUsd: '', slippagePct: null }));
    expect(junk.costs.gasFeeUsd).toBe(0.25);
    expect(junk.costs.slippagePct).toBe(1.0);
    expect(junk.costs.roundTripCostPct).toBe(2.6); // (1.0 + 0.3) * 2
    const zero = simulateWalletCopyBacktest(row, parseCopyBacktestSettings({ gasFeeUsd: 0, slippagePct: 0,
      swapFeePct: 0 }));
    expect(zero.costs.gasFeeUsd).toBe(0);
    expect(zero.costs.roundTripCostPct).toBe(0);
    // And the assumption line the user reads states the real cost, not a silent zero.
    expect(junk.assumptions.join(' ')).toContain('0.25');
    // Net vs gross: with a junk cost body the documented default cost is deducted (net < gross); with
    // an explicit zero it is not (net === gross). Neither case may hide the difference.
    const junkSample = junk.samples[0]!;
    const zeroSample = zero.samples[0]!;
    expect(junkSample.grossPct).toBeGreaterThan(0);
    expect(junkSample.pnlPct).toBeLessThan(junkSample.grossPct);
    expect(zeroSample.pnlPct).toBe(zeroSample.grossPct);
    expect(junkSample.pnlUsd).toBeLessThan(zeroSample.pnlUsd);
  });
});

describe('QA-008/PT-08 reachability — no public path may write evidence', () => {
  it('accepts only address / chain / display name', () => {
    const ok = inspectCustomWalletInput({ walletAddress: `0x${'ab'.repeat(20)}`, chainId: 'base', displayName: 'x' });
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(ok.walletAddress).toBe(`0x${'ab'.repeat(20)}`);
    expect(inspectCustomWalletInput({}).ok).toBe(false);
    expect(inspectCustomWalletInput({ walletAddress: '   ' }).ok).toBe(false);
    expect(inspectCustomWalletInput(null).ok).toBe(false);
    expect(inspectCustomWalletInput([]).ok).toBe(false);
    expect(CUSTOM_WALLET_ALLOWED_FIELDS).toEqual(['walletAddress', 'chainId', 'displayName']);
  });

  it('refuses every evidence/statistics field and NAMES it instead of dropping it silently', () => {
    for (const field of EVIDENCE_SMUGGLING_FIELDS) {
      const res = inspectCustomWalletInput({ walletAddress: `0x${'ab'.repeat(20)}`, [field]: 'anything' });
      expect(res.ok, field).toBe(false);
      if (!res.ok) {
        expect(res.rejectedFields, field).toContain(field);
        expect(res.error, field).toContain('pipeline');
      }
    }
    // A fabricated receipt — the exact object the A/B/C fixtures use — is refused.
    const smuggled = inspectCustomWalletInput({
      walletAddress: `0x${'ab'.repeat(20)}`,
      chainId: 'ethereum',
      sourceReceipt: receipt(),
      recent_trades_json: JSON.stringify([sample({ sourceReceipt: receipt() })]),
      stats_provenance: 'HISTORICAL_VERIFIED',
      roi_30d_pct: 214.4,
    });
    expect(smuggled.ok).toBe(false);
    if (!smuggled.ok) {
      expect(smuggled.rejectedFields).toEqual(
        ['recent_trades_json', 'roi_30d_pct', 'sourceReceipt', 'stats_provenance'].sort()
      );
    }
    // The aliases an older probe used to send and have silently ignored are refused too.
    for (const alias of ['sampleTrades', 'sample_trades', 'txHash', 'tx_hash', 'sourceTx', 'trades']) {
      expect(inspectCustomWalletInput({ walletAddress: 'x', [alias]: [] }).ok, alias).toBe(false);
    }
    // Case-insensitive, so camelCase/snake_case variants cannot slip through.
    expect(inspectCustomWalletInput({ walletAddress: 'x', SOURCERECEIPT: {} }).ok).toBe(false);
    expect(inspectCustomWalletInput({ walletAddress: 'x', Stats_Provenance: 'HISTORICAL_VERIFIED' }).ok).toBe(false);
  });
});

describe('QA-008/PT-08 — a report must EXPLAIN itself, not print enums', () => {
  it('every code in the summary carries a Persian reason; unknown codes stay visible', () => {
    const codes = { CHAIN_MISMATCH: 2, COST_DATA_INCOMPLETE: 1, TX_HASH_FORMAT_INVALID: 1 };
    const reasons = verificationCodeReasonsFa(codes);
    expect(Object.keys(reasons).sort()).toEqual(Object.keys(codes).sort());
    for (const [code, reason] of Object.entries(reasons)) {
      expect(reason, code).toBeTruthy();
      expect(reason, code).not.toBe(code); // not a bare enum
      expect(reason, code).toMatch(/[\u0600-\u06FF]/); // actually Persian
    }
    // An unlabelled code is passed through rather than dropped — hiding a failure would be worse.
    expect(verificationCodeReasonsFa({ SOMETHING_NEW: 1 })).toEqual({ SOMETHING_NEW: 'SOMETHING_NEW' });
    expect(verificationCodeReasonsFa({})).toEqual({});
  });

  it('the backtest report exposes a reason for every code it reports', () => {
    const sim = simulateWalletCopyBacktest(
      traderRow([
        sample({ chainId: 'ethereum', sourceTxHash: EVM_TX, sourceWallet: WALLET, sourceFeeUsd: 0.25,
          sourceReceipt: receipt({ chainId: 'base' }) }),
        sample({ chainId: 'solana', sourceTxHash: SOL_ADDR, sourceWallet: WALLET_SOL }),
      ], { chain_id: 'ethereum', stats_provenance: 'HISTORICAL_VERIFIED' }),
      OPTS
    );
    const ver = sim.verification!;
    expect(Object.keys(ver.codes).length).toBeGreaterThan(0);
    expect(Object.keys(ver.codeReasonsFa).sort()).toEqual(Object.keys(ver.codes).sort());
    for (const [code, reason] of Object.entries(ver.codeReasonsFa)) {
      expect(reason, code).toMatch(/[\u0600-\u06FF]/);
    }
    // Root A and root C are both present, and BOTH are explained — not only the first failure.
    expect(ver.codes).toHaveProperty('CHAIN_MISMATCH');
    expect(ver.codes).toHaveProperty('TX_HASH_FORMAT_INVALID');
    expect(ver.codeReasonsFa.CHAIN_MISMATCH).toBe(TX_VERIFICATION_REASON_FA.CHAIN_MISMATCH);
    expect(ver.codeReasonsFa.TX_HASH_FORMAT_INVALID).toBe(TX_VERIFICATION_REASON_FA.TX_HASH_FORMAT_INVALID);
    expect(ver.reasonFa).toBeTruthy();
    expect(sim.isHistoricalPerformance).toBe(false);
  });

  it('every verification code has a Persian reason (no code can ship unexplained)', () => {
    const codes: string[] = [
      'VERIFIED', 'NO_SOURCE_TX', 'TX_HASH_FORMAT_INVALID', 'CHAIN_UNSUPPORTED_FOR_VERIFICATION',
      'CHAIN_UNRESOLVED', 'CHAIN_MISMATCH', 'WALLET_MISMATCH', 'WALLET_MALFORMED', 'NO_RECEIPT',
      'RECEIPT_INCOMPLETE', 'RECEIPT_NOT_CONFIRMED', 'TIMESTAMP_INVALID', 'FILL_EVIDENCE_MISSING',
      'COST_DATA_INCOMPLETE',
    ];
    for (const code of codes) {
      const reason = TX_VERIFICATION_REASON_FA[code as keyof typeof TX_VERIFICATION_REASON_FA];
      expect(reason, code).toBeTruthy();
      expect(reason, code).toMatch(/[\u0600-\u06FF]/);
    }
    // `TX_VERIFICATION_REASON_FA` is typed `Record<TxVerificationCode, string>`, so the compiler
    // already forbids a code without a reason; this pins the SET so adding or dropping a code is a
    // deliberate, reviewed change rather than a silent one.
    // 13 -> 14: QA009-D added WALLET_MALFORMED. No code was dropped, and the unresolvable-network case
    // deliberately reuses CHAIN_UNRESOLVED instead of adding a second code for the same root cause.
    expect(codes.length).toBe(14);
    expect(Object.keys(TX_VERIFICATION_REASON_FA).sort()).toEqual(codes.slice().sort());
  });
});
