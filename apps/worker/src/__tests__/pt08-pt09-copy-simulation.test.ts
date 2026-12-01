/**
 * PT-08 / PT-09 — honest copy-backtest simulation (report fixtures, pure unit level).
 *
 * COPY-NO-HISTORY (report §6): with no trade history the old simulator invented four trades
 * (BONK/PEPE/MEME/WIF) and reported +32.25 USD of "profit". The contract now answers
 * INSUFFICIENT_HISTORY with zeroed metrics and ZERO samples — nothing is fabricated.
 *
 * COPY-EXTREMA-ORDER-AMBIGUITY (report §6): when a sample's extrema summary shows both a gain
 * level and the stop were touched but carries no ordering information, the old simulator answered
 * a break-even profit; the new one marks the sample ambiguous and resolves ADVERSE-FIRST
 * (STOP_LOSS). When the source DOES prove the order (extremaOrder / pathSequence), that order is
 * replayed faithfully instead.
 *
 * PT-08 also pins provenance: a sample without a source transaction can never be "verified",
 * wallet headline stats carry their origin, and costs are always explicit and deducted.
 */
import { describe, expect, it } from 'vitest';
import {
  COPY_BACKTEST_SIMULATOR_VERSION,
  simulateWalletCopyBacktest,
  type SmartWalletTraderRow,
} from '../dex/smart-copy.js';

function traderRow(recentTrades: unknown[], over: Partial<SmartWalletTraderRow> = {}): SmartWalletTraderRow {
  return {
    id: 'swt_pt08',
    source_type: 'USER_CUSTOM',
    added_by_user_id: 'usr_pt08',
    wallet_address: FIXTURE_WALLET,
    chain_id: 'solana',
    display_name: 'PT-08 fixture wallet',
    style_tag: 'Swing',
    roi_7d_pct: 0,
    roi_30d_pct: 0,
    realized_pnl_usd: 0,
    win_rate: 0,
    avg_hold_mins: 60,
    trades_30d: 0,
    safety_discipline_score: 90,
    is_bot_filtered: 1,
    top_tokens_json: '[]',
    recent_trades_json: JSON.stringify(recentTrades),
    last_seen_tx_hash: null,
    last_synced_at: '2026-11-18T00:00:00Z',
    is_active: 1,
    stats_provenance: 'USER_CUSTOM_UNVERIFIED',
    verified_tx_count: 0,
    ...over,
  };
}

/**
 * QA007/PT-08 helpers — a "verified" sample now needs a real document, not a long-looking string.
 * `SOL_TX` is a valid Solana transaction SIGNATURE — base58 that decodes to exactly 64 bytes, the
 * Ed25519 signature size (QA-008 root C: the previous 41-char fixture decoded to 30 bytes, i.e. it
 * was address-shaped, not a transaction). The receipt carries chain, wallet, slot, CONFIRMED status,
 * a past timestamp, both fill legs and a fee.
 */
/**
 * QA-009 MIGRATION — this used to be `'PT08WalletAddress1111111111111111111111'`, which is not an
 * address on any chain. Every sample in this suite is Solana, so the fixture is now a real 32-byte
 * base58 account address; wallet identity is chain-aware from QA009-D onwards.
 */
const FIXTURE_WALLET = '9CRPcFFuj8L8GqE796TE7vE8685Th8q2Rxf8dCXtDPV2';
const SOL_TX = '2GUwupKVab3jcuEso9JdQd9TgKCGzKABi4ZDgPBEjHF85BQM5hd9qFtj5v9xAet5T9csuJycQom7Gc5kdBDuPKzw';

function receiptFor(over: Record<string, unknown> = {}) {
  return {
    chainId: 'solana',
    wallet: FIXTURE_WALLET,
    blockRef: 268435456,
    status: 'CONFIRMED',
    timestamp: '2026-11-18T00:00:00Z',
    feeUsd: 0.25,
    fills: [
      { side: 'BUY', priceUsd: 1, amountUsd: 100 },
      { side: 'SELL', priceUsd: 1.08, amountUsd: 108 },
    ],
    verifier: 'qa007-fixture',
    ...over,
  };
}

const DEFAULT_OPTS = {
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

describe('PT-08/PT-09 honest copy simulation contract', () => {
  it('COPY-NO-HISTORY: empty history yields INSUFFICIENT_HISTORY with zero synthetic trades', () => {
    for (const raw of ['[]', '', null] as Array<string | null>) {
      const row = traderRow([]);
      row.recent_trades_json = raw as string;

      const sim = simulateWalletCopyBacktest(row, DEFAULT_OPTS);

      expect(sim.status).toBe('INSUFFICIENT_HISTORY');
      expect(sim.historySource).toBe('NONE');
      expect(sim.dataProvenance).toBe('INSUFFICIENT_HISTORY');
      expect(sim.isHistoricalPerformance).toBe(false);
      // The old defect invented 4 trades and +32.25 USD here. Nothing may be invented now.
      expect(sim.tradesSimulated).toBe(0);
      expect(sim.samples.filter((s) => s.outcome !== 'SKIPPED_RUG_GUARD')).toHaveLength(0);
      expect(sim.netProfitUsd).toBe(0);
      expect(sim.roiPct).toBe(0);
      expect(sim.winRatePct).toBe(0);
      expect(sim.maxDrawdownPct).toBe(0);
      expect(sim.verifiedTradeCount).toBe(0);
      expect(sim.simulatorVersion).toBe(COPY_BACKTEST_SIMULATOR_VERSION);
      expect(sim.warnings.length).toBeGreaterThan(0); // the user is told WHY there is no number
    }
  });

  it('COPY-EXTREMA-ORDER-AMBIGUITY: unknown ordering resolves ADVERSE-FIRST (STOP_LOSS), never +1.5', () => {
    // Both the break-even/TP1 zone (maxGain 40 >= 30) and the stop (-30 <= -20) were touched,
    // and the source carries neither pathSequence nor extremaOrder -> ordering unprovable.
    const row = traderRow([
      {
        symbol: 'AMBIG',
        tokenAddress: 'amb1',
        chainId: 'solana',
        side: 'BUY',
        entryUsd: 1,
        maxGainPct: 40,
        minDrawdownPct: -30,
        finalReturnPct: 5,
        holdMins: 90,
        safetyScore: 90,
        timestamp: '2026-11-18T00:00:00Z',
      },
    ]);

    const sim = simulateWalletCopyBacktest(row, DEFAULT_OPTS);
    expect(sim.status).toBe('OK_UNVERIFIED');
    expect(sim.tradesSimulated).toBe(1);
    const sample = sim.samples.find((s) => s.symbol === 'AMBIG')!;
    expect(sample.orderAmbiguous).toBe(true);
    expect(sample.orderAssumption).toBe('ADVERSE_FIRST_CONSERVATIVE');
    expect(sample.outcome).toBe('STOP_LOSS');
    expect(sample.pnlPct).toBeCloseTo(-22.6, 5); // -20% stop - 2.6% round-trip cost
    expect(sim.ambiguousOrderCount).toBe(1);
    expect(sim.samples.some((s) => s.outcome === 'BREAK_EVEN')).toBe(false);
    expect(sim.netProfitUsd).toBeLessThan(0);
    // The assumption is stated, not hidden.
    expect(sim.assumptions.join(' ').length).toBeGreaterThan(0);
  });

  it('PT-09: proven ordering is replayed faithfully (GAIN_FIRST vs DRAWDOWN_FIRST change the outcome)', () => {
    const base = {
      symbol: 'PROVEN',
      tokenAddress: 'prv1',
      chainId: 'solana',
      side: 'BUY',
      entryUsd: 1,
      maxGainPct: 40,
      minDrawdownPct: -30,
      finalReturnPct: 5,
      holdMins: 90,
      safetyScore: 90,
      timestamp: '2026-11-18T00:00:00Z',
    };

    const gainFirst = simulateWalletCopyBacktest(traderRow([{ ...base, extremaOrder: 'GAIN_FIRST' }]), DEFAULT_OPTS);
    const gainSample = gainFirst.samples.find((s) => s.symbol === 'PROVEN')!;
    expect(gainSample.orderAssumption).toBe('FAVORABLE_FIRST_FROM_SOURCE');
    expect(gainSample.orderAmbiguous).toBe(false);
    // Gain first: TP1 closes 40% at +30, THEN the -30 drawdown stops the remaining 60% at -20.
    // Gross = 0.4*30 + 0.6*(-20) = 0 -> net -2.6 after the round-trip cost.
    expect(gainSample.grossPct).toBeCloseTo(0, 5);
    expect(gainSample.pnlPct).toBeCloseTo(-2.6, 5);

    const drawdownFirst = simulateWalletCopyBacktest(
      traderRow([{ ...base, extremaOrder: 'DRAWDOWN_FIRST' }]),
      DEFAULT_OPTS
    );
    const drawSample = drawdownFirst.samples.find((s) => s.symbol === 'PROVEN')!;
    expect(drawSample.outcome).toBe('STOP_LOSS');
    expect(drawSample.orderAmbiguous).toBe(false);
    expect(drawSample.pnlPct).toBeCloseTo(-22.6, 5);
    // Same extrema, different proven order -> materially different (and both honest) results.
    expect(gainSample.pnlPct).not.toBeCloseTo(drawSample.pnlPct, 5);

    // A chronological path sequence outranks the extrema summary entirely.
    const withPath = simulateWalletCopyBacktest(
      traderRow([
        {
          ...base,
          extremaOrder: 'UNKNOWN',
          pathSequence: [
            { offsetMins: 10, pnlPct: -21 },
            { offsetMins: 40, pnlPct: 35 },
            { offsetMins: 90, pnlPct: 5 },
          ],
        },
      ]),
      DEFAULT_OPTS
    );
    const pathSample = withPath.samples.find((s) => s.symbol === 'PROVEN')!;
    expect(pathSample.orderAssumption).toBe('PATH_REPLAY_FROM_SOURCE');
    expect(pathSample.orderAmbiguous).toBe(false);
    expect(pathSample.outcome).toBe('STOP_LOSS'); // the stop was touched first on the real path
  });

  it('PT-09: a single touched level is provable (NONE) and never counted as ambiguous', () => {
    // maxGain 12 < breakEven 18 < TP1 30: only the stop (-25 <= -20) was ever touched.
    const sim = simulateWalletCopyBacktest(
      traderRow([
        {
          symbol: 'SINGLE',
          tokenAddress: 's1',
          chainId: 'solana',
          side: 'BUY',
          entryUsd: 1,
          maxGainPct: 12,
          minDrawdownPct: -25,
          finalReturnPct: -25,
          holdMins: 30,
          safetyScore: 90,
          timestamp: '2026-11-18T00:00:00Z',
        },
      ]),
      DEFAULT_OPTS
    );
    const sample = sim.samples.find((s) => s.symbol === 'SINGLE')!;
    expect(sample.orderAssumption).toBe('NONE');
    expect(sample.orderAmbiguous).toBe(false);
    expect(sample.outcome).toBe('STOP_LOSS');
    expect(sim.ambiguousOrderCount).toBe(0);
  });

  it('PT-08: verified vs unverified samples and the OK_VERIFIED boundary', () => {
    const verifiedTx = SOL_TX;
    const verified = simulateWalletCopyBacktest(
      traderRow(
        [
          {
            symbol: 'VER',
            tokenAddress: 'v1',
            chainId: 'solana',
            side: 'BUY',
            entryUsd: 1,
            maxGainPct: 12,
            minDrawdownPct: -3,
            finalReturnPct: 8,
            holdMins: 30,
            safetyScore: 90,
            timestamp: '2026-11-18T00:00:00Z',
            sourceTxHash: verifiedTx,
            // QA007/PT-08: the document behind the sample.
            sourceWallet: FIXTURE_WALLET,
            sourceFeeUsd: 0.25,
            sourceReceipt: receiptFor(),
          },
        ],
        { wallet_address: FIXTURE_WALLET, stats_provenance: 'HISTORICAL_VERIFIED', verified_tx_count: 1 }
      ),
      DEFAULT_OPTS
    );
    expect(verified.status).toBe('OK_VERIFIED');
    expect(verified.isHistoricalPerformance).toBe(true);
    expect(verified.historySource).toBe('ONCHAIN_VERIFIED');
    expect(verified.verifiedTradeCount).toBe(1);
    expect(verified.unverifiedTradeCount).toBe(0);
    expect(verified.samples[0]?.verified).toBe(true);
    expect(verified.samples[0]?.sourceTxHash).toBe(verifiedTx);
    expect(verified.walletStatsProvenance).toBe('HISTORICAL_VERIFIED');
    expect(verified.walletStatsVerifiable).toBe(true);
    expect(verified.samples[0]?.verificationCode).toBe('VERIFIED');

    // A too-short hash is not a document: still unverified.
    const shortHash = simulateWalletCopyBacktest(
      traderRow([
        {
          symbol: 'VER',
          tokenAddress: 'v1',
          chainId: 'solana',
          side: 'BUY',
          entryUsd: 1,
          maxGainPct: 12,
          minDrawdownPct: -3,
          finalReturnPct: 8,
          holdMins: 30,
          safetyScore: 90,
          timestamp: '2026-11-18T00:00:00Z',
          sourceTxHash: 'abc',
        },
      ]),
      DEFAULT_OPTS
    );
    expect(shortHash.status).toBe('OK_UNVERIFIED');
    expect(shortHash.isHistoricalPerformance).toBe(false);
    expect(shortHash.samples[0]?.verified).toBe(false);
    // QA007/PT-08: 'abc' fails the Solana base58 format check, and there is no receipt either.
    expect(shortHash.samples[0]?.verificationCode).toBe('TX_HASH_FORMAT_INVALID');
    expect(shortHash.samples[0]?.verificationCodes).toContain('NO_RECEIPT');
  });

  it('PT-08: wallet headline stats carry provenance and only HISTORICAL_VERIFIED is verifiable', () => {
    for (const [sourceType, provenance, verifiable] of [
      ['USER_CUSTOM', 'USER_CUSTOM_UNVERIFIED', false],
      ['AUTO_TOP10', 'ONCHAIN_UNVERIFIED', false],
    ] as const) {
      const sim = simulateWalletCopyBacktest(
        traderRow(
          [
            {
              symbol: 'X',
              tokenAddress: 'x1',
              chainId: 'solana',
              side: 'BUY',
              entryUsd: 1,
              maxGainPct: 12,
              minDrawdownPct: -3,
              finalReturnPct: 8,
              holdMins: 30,
              safetyScore: 90,
              timestamp: '2026-11-18T00:00:00Z',
            },
          ],
          { source_type: sourceType, stats_provenance: provenance, verified_tx_count: 0 }
        ),
        DEFAULT_OPTS
      );
      expect(sim.walletStatsProvenance).toBe(provenance);
      expect(sim.walletStatsVerifiable).toBe(verifiable);
      expect(sim.isHistoricalPerformance).toBe(false);
    }
  });

  it('PT-08: costs are explicit, per-trade gas included, and always deducted', () => {
    const sim = simulateWalletCopyBacktest(
      traderRow([
        {
          symbol: 'COST',
          tokenAddress: 'c1',
          chainId: 'solana',
          side: 'BUY',
          entryUsd: 1,
          maxGainPct: 12,
          minDrawdownPct: -3,
          finalReturnPct: 8,
          holdMins: 30,
          safetyScore: 90,
          timestamp: '2026-11-18T00:00:00Z',
        },
      ]),
      DEFAULT_OPTS
    );
    expect(sim.costs.slippagePct).toBe(1.0);
    expect(sim.costs.swapFeePct).toBe(0.3);
    expect(sim.costs.roundTripCostPct).toBeCloseTo(2.6, 5);
    expect(sim.costs.gasFeeUsd).toBeGreaterThan(0);

    const sample = sim.samples.find((s) => s.symbol === 'COST')!;
    expect(sample.costPct).toBeCloseTo(2.6, 5);
    expect(sample.pnlPct).toBeCloseTo(sample.grossPct - sample.costPct, 5);
    expect(sample.pnlUsd).toBeLessThan(sample.grossPct); // $100 size: net < gross in USD too
    expect(sim.costs.totalCostUsd).toBeCloseTo(
      sim.samples.filter((s) => s.outcome !== 'SKIPPED_RUG_GUARD').reduce((acc, s) => acc + s.costUsd, 0),
      5
    );
  });

  it('PT-08: the rug guard still skips unsafe samples and says so instead of dropping them silently', () => {
    const sim = simulateWalletCopyBacktest(
      traderRow([
        {
          symbol: 'RUG',
          tokenAddress: 'r1',
          chainId: 'solana',
          side: 'BUY',
          entryUsd: 1,
          maxGainPct: 5,
          minDrawdownPct: -95,
          finalReturnPct: -95,
          holdMins: 10,
          safetyScore: 20,
          timestamp: '2026-11-18T00:00:00Z',
        },
      ]),
      DEFAULT_OPTS
    );
    expect(sim.skippedUnsafeCount).toBe(1);
    expect(sim.tradesSimulated).toBe(0);
    expect(sim.samples[0]?.outcome).toBe('SKIPPED_RUG_GUARD');
    expect(sim.status).toBe('OK_UNVERIFIED'); // history existed, everything was unsafe -> no trades
    expect(sim.netProfitUsd).toBe(0);
  });
});
