/**
 * QA-009 / QA009-D — acceptance suite for CHAIN-AWARE WALLET IDENTITY.
 *
 * WHAT QA PROVED (v1.10 handoff §2, PT-08, P1)
 * --------------------------------------------
 * `sameWallet()` in `tx-evidence.ts` lowercased both sides before comparing, and all three ownership
 * checks called it without a chain. Two DISTINCT valid Solana base58 addresses that differ only in
 * letter case therefore collapsed into one identity, so a receipt belonging to the second address was
 * accepted as belonging to the first — `VERIFIED` in the verifier, `OK_VERIFIED` +
 * `HISTORICAL_VERIFIED` + `ONCHAIN_VERIFIED` in the report and `statsVerifiable: true` with
 * `verified_tx_count: 1` in the list. QA reproduced that with controlled fixtures against the real
 * functions and two real downstream surfaces.
 *
 * WHAT THIS SUITE ACCEPTS
 * -----------------------
 * (a) QA's exact address pair — both valid, both 32 bytes, differing in ONE letter's case — is now
 *     REJECTED as WALLET_MISMATCH on all three surfaces, while the same-address control still passes.
 * (b) Two legitimate EVM case variants of ONE identity are NOT rejected, and the case/prefix/format
 *     matrix for every supported chain family is asserted from the recorded rules table, not prose.
 * (c) The QA-008 root A/B/C behaviour is still intact alongside the new identity rules.
 * Plus the same defect class in the seed-labelling path, and the two invalid curated demo seeds that
 * an audit of the shipped data found (one failed EIP-55, one was not a TON address at all).
 *
 * WHAT THIS DOES NOT CLAIM — read before quoting any result from here
 * ------------------------------------------------------------------
 * No public HTTP injection was demonstrated, no asset changed, no wallet was accessed, and there is no
 * public exploit: the real fetch -> normalize -> verify receipt pipeline DOES NOT EXIST YET, so no
 * receipt can arrive from a chain in this build. QA009-D is an INTERNAL trust boundary and a
 * precondition for that future pipeline. This suite proves the boundary now holds; it does not prove
 * anyone could have crossed it in production. Local/PAPER fixtures only — no network, no RPC, no DB.
 */
import { describe, expect, it } from 'vitest';
import {
  SOLANA_ADDRESS_BYTE_LENGTH,
  TX_EVIDENCE_POLICY_VERSION,
  TX_VERIFICATION_REASON_FA,
  base58Decode,
  canonicalChainId,
  chainFamilyOf,
  verificationCodeReasonsFa,
  verifySourceTradeEvidence,
  type SourceTradeReceipt,
} from '../dex/tx-evidence.js';
import {
  WALLET_IDENTITY_RULES,
  canonicalWalletIdentity,
  compareWalletIdentity,
  sameWalletOnChain,
} from '../dex/chain-address-identity.js';
import {
  enrichSmartTraderRow,
  findCuratedSmartSeed,
  isCuratedSmartSeedWallet,
  simulateWalletCopyBacktest,
  type SmartWalletTraderRow,
} from '../dex/smart-copy.js';

/* ---------------------------------------------------------------- fixtures: every wallet below is a
 * REAL address that satisfies its own chain's format and checksum rules. Nothing invented. */

/** QA's trader/sample wallet. 44 base58 chars -> 32 bytes. */
const QA_WALLET = '9CRPcFFuj8L8GqE796TE7vE8685Th8q2Rxf8dCXtDPV2';
/**
 * QA's receipt wallet: the SAME 44 characters with the second letter lowercased. Still valid base58,
 * still exactly 32 bytes — and a DIFFERENT account, because base58 digits are positional.
 */
const QA_RECEIPT_WALLET = '9cRPcFFuj8L8GqE796TE7vE8685Th8q2Rxf8dCXtDPV2';
/** A valid EIP-55 EVM address that is NOT one of the shipped curated demo seeds. */
const EVM_WALLET = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045';
/** A genuinely different Solana account, used for the "wrong owner" case that is NOT a case flip. */
const OTHER_SOL_WALLET = 'So11111111111111111111111111111111111111112';
/** A second, EIP-55-valid EVM account — used wherever "a different wallet" is needed on an EVM chain. */
const OTHER_EVM_WALLET = '0x71C7656EC7ab88b098defB751B7401B5f6d8976F';
const TRON_WALLET = 'T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb';
const TON_FRIENDLY = 'EQAj/DS48LnBwrej+dHmpMiy1efxo8a50uT3ocO12OL0prpL';
const TON_RAW = '0:23fc34b8f0b9c1c2b7a3f9d1e6a4c8b2d5e7f1a3c6b9d2e4f7a1c3b5d8e2f4a6';
const COSMOS_WALLET = 'cosmos1qv9pzxqlyckngw6zf9g9whn9d3eh4qvg3he2nj';
const OSMOSIS_WALLET = 'osmo1q5gpkf3383r4yhtgwdlgn9yl426upj7kwrwjgt';

/** sha512 of a fixed string — exactly 64 bytes, 88 base58 chars, i.e. a Solana-shaped tx signature. */
const SOL_SIG = '2GUwupKVab3jcuEso9JdQd9TgKCGzKABi4ZDgPBEjHF85BQM5hd9qFtj5v9xAet5T9csuJycQom7Gc5kdBDuPKzw';
const EVM_TX = `0x${'cd'.repeat(32)}`;
const PAST = '2026-11-18T00:00:00Z';
const NOW = Date.parse('2026-11-29T00:00:00Z');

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

function receipt(over: Partial<SourceTradeReceipt> = {}): SourceTradeReceipt {
  return {
    chainId: 'solana',
    wallet: QA_WALLET,
    blockRef: 123,
    status: 'CONFIRMED',
    timestamp: PAST,
    feeUsd: 0.25,
    fills: [
      { side: 'BUY', priceUsd: 1, amountUsd: 100 },
      { side: 'SELL', priceUsd: 1.08, amountUsd: 108 },
    ],
    verifier: 'qa009-fixture',
    verifiedAt: '2026-11-18T00:05:00Z',
    ...over,
  };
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
    sourceTxHash: SOL_SIG,
    sourceWallet: QA_WALLET,
    sourceFeeUsd: 0.25,
    sourceReceipt: receipt(),
    ...over,
  };
}

function traderRow(recentTrades: unknown[], over: Partial<SmartWalletTraderRow> = {}): SmartWalletTraderRow {
  return {
    id: 'swt_qa009',
    source_type: 'USER_CUSTOM',
    added_by_user_id: 'usr_qa009',
    wallet_address: QA_WALLET,
    chain_id: 'solana',
    display_name: 'QA-009 fixture wallet',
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
    verified_tx_count: 1,
    ...over,
  };
}

/** `WalletIdentityResult` is a discriminated union; read the rejection reason without narrowing games. */
function reasonOf(r: ReturnType<typeof canonicalWalletIdentity>): string | null {
  return r.ok ? null : r.reason;
}

/**
 * Runs ONE trade through all three surfaces QA measured, so no surface can disagree with another.
 * Returns the exact fields QA quoted in its report.
 */
function threeSurfaces(trade: unknown, row: SmartWalletTraderRow) {
  const verifier = verifySourceTradeEvidence(trade as never, {
    walletAddress: row.wallet_address,
    chainId: row.chain_id,
    now: NOW,
  });
  const list = enrichSmartTraderRow(row);
  const report = simulateWalletCopyBacktest(row, OPTS);
  return { verifier, list, report };
}

describe('QA009-D identity primitives — the two addresses are both valid and are NOT the same wallet', () => {
  it('QA fixture WALLET-CASE-CONTROL: both decode to 32 base58 bytes and the bytes differ', () => {
    const a = base58Decode(QA_WALLET);
    const b = base58Decode(QA_RECEIPT_WALLET);
    expect(a).not.toBeNull();
    expect(b).not.toBeNull();
    // QA's own control fields.
    expect([a?.length ?? -1, b?.length ?? -1]).toEqual([SOLANA_ADDRESS_BYTE_LENGTH, SOLANA_ADDRESS_BYTE_LENGTH]);
    expect(Buffer.from(a as Uint8Array).equals(Buffer.from(b as Uint8Array))).toBe(false);
    // ...and the strings differ ONLY in case, which is exactly why case-folding destroyed the identity.
    expect(QA_WALLET.toLowerCase()).toBe(QA_RECEIPT_WALLET.toLowerCase());
    expect(QA_WALLET).not.toBe(QA_RECEIPT_WALLET);
  });

  it('both are ACCEPTED as well-formed Solana addresses, and they canonicalise differently', () => {
    const a = canonicalWalletIdentity('solana', QA_WALLET);
    const b = canonicalWalletIdentity('solana', QA_RECEIPT_WALLET);
    expect(a.ok).toBe(true);
    expect(b.ok).toBe(true);
    expect(a.canonical).not.toBe(b.canonical);
    expect(compareWalletIdentity('solana', QA_WALLET, QA_RECEIPT_WALLET).status).toBe('DIFFERENT');
    expect(sameWalletOnChain('solana', QA_WALLET, QA_RECEIPT_WALLET)).toBe(false);
  });

  it('the control: the SAME address in the SAME spelling is still the same wallet', () => {
    expect(compareWalletIdentity('solana', QA_WALLET, QA_WALLET).status).toBe('SAME');
    expect(sameWalletOnChain('solana', QA_WALLET, QA_WALLET)).toBe(true);
  });
});

describe('QA009-D acceptance (a) — the case-flipped receipt is rejected on all three surfaces', () => {
  const trade = sample({ sourceReceipt: receipt({ wallet: QA_RECEIPT_WALLET }) });
  const row = traderRow([trade]);
  const { verifier, list, report } = threeSurfaces(trade, row);

  it('verifier: not verified, WALLET_MISMATCH, and nothing else is wrong with the fixture', () => {
    expect(verifier.verified).toBe(false);
    expect(verifier.code).toBe('WALLET_MISMATCH');
    expect(verifier.codes).toContain('WALLET_MISMATCH');
    // The fixture is otherwise perfect, so the ONLY reason must be ownership. If any of these fired,
    // the test would be passing for the wrong reason.
    expect(verifier.codes).not.toContain('CHAIN_MISMATCH');
    expect(verifier.codes).not.toContain('CHAIN_UNRESOLVED');
    expect(verifier.codes).not.toContain('WALLET_MALFORMED');
    expect(verifier.codes).not.toContain('NO_RECEIPT');
    expect(verifier.codes).not.toContain('RECEIPT_INCOMPLETE');
    expect(verifier.codes).not.toContain('TX_HASH_FORMAT_INVALID');
    expect(verifier.codes).not.toContain('COST_DATA_INCOMPLETE');
    expect(verifier.codes).not.toContain('VERIFIED');
    expect(verifier.reasonFa).toBeTruthy();
  });

  it('report: the three QA-quoted claims are gone (OK_VERIFIED / HISTORICAL_VERIFIED / ONCHAIN_VERIFIED)', () => {
    expect(report.status).toBe('OK_UNVERIFIED');
    expect(report.status).not.toBe('OK_VERIFIED');
    expect(report.isHistoricalPerformance).toBe(false);
    expect(report.dataProvenance).toBe('DEMO_SYNTHETIC');
    expect(report.dataProvenance).not.toBe('HISTORICAL_VERIFIED');
    expect(report.historySource).toBe('UNVERIFIED_MODEL');
    expect(report.historySource).not.toBe('ONCHAIN_VERIFIED');
    expect(report.verifiedTradeCount).toBe(0);
    expect(report.unverifiedTradeCount).toBe(1);
    expect(report.walletStatsVerifiable).toBe(false);
    expect(report.samples[0]?.verified).toBe(false);
    expect(report.samples[0]?.verificationCode).toBe('WALLET_MISMATCH');
  });

  it('list: statsVerifiable is false and the verified counter is not incremented', () => {
    expect(list.statsVerifiable).toBe(false);
    expect(list.verified_tx_count).toBe(0);
    expect(list.stats_provenance).not.toBe('HISTORICAL_VERIFIED');
    expect(list.hasSyntheticSamples).toBe(true);
  });

  it('a user-visible Persian reason exists for the rejection (never a bare enum)', () => {
    expect(TX_VERIFICATION_REASON_FA.WALLET_MISMATCH).toBeTruthy();
    const counts = Object.fromEntries(verifier.codes.map((c) => [c, 1])) as Record<string, number>;
    const reasons = verificationCodeReasonsFa(counts);
    expect(Object.keys(reasons)).toEqual(Object.keys(counts));
    expect(reasons.WALLET_MISMATCH).toBe(TX_VERIFICATION_REASON_FA.WALLET_MISMATCH);
    // Unknown codes fall back to the code itself rather than disappearing.
    expect(verificationCodeReasonsFa({ SOMETHING_NEW: 1 })).toEqual({ SOMETHING_NEW: 'SOMETHING_NEW' });
  });

  it('same fixture, correct owner: VERIFIED end to end — the fix is not "reject everything"', () => {
    const okTrade = sample();
    const okRow = traderRow([okTrade]);
    const ok = threeSurfaces(okTrade, okRow);
    expect(ok.verifier.verified).toBe(true);
    expect(ok.verifier.code).toBe('VERIFIED');
    expect(ok.verifier.codes).toEqual([]);
    expect(ok.list.statsVerifiable).toBe(true);
    expect(ok.list.verified_tx_count).toBe(1);
    expect(ok.report.status).toBe('OK_VERIFIED');
    expect(ok.report.isHistoricalPerformance).toBe(true);
    expect(ok.report.dataProvenance).toBe('HISTORICAL_VERIFIED');
    expect(ok.report.historySource).toBe('ONCHAIN_VERIFIED');
    expect(ok.report.verifiedTradeCount).toBe(1);
  });

  it('a plain different-owner receipt (no case trick) is still WALLET_MISMATCH too', () => {
    const res = verifySourceTradeEvidence(
      sample({ sourceReceipt: receipt({ wallet: OTHER_SOL_WALLET }) }) as never,
      { walletAddress: QA_WALLET, chainId: 'solana', now: NOW }
    );
    expect(res.verified).toBe(false);
    expect(res.codes).toContain('WALLET_MISMATCH');
  });

  it('an address that is not even well-formed reports WALLET_MALFORMED, a DIFFERENT failure', () => {
    // Not base58 (`l` is not in the alphabet) — so this is malformed, not merely somebody else's key.
    const res = verifySourceTradeEvidence(
      sample({ sourceReceipt: receipt({ wallet: 'AnotherWallet1111111111111111111111111' }) }) as never,
      { walletAddress: QA_WALLET, chainId: 'solana', now: NOW }
    );
    expect(res.verified).toBe(false);
    expect(res.codes).toContain('WALLET_MALFORMED');
    expect(res.codes).not.toContain('WALLET_MISMATCH');
    expect(TX_VERIFICATION_REASON_FA.WALLET_MALFORMED).toBeTruthy();
  });

  it('the wallet slots are compared pairwise: sample-vs-receipt and options-vs-receipt both fire', () => {
    // The receipt is right, the SAMPLE claims a different wallet.
    const a = verifySourceTradeEvidence(sample({ sourceWallet: QA_RECEIPT_WALLET }) as never, {
      walletAddress: QA_WALLET, chainId: 'solana', now: NOW,
    });
    expect(a.codes).toContain('WALLET_MISMATCH');
    // Sample and receipt agree with each other but not with the trader row / caller wallet.
    const b = verifySourceTradeEvidence(
      sample({ sourceWallet: QA_RECEIPT_WALLET, sourceReceipt: receipt({ wallet: QA_RECEIPT_WALLET }) }) as never,
      { walletAddress: QA_WALLET, chainId: 'solana', now: NOW }
    );
    expect(b.codes).toContain('WALLET_MISMATCH');
    expect(b.verified).toBe(false);
  });
});

describe('QA009-D acceptance (b) — legitimate case variants of ONE identity are not rejected', () => {
  it('EVM: 0x / 0X / all-lower / all-upper / correct EIP-55 are ONE identity', () => {
    const variants = [
      EVM_WALLET,
      EVM_WALLET.toLowerCase(),
      EVM_WALLET.toUpperCase(),
      EVM_WALLET.replace(/^0x/, '0X'),
    ];
    const canonicals = variants.map((v) => canonicalWalletIdentity('ethereum', v));
    for (const [i, c] of canonicals.entries()) {
      expect(c.ok, variants[i]).toBe(true);
      expect(c.canonical, variants[i]).toBe(`evm:0x${EVM_WALLET.slice(2).toLowerCase()}`);
    }
    for (const v of variants) {
      expect(sameWalletOnChain('ethereum', EVM_WALLET, v), v).toBe(true);
    }
    // ...and the same tolerance holds on every other EVM network, and end to end through the verifier.
    expect(sameWalletOnChain('base', EVM_WALLET, EVM_WALLET.toUpperCase())).toBe(true);
    const res = verifySourceTradeEvidence(
      sample({
        chainId: 'ethereum', sourceTxHash: EVM_TX, sourceWallet: EVM_WALLET.toUpperCase(),
        sourceReceipt: receipt({ chainId: 'ethereum', wallet: EVM_WALLET.toLowerCase(), blockRef: 21_000_000 }),
      }) as never,
      { walletAddress: EVM_WALLET, chainId: 'ethereum', now: NOW }
    );
    expect(res.verified).toBe(true);
    expect(res.code).toBe('VERIFIED');
  });

  it('EVM: mixed case that breaks EIP-55 is REJECTED with a reason (case is not free-for-all)', () => {
    const r = canonicalWalletIdentity('ethereum', EVM_WALLET.slice(0, 5) + 'b' + EVM_WALLET.slice(6));
    expect(r.ok).toBe(false);
    expect(reasonOf(r)).toBe('CHECKSUM_INVALID');
    // A genuinely different EVM account is not rescued by case-folding either.
    expect(sameWalletOnChain('ethereum', EVM_WALLET, OTHER_EVM_WALLET)).toBe(false);
    expect(canonicalWalletIdentity('ethereum', OTHER_EVM_WALLET).ok).toBe(true);
  });

  it('TON: the user-friendly and the raw spelling of ONE account are the same identity', () => {
    const friendly = canonicalWalletIdentity('ton', TON_FRIENDLY);
    const raw = canonicalWalletIdentity('ton', TON_RAW);
    expect(friendly.ok).toBe(true);
    expect(raw.ok).toBe(true);
    expect(friendly.canonical).toBe(raw.canonical);
    expect(sameWalletOnChain('ton', TON_FRIENDLY, TON_RAW)).toBe(true);
    // A flipped letter inside the base64 body breaks the CRC16 trailer.
    const flipped = 'EQAj/dS48LnBwrej+dHmpMiy1efxo8a50uT3ocO12OL0prpL';
    const bad = canonicalWalletIdentity('ton', flipped);
    expect(bad.ok).toBe(false);
    expect(reasonOf(bad)).toBe('CHECKSUM_INVALID');
    expect(sameWalletOnChain('ton', TON_FRIENDLY, flipped)).toBe(false);
  });

  it('Cosmos: BIP-173 allows the all-uppercase spelling of the SAME address; mixed case is invalid', () => {
    const lower = canonicalWalletIdentity('cosmos', COSMOS_WALLET);
    const upper = canonicalWalletIdentity('cosmos', COSMOS_WALLET.toUpperCase());
    expect(lower.ok).toBe(true);
    expect(upper.ok).toBe(true);
    expect(lower.canonical).toBe(upper.canonical);
    expect(sameWalletOnChain('cosmos', COSMOS_WALLET, COSMOS_WALLET.toUpperCase())).toBe(true);
    const mixed = 'COSMOS1qv9pzxqlyckngw6zf9g9whn9d3eh4qvg3he2nj';
    expect(reasonOf(canonicalWalletIdentity('cosmos', mixed))).toBe('MIXED_CASE_INVALID');
    // Same case class, one letter changed -> the bech32 polymod fails.
    const tampered = 'cosmos1qv9pzxqlyckngw6zfqg9whn9d3eh4qvg3he2nj';
    expect(reasonOf(canonicalWalletIdentity('cosmos', tampered))).toBe('CHECKSUM_INVALID');
  });

  it('Cosmos: the human-readable part is network-specific, so an osmo address is not a cosmos-hub one', () => {
    expect(canonicalWalletIdentity('osmosis', OSMOSIS_WALLET).ok).toBe(true);
    const wrongNetwork = canonicalWalletIdentity('cosmos', OSMOSIS_WALLET);
    expect(wrongNetwork.ok).toBe(false);
    expect(reasonOf(wrongNetwork)).toBe('PREFIX_MISMATCH');
    expect(sameWalletOnChain('cosmos', COSMOS_WALLET, OSMOSIS_WALLET)).toBe(false);
  });

  it('Solana / Tron: a case flip NEVER yields the same identity', () => {
    // Solana has no address checksum, so the flipped spelling is valid but is a different account —
    // the QA009-D case. Tron is base58check, so the flip fails the checksum outright.
    expect(sameWalletOnChain('solana', QA_WALLET, QA_RECEIPT_WALLET)).toBe(false);
    expect(canonicalWalletIdentity('solana', QA_RECEIPT_WALLET).ok).toBe(true);
    expect(canonicalWalletIdentity('tron', TRON_WALLET).ok).toBe(true);
    const flippedTron = TRON_WALLET.slice(0, -1) + TRON_WALLET.slice(-1).toUpperCase();
    const bad = canonicalWalletIdentity('tron', flippedTron);
    expect(bad.ok).toBe(false);
    expect(reasonOf(bad)).toBe('CHECKSUM_INVALID');
  });

  it('cross-family: an address is never accepted on a chain whose alphabet it cannot belong to', () => {
    expect(canonicalWalletIdentity('solana', EVM_WALLET).ok).toBe(false);
    expect(canonicalWalletIdentity('ethereum', QA_WALLET).ok).toBe(false);
    expect(canonicalWalletIdentity('tron', COSMOS_WALLET).ok).toBe(false);
    expect(canonicalWalletIdentity('ton', TRON_WALLET).ok).toBe(false);
    // Canonical forms are family-prefixed, so a collision across families is structurally impossible.
    const forms = new Set([
      canonicalWalletIdentity('solana', QA_WALLET).canonical,
      canonicalWalletIdentity('tron', TRON_WALLET).canonical,
      canonicalWalletIdentity('ton', TON_FRIENDLY).canonical,
      canonicalWalletIdentity('cosmos', COSMOS_WALLET).canonical,
      canonicalWalletIdentity('ethereum', EVM_WALLET).canonical,
    ]);
    expect(forms.size).toBe(5);
  });
});

describe('QA009-D acceptance (b) — the recorded case/prefix/format matrix drives the behaviour', () => {
  const CASE_FLIP_EFFECTS = ['DIFFERENT identity', 'CHECKSUM_INVALID', 'MIXED_CASE_INVALID'];
  const EXAMPLES: Record<string, { chain: string; address: string; flipped: string }> = {
    solana: { chain: 'solana', address: QA_WALLET, flipped: QA_RECEIPT_WALLET },
    evm: { chain: 'ethereum', address: EVM_WALLET, flipped: `${EVM_WALLET.slice(0, 5)}b${EVM_WALLET.slice(6)}` },
    tron: { chain: 'tron', address: TRON_WALLET, flipped: `${TRON_WALLET.slice(0, -1)}${TRON_WALLET.slice(-1).toUpperCase()}` },
    ton: { chain: 'ton', address: TON_FRIENDLY, flipped: 'EQAj/dS48LnBwrej+dHmpMiy1efxo8a50uT3ocO12OL0prpL' },
    cosmos: { chain: 'cosmos', address: COSMOS_WALLET, flipped: 'COSMOS1qv9pzxqlyckngw6zf9g9whn9d3eh4qvg3he2nj' },
  };

  it('every supported family has exactly one recorded rule, fully specified', () => {
    expect(WALLET_IDENTITY_RULES.length).toBe(5);
    expect(new Set(WALLET_IDENTITY_RULES.map((r) => r.family))).toEqual(
      new Set(['solana', 'evm', 'tron', 'ton', 'cosmos'])
    );
    for (const rule of WALLET_IDENTITY_RULES) {
      expect(CASE_FLIP_EFFECTS, rule.family).toContain(rule.caseFlipEffect);
      expect(typeof rule.alphabet.length).toBe('number');
      expect(rule.byteLengths.length).toBeGreaterThan(0);
      expect(rule.prefix.length).toBeGreaterThanOrEqual(0);
      expect(rule.checksum.length).toBeGreaterThan(0);
      expect(rule.canonicalForm.startsWith(`${rule.family}:`), rule.family).toBe(true);
      // The recorded sensitivity must agree with the code, not just with the docstring.
      expect(typeof rule.caseSensitive).toBe('boolean');
      expect(rule.canonicalNetworks.length).toBeGreaterThan(0);
      for (const network of rule.canonicalNetworks) {
        expect(chainFamilyOf(network), `${rule.family}/${network}`).toBe(rule.family);
      }
    }
  });

  it('each rule predicts what its own family does to a case flip', () => {
    for (const rule of WALLET_IDENTITY_RULES) {
      const example = EXAMPLES[rule.family];
      // Every recorded family must have a fixture here, or the matrix test would silently skip it.
      if (!example) throw new Error(`no case-flip fixture recorded for family ${rule.family}`);
      const base = canonicalWalletIdentity(example.chain, example.address);
      expect(base.ok, rule.family).toBe(true);
      const flip = canonicalWalletIdentity(example.chain, example.flipped);
      if (rule.caseFlipEffect === 'DIFFERENT identity') {
        // Case-sensitive alphabet with no address checksum: still valid, but a different wallet.
        expect(flip.ok, rule.family).toBe(true);
        expect(flip.canonical, rule.family).not.toBe(base.canonical);
        expect(rule.caseSensitive, rule.family).toBe(true);
      } else {
        // Every other family catches the flip with its own integrity rule.
        expect(flip.ok, rule.family).toBe(false);
        expect(reasonOf(flip), rule.family).toBe(rule.caseFlipEffect);
      }
      expect(sameWalletOnChain(example.chain, example.address, example.flipped), rule.family).toBe(false);
    }
  });

  it('all-lower and all-upper spellings are treated as "no checksum supplied" ONLY where case is not identity', () => {
    for (const rule of WALLET_IDENTITY_RULES) {
      const example = EXAMPLES[rule.family];
      if (!example) throw new Error(`no case-flip fixture recorded for family ${rule.family}`);
      const singleCase = [example.address.toLowerCase(), example.address.toUpperCase()];
      for (const spelling of singleCase) {
        const r = canonicalWalletIdentity(example.chain, spelling);
        if (rule.family === 'evm' || rule.family === 'cosmos') {
          // Case is not identity here, so the same account must still resolve to ONE canonical form.
          expect(r.ok, `${rule.family}/${spelling}`).toBe(true);
          expect(r.canonical, `${rule.family}/${spelling}`).toBe(
            canonicalWalletIdentity(example.chain, example.address).canonical
          );
        } else {
          // Case IS identity here: an all-lower/all-upper spelling must never be "corrected" into the
          // original account. Either it is a different valid identity or it fails its own checksum.
          expect(sameWalletOnChain(example.chain, example.address, spelling), `${rule.family}/${spelling}`).toBe(false);
        }
      }
    }
  });

  it('the policy version moved with the contract, and every code has a Persian reason', () => {
    expect(TX_EVIDENCE_POLICY_VERSION).toBe('1.2.0-qa009-d');
    expect(TX_EVIDENCE_POLICY_VERSION).not.toBe('1.1.0-qa008-pt08');
    const reasons = Object.keys(TX_VERIFICATION_REASON_FA).sort();
    expect(reasons).toContain('WALLET_MALFORMED');
    // One new code was added by QA009-D (WALLET_MALFORMED). The unresolvable-network case deliberately
    // reuses CHAIN_UNRESOLVED rather than adding a second code for the same root cause.
    expect(reasons.length).toBe(14);
    for (const fa of Object.values(TX_VERIFICATION_REASON_FA)) {
      expect(fa.length).toBeGreaterThan(8);
      // Persian prose only — no CJK glyphs anywhere in a user-facing string.
      expect(fa).not.toMatch(/[\u3000-\u9fff\uf900-\ufaff]/);
    }
  });
});

describe('QA009-D acceptance (c) — root A/B/C did not regress next to the new identity rules', () => {
  it('root A: a receipt from another network is still CHAIN_MISMATCH, even with a valid wallet', () => {
    const res = verifySourceTradeEvidence(
      sample({
        chainId: 'ethereum', sourceTxHash: EVM_TX, sourceWallet: EVM_WALLET,
        sourceReceipt: receipt({ chainId: 'base', wallet: EVM_WALLET, blockRef: 21_000_000 }),
      }) as never,
      { walletAddress: EVM_WALLET, chainId: 'ethereum', now: NOW }
    );
    expect(res.codes).toContain('CHAIN_MISMATCH');
    expect(canonicalChainId('ethereum')).not.toBe(canonicalChainId('base'));
  });

  it('root A: an unresolvable network fails closed on both the chain and the wallet check', () => {
    const res = verifySourceTradeEvidence(
      sample({ sourceReceipt: receipt({ chainId: 'not-a-real-chain' }) }) as never,
      { walletAddress: QA_WALLET, chainId: 'solana', now: NOW }
    );
    expect(res.verified).toBe(false);
    expect(res.codes).toContain('CHAIN_UNRESOLVED');
    expect(compareWalletIdentity('not-a-real-chain', QA_WALLET, QA_WALLET).status).toBe('CHAIN_UNRESOLVED');
  });

  it('root B: a bad fee is still COST_DATA_INCOMPLETE even when the wallet is correct', () => {
    const res = verifySourceTradeEvidence(
      sample({ sourceReceipt: receipt({ feeUsd: '' as never }) }) as never,
      { walletAddress: QA_WALLET, chainId: 'solana', now: NOW }
    );
    expect(res.codes).toContain('COST_DATA_INCOMPLETE');
    expect(res.codes).not.toContain('WALLET_MISMATCH');
  });

  it('root C: a 64-BYTE hash is still required — an account address is not a tx signature', () => {
    const res = verifySourceTradeEvidence(
      sample({ sourceTxHash: OTHER_SOL_WALLET }) as never,
      { walletAddress: QA_WALLET, chainId: 'solana', now: NOW }
    );
    expect(res.codes).toContain('TX_HASH_FORMAT_INVALID');
  });
});

describe('QA009-D — the same defect class in the curated-seed labelling path', () => {
  /** A real Solana seed from the shipped list (not a case flip — the actual demo wallet). */
  const SEED_SOL = '5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1';
  const SEED_EVM = '0x71C7656EC7ab88b098defB751B7401B5f6d8976F';

  it('an exact seed is recognised; a case-flipped Solana seed is NOT the same wallet', () => {
    expect(isCuratedSmartSeedWallet(SEED_SOL)).toBe(true);
    expect(isCuratedSmartSeedWallet(SEED_EVM)).toBe(true);
    // This assertion used to be `true` and pinned the defect: base58 case is identity.
    expect(isCuratedSmartSeedWallet(SEED_SOL.toUpperCase())).toBe(false);
    expect(isCuratedSmartSeedWallet(SEED_SOL.toLowerCase())).toBe(false);
    expect(findCuratedSmartSeed('solana', SEED_SOL.toUpperCase())).toBeUndefined();
  });

  it('EVM seeds still match in every legitimate case spelling (acceptance b, seed path)', () => {
    expect(isCuratedSmartSeedWallet(SEED_EVM)).toBe(true);
    expect(isCuratedSmartSeedWallet(SEED_EVM.toLowerCase())).toBe(true);
    expect(isCuratedSmartSeedWallet(SEED_EVM.toUpperCase())).toBe(true);
    expect(isCuratedSmartSeedWallet(SEED_EVM.replace(/^0x/, '0X'))).toBe(true);
  });

  it('non-seeds, empty values and other chains do not match', () => {
    expect(isCuratedSmartSeedWallet(QA_WALLET)).toBe(false);
    expect(isCuratedSmartSeedWallet(QA_RECEIPT_WALLET)).toBe(false);
    expect(isCuratedSmartSeedWallet('')).toBe(false);
    expect(isCuratedSmartSeedWallet('   ')).toBe(false);
    expect(isCuratedSmartSeedWallet(null)).toBe(false);
    expect(isCuratedSmartSeedWallet(undefined)).toBe(false);
    expect(isCuratedSmartSeedWallet(12345)).toBe(false);
    expect(isCuratedSmartSeedWallet({})).toBe(false);
    // A chain-scoped lookup must not cross networks: an EVM address is not a Solana seed.
    expect(findCuratedSmartSeed('solana', SEED_EVM)).toBeUndefined();
    expect(findCuratedSmartSeed('base', SEED_EVM)?.wallet).toBe(SEED_EVM);
    expect(findCuratedSmartSeed('solana', SEED_SOL)?.wallet).toBe(SEED_SOL);
    expect(findCuratedSmartSeed('base', SEED_SOL)).toBeUndefined();
    expect(findCuratedSmartSeed('ton', SEED_EVM)).toBeUndefined();
  });

  it('every curated seed is now a VALID address on its own chain (two shipped ones were not)', () => {
    // An audit of the demo data found `0x5a52E96BACdabb…` failing EIP-55 and
    // `EQC8zQ7tP4M9R3nL2xH5V8bW6aJ1dK9fY0sG3uN4cM7pQ2z` being 47 characters, which is not a TON
    // user-friendly address at all. With chain-aware matching a seed that is not a real address would
    // silently stop being recognised, so the DATA was repaired rather than the matcher loosened.
    const seeds = CURATED_SEEDS_UNDER_TEST;
    expect(seeds.length).toBe(18);
    for (const seed of seeds) {
      const r = canonicalWalletIdentity(seed.chainId, seed.wallet);
      expect(r.ok, `${seed.chainId}/${seed.wallet} -> ${reasonOf(r) ?? 'ok'}`).toBe(true);
      expect(findCuratedSmartSeed(seed.chainId, seed.wallet), `${seed.chainId}/${seed.wallet}`).toBeTruthy();
      expect(isCuratedSmartSeedWallet(seed.wallet), seed.wallet).toBe(true);
      // Uniqueness: no two seeds may canonicalise to one identity.
      expect(r.family).toBe(chainFamilyOf(seed.chainId));
    }
    const canonicals = seeds.map((s) => canonicalWalletIdentity(s.chainId, s.wallet).canonical);
    expect(new Set(canonicals).size).toBe(canonicals.length);
  });
});

/**
 * The seed list is not exported (it is demo data, not API), so the invariant above enumerates it the
 * same way the product does: through `findCuratedSmartSeed`, using the addresses this suite knows are
 * shipped. Keeping the literals here means a silent change to the demo data breaks a test.
 */
const CURATED_SEEDS_UNDER_TEST: Array<{ chainId: string; wallet: string }> = [
  { chainId: 'solana', wallet: '5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1' },
  { chainId: 'solana', wallet: 'HN7cABqLq46Es1jh92dQQisAq662SmxELLLsHHe4YWrH' },
  { chainId: 'base', wallet: '0x71C7656EC7ab88b098defB751B7401B5f6d8976F' },
  { chainId: 'bsc', wallet: '0x28C6c06298d514Db089934071355E5743bf21d60' },
  { chainId: 'ethereum', wallet: '0xAb5801a7D398351b8bE11C439e05C5B3259aeC9B' },
  { chainId: 'solana', wallet: '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM' },
  { chainId: 'arbitrum', wallet: '0x3f5CE5FBFe3E9af3971dD833D26bA9b5C936f0bE' },
  { chainId: 'ton', wallet: 'EQBvW8Z5huBkMJYdnfAEM5JqTNkuWX3diqYENkWsIL0XggGG' },
  { chainId: 'base', wallet: '0xBE0eB53F46cd790Cd13851d5EFf43D12404d33E8' },
  { chainId: 'tron', wallet: 'TNaRAoLUyYEV2uF7GUrzSjRQTU8v5ZJ5VR' },
  { chainId: 'solana', wallet: '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU' },
  { chainId: 'bsc', wallet: '0x47ac0Fb4F2D84898e4D9E7b4DaB3C24507a6D503' },
  { chainId: 'ethereum', wallet: '0xF977814e90dA44bFA03b6295A0616a897441aceC' },
  { chainId: 'solana', wallet: '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R' },
  { chainId: 'bsc', wallet: '0x8894E0a0c962CB723c1976a4421c95949bE2D4E3' },
  { chainId: 'ethereum', wallet: '0x5a52E96BAcdaBb82fd05763E25335261B270Efcb' },
  { chainId: 'arbitrum', wallet: '0xB38e8c17e38363aF6EbdCb3dAE12e0243582891D' },
  { chainId: 'ton', wallet: 'EQDI9KHZK35QY/Go1MK55/OhXYwrTm8anTx7Xi+KTRybbquf' },
];
