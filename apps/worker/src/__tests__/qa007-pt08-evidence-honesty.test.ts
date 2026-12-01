/**
 * QA007 / PT-08 — "verified" must mean a document, not a string of 8+ characters.
 *
 * QA-007 reproduced two independent failures:
 *
 *   A) In the real browser, curated DEMO_SEED wallets (`Solana Alpha Whale #1`, Base Smart Money,
 *      Raydium) still wore the «واقعی» badge and showed 24h/7d/30d/PnL profits with no demo
 *      distinction, because the badge was built from `is_bot_filtered === 1` and the default sort
 *      was ROI. The API already sent `stats_provenance: "DEMO_SEED"` / `statsVerifiable: false`;
 *      the UI simply did not consume it.
 *
 *   B) Against the real function, a row with `stats_provenance = USER_CUSTOM_UNVERIFIED` and
 *      `verified_tx_count = 0` became `status: OK_VERIFIED`, `isHistoricalPerformance: true`,
 *      `dataProvenance: HISTORICAL_VERIFIED`, `historySource: ONCHAIN_VERIFIED` after being handed
 *      `sourceTxHash: "not-a-tx"` and then `"FAKE_TX_123"` — because the check was
 *      `hash.trim().length >= 8`. The same report contradicted itself
 *      (`walletStatsVerifiable: false` next to `isHistoricalPerformance: true`).
 *
 * This suite pins the new contract: chain-format hash + chain match + CONFIRMED receipt carrying
 * wallet/block/time/both fill legs/fee. Everything else stays unverified, and the report can no
 * longer claim historical performance unless the wallet-level stats are verified too.
 *
 * Pure unit level — no HTTP, no DB, no network. PAPER/fixture data only.
 */
import { describe, expect, it } from 'vitest';
import {
  SOLANA_SIGNATURE_BYTE_LENGTH,
  TX_EVIDENCE_POLICY_VERSION,
  TX_VERIFICATION_REASON_FA,
  allSamplesVerified,
  base58Decode,
  canonicalChainId,
  chainFamilyOf,
  isValidSolanaAddress,
  isValidSolanaSignature,
  isValidTxHashFormat,
  summarizeVerificationCodes,
  verifySourceTradeEvidence,
  type SourceTradeReceipt,
} from '../dex/tx-evidence.js';
import {
  COPY_BACKTEST_SIMULATOR_VERSION,
  enrichSmartTraderRow,
  isCuratedSmartSeedWallet,
  simulateWalletCopyBacktest,
  type SmartWalletTraderRow,
} from '../dex/smart-copy.js';

/**
 * QA-009 MIGRATION — both of these used to be strings that are not addresses on any chain
 * (`'QA007WalletAddress111111111111111111111'` and `'Som3OtherWalletAddress111111111111111111'`).
 * This suite defaults to Solana, so the wallet fixtures are now real 32-byte base58 addresses, plus a
 * real EIP-55 EVM address for the tests that name `bsc`.
 */
const WALLET = '9CRPcFFuj8L8GqE796TE7vE8685Th8q2Rxf8dCXtDPV2';
const OTHER_WALLET = 'So11111111111111111111111111111111111111112';
// QA-009 note: the first candidate here was `0x71C7656EC7ab88b098defB751B7401B5f6d8976F`, which IS one
// of the shipped CURATED_SMART_SEEDS — and a demo seed is deliberately never `statsVerifiable`, so the
// list surface would have failed its positive control for the RIGHT reason. This one is a valid EIP-55
// address that is not a seed, which is what an ownership fixture needs to be.
const WALLET_EVM = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045';
/** Keyed by CANONICAL network id, so aliases resolve the way the verifier resolves them. */
const WALLET_BY_CANONICAL_CHAIN: Record<string, string> = {
  ethereum: WALLET_EVM, base: WALLET_EVM, bsc: WALLET_EVM, polygon: WALLET_EVM,
  'solana-mainnet': WALLET, tron: 'T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb',
  ton: 'EQAj/DS48LnBwrej+dHmpMiy1efxo8a50uT3ocO12OL0prpL',
  'cosmos-hub': 'cosmos1qv9pzxqlyckngw6zf9g9whn9d3eh4qvg3he2nj',
};
const walletFor = (chainId: unknown): string =>
  WALLET_BY_CANONICAL_CHAIN[canonicalChainId(chainId) ?? ''] ?? WALLET;
/**
 * QA-008 root C — CORRECTED FIXTURE. The previous value
 * `'3Jf5Qv8mZqLmKqR6mR3vYqPzQxQzYqPzQxQzYqPzQ'` was 41 base58 characters that decode to 30 BYTES:
 * an address-shaped string, not a transaction. A Solana transaction id is the first signature of the
 * transaction — an Ed25519 signature of exactly 64 bytes, i.e. 87–88 base58 characters. The value
 * below is `sha512('qa008-fixture-signature-1')`, a real 64-byte string used purely as a FORMAT
 * fixture: it is deterministic, round-trips through base58, and no on-chain existence is claimed.
 */
const SOL_TX = '2GUwupKVab3jcuEso9JdQd9TgKCGzKABi4ZDgPBEjHF85BQM5hd9qFtj5v9xAet5T9csuJycQom7Gc5kdBDuPKzw';
/** Second 64-byte signature fixture: `sha512('qa008-fixture-signature-2')`. */
const SOL_TX_2 = '2FAm2ijhXqJHUTPWeByp2BMHsPUgBwFiG1vSXdz5V2DQw1RTQSEXWT8Er4dxUVieqYRifkYFj4rdTbdAHCgDMk7Z';
/** A 32-byte Solana ACCOUNT address (`sha256('qa008-fixture-address')`) — must NOT pass as a tx id. */
const SOL_ADDRESS = '2ZddFsZ6b7bQwWZy81svR5WsAZtCJd1wzSksiWXXQDtK';
/** Valid EVM tx hash: 0x + 64 hex. */
const EVM_TX = `0x${'ab'.repeat(32)}`;

const PAST = '2026-11-18T00:00:00Z';

function receipt(over: Partial<SourceTradeReceipt> = {}): SourceTradeReceipt {
  const base: SourceTradeReceipt = {
    chainId: 'solana',
    wallet: WALLET,
    blockRef: 268435456,
    status: 'CONFIRMED',
    timestamp: PAST,
    feeUsd: 0.25,
    fills: [
      { side: 'BUY', priceUsd: 1, amountUsd: 100 },
      { side: 'SELL', priceUsd: 1.08, amountUsd: 108 },
    ],
    verifier: 'qa007-fixture',
    verifiedAt: '2026-11-18T00:05:00Z',
  };
  const merged = { ...base, ...over };
  // QA-009: the receipt's wallet must be a real address for the receipt's own chain.
  if (over.wallet === undefined && over.chainId !== undefined) merged.wallet = walletFor(over.chainId);
  return merged;
}

function sample(over: Record<string, unknown> = {}) {
  return {
    symbol: 'QA',
    tokenAddress: 'qa1',
    chainId: 'solana',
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
    id: 'swt_qa007',
    source_type: 'USER_CUSTOM',
    added_by_user_id: 'usr_qa007',
    wallet_address: WALLET,
    chain_id: 'solana',
    display_name: 'QA-007 fixture wallet',
    style_tag: 'Swing',
    roi_7d_pct: 12,
    roi_30d_pct: 40,
    realized_pnl_usd: 900,
    win_rate: 70,
    avg_hold_mins: 60,
    trades_30d: 5,
    safety_discipline_score: 90,
    is_bot_filtered: 1,
    top_tokens_json: '[]',
    recent_trades_json: JSON.stringify(recentTrades),
    last_seen_tx_hash: null,
    last_synced_at: PAST,
    is_active: 1,
    stats_provenance: 'USER_CUSTOM_UNVERIFIED',
    verified_tx_count: 0,
  };
  const merged = { ...base, ...over };
  // QA-009: the row's wallet must be a real address on the row's own chain.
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

describe('QA007/PT-08 — chain/hash format primitives', () => {
  it('maps chain labels to a family whose hash format can actually be validated', () => {
    expect(chainFamilyOf('solana')).toBe('solana');
    expect(chainFamilyOf('SOL')).toBe('solana');
    expect(chainFamilyOf('bsc')).toBe('evm');
    expect(chainFamilyOf('56')).toBe('evm');
    expect(chainFamilyOf('arbitrum')).toBe('evm');
    expect(chainFamilyOf('tron')).toBe('tron');
    expect(chainFamilyOf('ton')).toBe('ton');
    expect(chainFamilyOf('osmosis')).toBe('cosmos');
    expect(chainFamilyOf('made-up-chain')).toBe('unknown');
    expect(chainFamilyOf('')).toBe('unknown');
    expect(chainFamilyOf(null)).toBe('unknown');
  });

  it('accepts only hashes shaped like that chain’s transaction hash', () => {
    expect(isValidTxHashFormat(SOL_TX, 'solana')).toBe(true);
    expect(isValidTxHashFormat(SOL_TX_2, 'solana')).toBe(true);
    expect(isValidTxHashFormat(EVM_TX, 'solana')).toBe(false);
    expect(isValidTxHashFormat(EVM_TX, 'bsc')).toBe(true);
    expect(isValidTxHashFormat(SOL_TX, 'bsc')).toBe(false);
    expect(isValidTxHashFormat('not-a-tx', 'solana')).toBe(false);
    expect(isValidTxHashFormat('FAKE_TX_123', 'solana')).toBe(false);
    expect(isValidTxHashFormat('0OIl'.repeat(12), 'solana')).toBe(false); // excluded base58 chars
    expect(isValidTxHashFormat(EVM_TX, 'made-up-chain')).toBe(false);
    expect(isValidTxHashFormat('', 'solana')).toBe(false);
    expect(isValidTxHashFormat(null, 'solana')).toBe(false);
  });

  it('QA-008 root C: a Solana ACCOUNT ADDRESS is not a transaction id', () => {
    // 32 bytes / 44 base58 chars — a perfectly valid public key, and exactly what the old
    // `{32,44}` character range was accepting as a tx hash.
    expect(isValidSolanaAddress(SOL_ADDRESS)).toBe(true);
    expect(isValidSolanaSignature(SOL_ADDRESS)).toBe(false);
    expect(isValidTxHashFormat(SOL_ADDRESS, 'solana')).toBe(false);
    // The two fixtures this suite used before the correction: 41 and 42 chars, 30 and 31 bytes.
    for (const addressShaped of [
      '3Jf5Qv8mZqLmKqR6mR3vYqPzQxQzYqPzQxQzYqPzQ',
      '5AbcDefGhJkmNopQrStUvWxYz123456789ABCDEFGH',
    ]) {
      expect(isValidTxHashFormat(addressShaped, 'solana'), addressShaped).toBe(false);
      expect(base58Decode(addressShaped)!.length, addressShaped).toBeLessThan(SOLANA_SIGNATURE_BYTE_LENGTH);
    }
    // A real signature is exactly 64 bytes once decoded — length in CHARACTERS is not the test.
    expect(base58Decode(SOL_TX)!.length).toBe(SOLANA_SIGNATURE_BYTE_LENGTH);
    expect(isValidSolanaSignature(SOL_TX)).toBe(true);
    expect(isValidSolanaAddress(SOL_TX)).toBe(false);
    // Invalid alphabet and invalid BYTE length both fail — and note that character length is NOT the
    // criterion: an 87-char prefix of a valid signature still decodes to 64 bytes, while the 63- and
    // 65-byte fixtures below are 86 and 89 characters. Any `{n,m}` character range is therefore the
    // wrong test, which is exactly what made the old `{32,44}` range accept an address as a tx id.
    expect(base58Decode('0OIl')).toBeNull();
    expect(base58Decode('')).toBeNull();
    expect(base58Decode(null)).toBeNull();
    expect(base58Decode(SOL_TX.slice(0, 87))!.length).toBe(SOLANA_SIGNATURE_BYTE_LENGTH);
    expect(isValidSolanaSignature(SOL_TX.slice(0, 87))).toBe(true); // 87 chars, still 64 bytes
    const SOL_SIG_63B = 'XCaMVtJNqk3iembytuQbSvafqsHyLc2JF8wDw8dPiVqsCQmBZvzQHBYaVVvunj3u15VpTauvswoj3YJHNgYCDv';
    const SOL_SIG_65B = 'A3HSZQixceezZUMDcgqSdKJRb7SKX3WeXbXA8fX4iCdAZsaTPUiEPX2grVh1g4KQeuyhcrc9NNEqnUKetCY1Q4pnJ';
    expect(SOL_SIG_63B.length).toBe(86);
    expect(SOL_SIG_65B.length).toBe(89);
    expect(base58Decode(SOL_SIG_63B)!.length).toBe(63);
    expect(base58Decode(SOL_SIG_65B)!.length).toBe(65);
    expect(isValidSolanaSignature(SOL_SIG_63B)).toBe(false);
    expect(isValidSolanaSignature(SOL_SIG_65B)).toBe(false);
    expect(isValidTxHashFormat(SOL_SIG_63B, 'solana')).toBe(false);
    expect(isValidTxHashFormat(SOL_SIG_65B, 'solana')).toBe(false);
    expect(isValidSolanaSignature(SOL_TX + SOL_TX)).toBe(false); // 129 bytes
    expect(
      verifySourceTradeEvidence(sample({ sourceTxHash: SOL_TX }), {
        walletAddress: WALLET,
        chainId: 'solana',
      }).code
    ).toBe('NO_RECEIPT');
  });
});

describe('QA007/PT-08 — the receipt-required evidence contract', () => {
  const opts = { walletAddress: WALLET, chainId: 'solana', now: Date.parse('2026-11-29T00:00:00Z') };

  it('QA-007 finding B: the two exact fake hashes QA used are NOT verified', () => {
    for (const fake of ['not-a-tx', 'FAKE_TX_123']) {
      const res = verifySourceTradeEvidence(sample({ sourceTxHash: fake }), opts);
      expect(res.verified, fake).toBe(false);
      expect(res.codes, fake).toContain('TX_HASH_FORMAT_INVALID');
      expect(res.codes, fake).toContain('NO_RECEIPT');
      expect(res.reasonFa.length).toBeGreaterThan(20);
    }
  });

  it('a plausible, correctly-formatted hash WITHOUT a receipt is still unverified', () => {
    const res = verifySourceTradeEvidence(sample({ sourceTxHash: SOL_TX, sourceWallet: WALLET }), opts);
    expect(res.verified).toBe(false);
    expect(res.code).toBe('NO_RECEIPT');
    expect(TX_VERIFICATION_REASON_FA.NO_RECEIPT).toContain('رسید');
  });

  it('a receipt from a DIFFERENT wallet proves nothing about this trader', () => {
    const res = verifySourceTradeEvidence(
      sample({ sourceTxHash: SOL_TX, sourceWallet: OTHER_WALLET, sourceReceipt: receipt({ wallet: OTHER_WALLET }) }),
      opts
    );
    expect(res.verified).toBe(false);
    expect(res.codes).toContain('WALLET_MISMATCH');
  });

  it('an unconfirmed / failed receipt is not evidence', () => {
    for (const status of ['PENDING', 'FAILED', '']) {
      const res = verifySourceTradeEvidence(
        sample({ sourceTxHash: SOL_TX, sourceReceipt: receipt({ status }) }),
        opts
      );
      expect(res.verified, status).toBe(false);
      expect(res.codes, status).toContain('RECEIPT_NOT_CONFIRMED');
    }
  });

  it('an incomplete receipt (missing block, wallet, time, fills or fee) is rejected', () => {
    const incomplete: Array<Partial<SourceTradeReceipt>> = [
      { blockRef: null },
      { wallet: '' },
      { timestamp: '' },
      { fills: [] },
      { chainId: '' },
    ];
    for (const over of incomplete) {
      const res = verifySourceTradeEvidence(
        sample({ sourceTxHash: SOL_TX, sourceReceipt: receipt(over) }),
        opts
      );
      expect(res.verified, JSON.stringify(over)).toBe(false);
      expect(res.codes, JSON.stringify(over)).toContain('RECEIPT_INCOMPLETE');
    }
  });

  it('QA-008: a fee that is PRESENT but not a real number is diagnosed as cost data, not as a hole', () => {
    // Migrated from the case above, where `{ feeUsd: Number.NaN }` asserted RECEIPT_INCOMPLETE. Under
    // the QA-008 root-B contract the fee has its own precise diagnosis so the report can name the
    // actual problem: a field nobody supplied vs a field supplied with junk are different failures.
    for (const feeUsd of [Number.NaN, null, '', false]) {
      const res = verifySourceTradeEvidence(
        sample({ sourceTxHash: SOL_TX, sourceReceipt: receipt({ feeUsd: feeUsd as never }) }),
        opts
      );
      const label = String(feeUsd);
      expect(res.verified, label).toBe(false);
      expect(res.code, label).toBe('COST_DATA_INCOMPLETE');
      expect(res.codes, label).not.toContain('RECEIPT_INCOMPLETE');
    }
    // A fee that is entirely ABSENT is still a structural hole.
    const absent = verifySourceTradeEvidence(
      sample({ sourceTxHash: SOL_TX, sourceReceipt: receipt({ feeUsd: undefined as never }) }),
      opts
    );
    expect(absent.verified).toBe(false);
    expect(absent.codes).toContain('RECEIPT_INCOMPLETE');
    expect(absent.codes).toContain('COST_DATA_INCOMPLETE');
  });

  it('a PnL claim needs BOTH fill legs — a lone BUY is not a closed trade', () => {
    const buyOnly = receipt({ fills: [{ side: 'BUY', priceUsd: 1, amountUsd: 100 }] });
    const res = verifySourceTradeEvidence(sample({ sourceTxHash: SOL_TX, sourceReceipt: buyOnly }), opts);
    expect(res.verified).toBe(false);
    expect(res.codes).toContain('FILL_EVIDENCE_MISSING');
  });

  it('fill legs need finite positive prices and amounts', () => {
    const badFills = receipt({
      fills: [
        { side: 'BUY', priceUsd: 0, amountUsd: 100 },
        { side: 'SELL', priceUsd: 1.08, amountUsd: Number.NaN },
      ],
    });
    const res = verifySourceTradeEvidence(sample({ sourceTxHash: SOL_TX, sourceReceipt: badFills }), opts);
    expect(res.verified).toBe(false);
    expect(res.codes).toContain('FILL_EVIDENCE_MISSING');
  });

  it('incomplete cost data (negative or non-finite fee) is rejected', () => {
    for (const feeUsd of [-1, Number.NaN]) {
      const res = verifySourceTradeEvidence(
        sample({ sourceTxHash: SOL_TX, sourceReceipt: receipt({ feeUsd }) }),
        opts
      );
      expect(res.verified, String(feeUsd)).toBe(false);
      expect(res.codes, String(feeUsd)).toContain('COST_DATA_INCOMPLETE');
    }
    const res2 = verifySourceTradeEvidence(
      sample({ sourceTxHash: SOL_TX, sourceFeeUsd: -5, sourceReceipt: receipt() }),
      opts
    );
    expect(res2.verified).toBe(false);
    expect(res2.codes).toContain('COST_DATA_INCOMPLETE');
  });

  it('a future or unparseable timestamp is rejected', () => {
    const future = receipt({ timestamp: new Date(opts.now + 3_600_000).toISOString() });
    const res = verifySourceTradeEvidence(sample({ sourceTxHash: SOL_TX, sourceReceipt: future }), opts);
    expect(res.verified).toBe(false);
    expect(res.codes).toContain('TIMESTAMP_INVALID');

    const garbage = receipt({ timestamp: 'not-a-date' });
    expect(verifySourceTradeEvidence(sample({ sourceTxHash: SOL_TX, sourceReceipt: garbage }), opts).codes).toContain(
      'TIMESTAMP_INVALID'
    );
  });

  it('a receipt for another chain than the sample is a chain mismatch', () => {
    const res = verifySourceTradeEvidence(
      sample({ sourceTxHash: SOL_TX, sourceReceipt: receipt({ chainId: 'bsc', wallet: WALLET_EVM }) }),
      opts
    );
    expect(res.verified).toBe(false);
    expect(res.codes).toContain('CHAIN_MISMATCH');
  });

  it('an unsupported chain can never be verified, even with a receipt', () => {
    const res = verifySourceTradeEvidence(
      sample({ chainId: 'made-up-chain', sourceTxHash: SOL_TX, sourceReceipt: receipt({ chainId: 'made-up-chain' }) }),
      { walletAddress: WALLET, chainId: 'made-up-chain', now: opts.now }
    );
    expect(res.verified).toBe(false);
    expect(res.codes).toContain('CHAIN_UNSUPPORTED_FOR_VERIFICATION');
  });

  it('a missing hash is NO_SOURCE_TX, whatever else is present', () => {
    const res = verifySourceTradeEvidence(sample({ sourceReceipt: receipt() }), opts);
    expect(res.verified).toBe(false);
    expect(res.code).toBe('NO_SOURCE_TX');
  });

  it('EVM evidence verifies on an EVM chain and nowhere else', () => {
    const evmOpts = { walletAddress: WALLET_EVM, chainId: 'bsc', now: opts.now };
    const good = verifySourceTradeEvidence(
      sample({ chainId: 'bsc', sourceTxHash: EVM_TX, sourceWallet: WALLET_EVM, sourceReceipt: receipt({ chainId: 'bsc' }) }),
      evmOpts
    );
    expect(good.verified).toBe(true);
    expect(good.code).toBe('VERIFIED');

    const wrongChain = verifySourceTradeEvidence(
      sample({ chainId: 'solana', sourceTxHash: EVM_TX, sourceReceipt: receipt() }),
      opts
    );
    expect(wrongChain.verified).toBe(false);
    expect(wrongChain.codes).toContain('TX_HASH_FORMAT_INVALID');
  });

  it('a complete Solana document verifies, and FINALIZED counts as confirmed', () => {
    const res = verifySourceTradeEvidence(
      sample({
        sourceTxHash: SOL_TX,
        sourceWallet: WALLET,
        sourceTxAt: PAST,
        sourceFeeUsd: 0.25,
        sourceReceipt: receipt({ status: 'FINALIZED' }),
      }),
      opts
    );
    expect(res.verified).toBe(true);
    expect(res.codes).toEqual([]);
    expect(res.reasonFa).toBe(TX_VERIFICATION_REASON_FA.VERIFIED);
  });

  it('aggregation helpers report per-code counts and the all-verified rule', () => {
    const results = [
      verifySourceTradeEvidence(sample({ sourceTxHash: SOL_TX, sourceReceipt: receipt() }), opts),
      verifySourceTradeEvidence(sample({ sourceTxHash: 'not-a-tx' }), opts),
      verifySourceTradeEvidence(sample({}), opts),
    ];
    const codes = summarizeVerificationCodes(results);
    expect(codes['VERIFIED']).toBe(1);
    expect(codes['TX_HASH_FORMAT_INVALID']).toBe(1);
    expect(codes['NO_SOURCE_TX']).toBe(1);
    expect(allSamplesVerified(results)).toBe(false);
    expect(allSamplesVerified([results[0]!])).toBe(true);
    expect(allSamplesVerified([])).toBe(false);
    // QA-008: the evidence contract changed (canonical chain, strict fee, Solana signature), so the
    // policy version moved with it — a report must say which contract judged it.
    // QA-009: the contract changed (wallet identity is chain-aware), so the policy version moved.
    expect(TX_EVIDENCE_POLICY_VERSION).toBe('1.2.0-qa009-d');
  });
});

describe('QA007/PT-08 — the copy-backtest report can no longer contradict itself', () => {
  it('QA acceptance matrix: none of these may become historical-verified', () => {
    const cases: Array<{ name: string; trades: unknown[]; over?: Partial<SmartWalletTraderRow> }> = [
      { name: 'curated demo seed with fixed profits', trades: [sample({}), sample({ symbol: 'QA2' })], over: { stats_provenance: 'DEMO_SEED' } },
      { name: 'empty history', trades: [] },
      { name: 'mixed: one receipt-backed, one bare', trades: [sample({ sourceTxHash: SOL_TX, sourceReceipt: receipt() }), sample({ symbol: 'QA2' })], over: { stats_provenance: 'HISTORICAL_VERIFIED' } },
      { name: 'fake hash "not-a-tx"', trades: [sample({ sourceTxHash: 'not-a-tx' })] },
      { name: 'fake hash "FAKE_TX_123"', trades: [sample({ sourceTxHash: 'FAKE_TX_123' })] },
      { name: 'plausible hash, no receipt', trades: [sample({ sourceTxHash: SOL_TX })] },
      { name: 'receipt of another wallet', trades: [sample({ sourceTxHash: SOL_TX, sourceReceipt: receipt({ wallet: OTHER_WALLET }) })], over: { stats_provenance: 'HISTORICAL_VERIFIED' } },
      { name: 'incomplete cost data', trades: [sample({ sourceTxHash: SOL_TX, sourceFeeUsd: -3, sourceReceipt: receipt() })], over: { stats_provenance: 'HISTORICAL_VERIFIED' } },
      { name: 'receipts present but wallet stats unverified', trades: [sample({ sourceTxHash: SOL_TX, sourceReceipt: receipt() })], over: { stats_provenance: 'USER_CUSTOM_UNVERIFIED' } },
    ];

    for (const c of cases) {
      const sim = simulateWalletCopyBacktest(traderRow(c.trades, c.over ?? {}), OPTS);

      expect(sim.isHistoricalPerformance, c.name).toBe(false);
      expect(sim.status, c.name).not.toBe('OK_VERIFIED');
      expect(sim.dataProvenance, c.name).not.toBe('HISTORICAL_VERIFIED');
      // The exact self-contradiction QA recorded: historical=true next to walletStatsVerifiable=false.
      expect(sim.isHistoricalPerformance && !sim.walletStatsVerifiable, c.name).toBe(false);
      expect(sim.verification?.receiptRequired, c.name).toBe(true);
      expect(sim.verification?.policyVersion, c.name).toBe(TX_EVIDENCE_POLICY_VERSION);
      expect(sim.simulatorVersion).toBe(COPY_BACKTEST_SIMULATOR_VERSION);
      expect(sim.verifiedTradeCount + sim.unverifiedTradeCount, c.name).toBe(c.trades.length);
      for (const s of sim.samples) {
        expect(typeof s.verificationCode, c.name).toBe('string');
        expect(Array.isArray(s.verificationCodes), c.name).toBe(true);
        // A verified sample can only exist where a receipt-backed document was supplied.
        if (s.verified) expect(s.verificationCode, c.name).toBe('VERIFIED');
      }
    }
  });

  it('a fully receipt-backed wallet with verified stats is the ONLY OK_VERIFIED path', () => {
    const trades = [
      sample({ sourceTxHash: SOL_TX, sourceWallet: WALLET, sourceFeeUsd: 0.25, sourceReceipt: receipt() }),
      sample({
        symbol: 'QA2',
        // QA-008 root C: was a 42-char/31-byte address-shaped string; now a real 64-byte signature.
        sourceTxHash: SOL_TX_2,
        sourceWallet: WALLET,
        sourceFeeUsd: 0.3,
        sourceReceipt: receipt({ blockRef: 268435999, timestamp: '2026-11-17T00:00:00Z' }),
      }),
    ];
    const sim = simulateWalletCopyBacktest(
      traderRow(trades, { stats_provenance: 'HISTORICAL_VERIFIED', verified_tx_count: 2 }),
      OPTS
    );
    expect(sim.status).toBe('OK_VERIFIED');
    expect(sim.historySource).toBe('ONCHAIN_VERIFIED');
    expect(sim.dataProvenance).toBe('HISTORICAL_VERIFIED');
    expect(sim.isHistoricalPerformance).toBe(true);
    expect(sim.walletStatsVerifiable).toBe(true);
    expect(sim.verifiedTradeCount).toBe(2);
    expect(sim.unverifiedTradeCount).toBe(0);
    expect(sim.samples.every((s) => s.verified && s.verificationCode === 'VERIFIED')).toBe(true);
    expect(sim.verification?.codes).toMatchObject({ VERIFIED: 2 });
    expect(sim.verification?.reasonFa).toBeNull();
  });

  it('a curated seed cannot launder itself into "verified" by stamping HISTORICAL_VERIFIED', () => {
    // `5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1` is the shipped "Solana Alpha Whale #1" seed
    // QA saw wearing the green «واقعی» badge with roi_30d 214.4 / win 74.2 / PnL 184200.
    const seedWallet = '5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1';
    expect(isCuratedSmartSeedWallet(seedWallet)).toBe(true);
    // QA-009 MIGRATION: this used to assert `true` for `seedWallet.toUpperCase()`. That assertion
    // PINNED THE DEFECT: a Solana address is base58 and case-SENSITIVE, so its uppercase spelling is a
    // different string decoding to different bytes (here it is not even valid base58). Treating it as
    // the same wallet is the same root cause as QA009-D, in the seed-labelling path.
    expect(isCuratedSmartSeedWallet(seedWallet.toUpperCase())).toBe(false);
    // EVM hex is the ONE family where case carries no identity, so the same seed written lowercase or
    // uppercase must still be recognised — the positive control against "reject everything".
    const evmSeed = '0x71C7656EC7ab88b098defB751B7401B5f6d8976F';
    expect(isCuratedSmartSeedWallet(evmSeed)).toBe(true);
    expect(isCuratedSmartSeedWallet(evmSeed.toLowerCase())).toBe(true);
    expect(isCuratedSmartSeedWallet(evmSeed.toUpperCase())).toBe(true);
    expect(isCuratedSmartSeedWallet(WALLET)).toBe(false);

    const enriched = enrichSmartTraderRow(
      traderRow([sample({ sourceTxHash: SOL_TX, sourceReceipt: receipt({ wallet: seedWallet }) })], {
        wallet_address: seedWallet,
        stats_provenance: 'HISTORICAL_VERIFIED',
        roi_30d_pct: 214.4,
        win_rate: 74.2,
        realized_pnl_usd: 184200,
      })
    );
    expect(enriched.isDemoSeed).toBe(true);
    expect(enriched.statsProvenance).toBe('DEMO_SEED');
    expect(enriched.statsVerifiable).toBe(false);

    const sim = simulateWalletCopyBacktest(
      traderRow([sample({ sourceTxHash: SOL_TX, sourceReceipt: receipt({ wallet: seedWallet }) })], {
        wallet_address: seedWallet,
        stats_provenance: 'HISTORICAL_VERIFIED',
      }),
      OPTS
    );
    expect(sim.walletStatsProvenance).toBe('DEMO_SEED');
    expect(sim.walletStatsVerifiable).toBe(false);
    expect(sim.isHistoricalPerformance).toBe(false);
    expect(sim.status).not.toBe('OK_VERIFIED');
    expect(sim.warnings.join(' ')).toContain('DEMO_SEED');
  });

  it('an unearned HISTORICAL_VERIFIED stamp on a normal wallet is downgraded, not echoed', () => {
    const enriched = enrichSmartTraderRow(
      traderRow([sample({ sourceTxHash: 'not-a-tx' })], { stats_provenance: 'HISTORICAL_VERIFIED' })
    );
    expect(enriched.statsProvenance).toBe('ONCHAIN_UNVERIFIED');
    expect(enriched.statsVerifiable).toBe(false);
    expect(enriched.verified_tx_count).toBe(0);
  });

  it('verified_tx_count counts receipt-backed samples only, and statsVerifiable needs all of them', () => {
    const mixed = enrichSmartTraderRow(
      traderRow(
        [
          sample({ sourceTxHash: SOL_TX, sourceReceipt: receipt() }),
          sample({ symbol: 'QA2', sourceTxHash: 'not-a-tx' }),
          sample({ symbol: 'QA3' }),
        ],
        { stats_provenance: 'HISTORICAL_VERIFIED' }
      )
    );
    expect(mixed.verified_tx_count).toBe(1);
    expect(mixed.statsVerifiable).toBe(false);
    expect(mixed.hasSyntheticSamples).toBe(true);

    const allVerified = enrichSmartTraderRow(
      traderRow([sample({ sourceTxHash: SOL_TX, sourceReceipt: receipt() })], {
        stats_provenance: 'HISTORICAL_VERIFIED',
      })
    );
    expect(allVerified.verified_tx_count).toBe(1);
    expect(allVerified.statsVerifiable).toBe(true);
    expect(allVerified.hasSyntheticSamples).toBe(false);
  });

  it('the curated-seed discovery shape (no hashes at all) stays unverified end to end', () => {
    const discoveryShaped = traderRow(
      [sample({}), sample({ symbol: 'QA2' }), sample({ symbol: 'QA3' })],
      { source_type: 'AUTO_TOP10', stats_provenance: 'SYNTHETIC_DEMO', is_bot_filtered: 1 }
    );
    const enriched = enrichSmartTraderRow(discoveryShaped);
    expect(enriched.statsVerifiable).toBe(false);
    expect(enriched.verified_tx_count).toBe(0);
    // `is_bot_filtered === 1` is what used to produce the green «واقعی» badge — it proves nothing.
    expect(enriched.is_bot_filtered).toBe(1);

    const sim = simulateWalletCopyBacktest(discoveryShaped, OPTS);
    expect(sim.isHistoricalPerformance).toBe(false);
    expect(sim.status).toBe('OK_UNVERIFIED');
    expect(sim.warnings.join(' ')).toContain('UNVERIFIED_HISTORY');
  });

  it('reports the precise reason when receipts exist but wallet stats do not', () => {
    const sim = simulateWalletCopyBacktest(
      traderRow([sample({ sourceTxHash: SOL_TX, sourceReceipt: receipt() })], {
        stats_provenance: 'USER_CUSTOM_UNVERIFIED',
      }),
      OPTS
    );
    expect(sim.historySource).toBe('ONCHAIN_VERIFIED');
    expect(sim.walletStatsVerifiable).toBe(false);
    expect(sim.isHistoricalPerformance).toBe(false);
    expect(sim.warnings.join(' ')).toContain('WALLET_STATS_UNVERIFIED');
  });

  it('names the evidence failure when only some samples carry a hash but no receipt', () => {
    const sim = simulateWalletCopyBacktest(
      traderRow([sample({ sourceTxHash: SOL_TX }), sample({ symbol: 'QA2' })]),
      OPTS
    );
    expect(sim.warnings.join(' ')).toContain('NO_RECEIPT');
    expect(sim.verification?.codes).toMatchObject({ NO_RECEIPT: 1, NO_SOURCE_TX: 1 });
    // The first failing sample decides the headline reason: a hash without a document.
    expect(sim.verification?.reasonFa).toBe(TX_VERIFICATION_REASON_FA.NO_RECEIPT);
  });
});
