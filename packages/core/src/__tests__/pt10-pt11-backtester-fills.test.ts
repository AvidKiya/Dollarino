import { describe, expect, it } from 'vitest';
import { runBacktest, type Candle, type StrategySignalOutput } from '../index.js';

/**
 * PT-10 / PT-11 regression fixtures for `packages/core/src/backtester.ts`.
 *
 * Every scenario below is the exact fixture described in section 6 of the Pro-Trader report
 * (PT-2026-11-29): CORE-GAP-ADVERSE, CORE-NO-PREENTRY-MTM and the positive control
 * CORE-SL-WINS-BOTH, plus the extra cases the report's acceptance criteria demand
 * (SHORT gap symmetry, gap on TP, stop-limit contract, traded-back stop-limit).
 *
 * Fees and slippage are disabled (0 bps) so the arithmetic in the assertions is the pure
 * price x quantity product the report used (-50 / -200 / 9500).
 */

const T0 = 1_700_000_000_000;
const STEP = 900_000;

function candle(idx: number, open: number, high: number, low: number, close: number): Candle {
  return { timestamp: T0 + idx * STEP, open, high, low, close, volume: 1_000 };
}

function noneAt(idx: number, close: number): StrategySignalOutput {
  return {
    timestamp: T0 + idx * STEP,
    closeTime: T0 + idx * STEP + STEP - 1,
    trend: 'NEUTRAL',
    signal: 'NONE',
    reason: 'flat',
    price: close,
    atr: 1,
    rsi: 50,
  };
}

function signalAt(
  idx: number,
  dir: 'LONG' | 'SHORT',
  close: number,
  levels: { sl: number; tp1: number; tp2: number; tp3: number },
  splits?: [number, number, number]
): StrategySignalOutput {
  return {
    timestamp: T0 + idx * STEP,
    closeTime: T0 + idx * STEP + STEP - 1,
    trend: dir === 'LONG' ? 'BULLISH' : 'BEARISH',
    signal: dir,
    reason: 'pt fixture',
    price: close,
    atr: 1,
    rsi: 50,
    stopLoss: levels.sl,
    tp1: levels.tp1,
    tp2: levels.tp2,
    tp3: levels.tp3,
    ...(splits ? { tpClosePcts: splits } : {}),
  };
}

const BASE_OPTS = {
  symbol: 'PTFIXUSDT',
  strategyKey: 'dollarino_v01' as const,
  timeframe: '15m' as const,
  initialBalance: 10_000,
  marginPct: 10,
  leverage: 1,
  tp1ClosePct: 100,
  tp2ClosePct: 0,
  tp3ClosePct: 0,
  autoBreakevenOnTp1: false,
  moveSlToTp1OnTp2: false,
  feeRateBps: 0,
  slippageBps: 0,
};

describe('PT-10 — stop loss must fill at the first AVAILABLE price on an adverse gap', () => {
  it('CORE-GAP-ADVERSE: LONG entry=100 SL=95, next bar open=80/high=82 fills at 80 (loss -200), never at the unreachable 95 (loss -50)', () => {
    const candles = [
      candle(0, 100, 101, 99, 100),
      candle(1, 100, 101, 99, 100), // entry bar: fills at open = 100
      candle(2, 80, 82, 79, 81),    // adverse gap straight through SL=95
      candle(3, 81, 83, 80, 82),
    ];
    const signals = [
      signalAt(0, 'LONG', 100, { sl: 95, tp1: 105, tp2: 110, tp3: 115 }),
      noneAt(1, 100),
      noneAt(2, 81),
      noneAt(3, 82),
    ];

    const bt = runBacktest(candles, [], { ...BASE_OPTS, customSignals: signals });

    expect(bt.trades).toHaveLength(1);
    const trade = bt.trades[0]!;
    expect(trade.entryPrice).toBe(100);
    expect(trade.entryTime).toBe(T0 + STEP);
    // Pre-fix behaviour was exitPrice=95 / pnlUsd=-50. The realistic stop-market fill is the open.
    expect(trade.exitPrice).toBe(80);
    expect(trade.exitPrice).not.toBe(95);
    expect(trade.pnlUsd).toBeCloseTo(-200, 6);
    expect(trade.exitFillKind).toBe('GAP_THROUGH');
    expect(trade.exitReason).toBe('SL_GAP_THROUGH');
    // Extra loss versus the ideal (unreachable) stop: (95 - 80) * 10 units = 150 USD.
    expect(trade.gapSlippageUsd).toBeCloseTo(150, 6);
    expect(bt.metrics.gapThroughExits).toBe(1);
    expect(bt.metrics.netReturnUsd).toBeCloseTo(-200, 6);
    expect(bt.fillPolicy?.adverseGapFill).toBe('FIRST_AVAILABLE_PRICE');
  });

  it('SHORT symmetry: entry=100 SL=105, gap open=120 fills at 120 (loss -200), not at 105', () => {
    const candles = [
      candle(0, 100, 101, 99, 100),
      candle(1, 100, 101, 99, 100),
      candle(2, 120, 125, 118, 122),
      candle(3, 122, 124, 120, 121),
    ];
    const signals = [
      signalAt(0, 'SHORT', 100, { sl: 105, tp1: 95, tp2: 90, tp3: 85 }),
      noneAt(1, 100),
      noneAt(2, 122),
      noneAt(3, 121),
    ];

    const bt = runBacktest(candles, [], { ...BASE_OPTS, customSignals: signals });
    const trade = bt.trades[0]!;
    expect(trade.exitPrice).toBe(120);
    expect(trade.pnlUsd).toBeCloseTo(-200, 6);
    expect(trade.exitFillKind).toBe('GAP_THROUGH');
    expect(trade.gapSlippageUsd).toBeCloseTo(150, 6);
  });

  it('favourable gap on a take-profit limit fills at the better open price (price improvement)', () => {
    const candles = [
      candle(0, 100, 101, 99, 100),
      candle(1, 100, 104, 99, 103),
      candle(2, 115, 120, 114, 118), // gaps above TP1=110
      candle(3, 118, 119, 117, 118),
    ];
    const signals = [
      signalAt(0, 'LONG', 100, { sl: 95, tp1: 110, tp2: 120, tp3: 130 }),
      noneAt(1, 103),
      noneAt(2, 118),
      noneAt(3, 118),
    ];

    const bt = runBacktest(candles, [], { ...BASE_OPTS, customSignals: signals });
    const trade = bt.trades[0]!;
    expect(trade.exitPrice).toBe(115);
    expect(trade.exitReason).toBe('TP1');
    expect(trade.exitFillKind).toBe('GAP_FAVORABLE');
    expect(trade.pnlUsd).toBeCloseTo(150, 6);
    // gapSlippageUsd is negative when the gap worked in the trader's favour.
    expect(trade.gapSlippageUsd).toBeCloseTo(-50, 6);
    expect(bt.metrics.gapFavorableFills).toBe(1);
  });

  it('STOP_LIMIT contract: a gap straight through the limit never fills; the position stays open and is reported as unfilled', () => {
    const candles = [
      candle(0, 100, 101, 99, 100),
      candle(1, 100, 101, 99, 100),
      candle(2, 80, 82, 79, 81),
      candle(3, 81, 83, 80, 82),
    ];
    const signals = [
      signalAt(0, 'LONG', 100, { sl: 95, tp1: 105, tp2: 110, tp3: 115 }),
      noneAt(1, 100),
      noneAt(2, 81),
      noneAt(3, 82),
    ];

    const bt = runBacktest(candles, [], { ...BASE_OPTS, customSignals: signals, stopOrderType: 'STOP_LIMIT' });
    const trade = bt.trades[0]!;
    expect(trade.exitReason).toBe('EOD_UNFILLED_STOP_LIMIT');
    expect(trade.exitFillKind).toBe('UNFILLED_STOP');
    expect(trade.exitPrice).toBe(82);
    expect(trade.pnlUsd).toBeCloseTo(-180, 6);
    expect(bt.metrics.unfilledStopBars).toBeGreaterThanOrEqual(2);
    expect(bt.fillPolicy?.adverseGapFill).toBe('NO_FILL_UNTIL_TRADED_BACK');
  });

  it('STOP_LIMIT contract: the resting limit fills once the market trades back through the stop price', () => {
    const candles = [
      candle(0, 100, 101, 99, 100),
      candle(1, 100, 101, 99, 100),
      candle(2, 80, 82, 79, 81),   // gap through -> unfilled
      candle(3, 84, 96, 83, 95),   // rallies back through 95 -> resting limit fills
    ];
    const signals = [
      signalAt(0, 'LONG', 100, { sl: 95, tp1: 105, tp2: 110, tp3: 115 }),
      noneAt(1, 100),
      noneAt(2, 81),
      noneAt(3, 95),
    ];

    const bt = runBacktest(candles, [], { ...BASE_OPTS, customSignals: signals, stopOrderType: 'STOP_LIMIT' });
    const trade = bt.trades[0]!;
    expect(trade.exitReason).toBe('SL');
    expect(trade.exitPrice).toBe(95);
    expect(trade.pnlUsd).toBeCloseTo(-50, 6);
    expect(bt.metrics.unfilledStopBars).toBe(1);
  });

  it('positive control CORE-SL-WINS-BOTH: simultaneous SL/TP inside one bar still resolves to the stop (-50)', () => {
    const candles = [
      candle(0, 100, 101, 99, 100),
      candle(1, 100, 110, 90, 100), // both SL=95 and TP1=105 inside the same bar
      candle(2, 100, 101, 99, 100),
    ];
    const signals = [
      signalAt(0, 'LONG', 100, { sl: 95, tp1: 105, tp2: 110, tp3: 115 }),
      noneAt(1, 100),
      noneAt(2, 100),
    ];

    const bt = runBacktest(candles, [], { ...BASE_OPTS, customSignals: signals });
    const trade = bt.trades[0]!;
    expect(trade.exitReason).toBe('SL');
    expect(trade.exitPrice).toBe(95);
    expect(trade.pnlUsd).toBeCloseTo(-50, 6);
    expect(trade.exitFillKind).toBe('IDEAL');
    expect(bt.fillPolicy?.intraBarConflict).toBe('STOP_LOSS_FIRST');
  });

  it('slippage and fees stay configurable and are applied on top of the gap fill', () => {
    const candles = [
      candle(0, 100, 101, 99, 100),
      candle(1, 100, 101, 99, 100),
      candle(2, 80, 82, 79, 81),
    ];
    const signals = [
      signalAt(0, 'LONG', 100, { sl: 95, tp1: 105, tp2: 110, tp3: 115 }),
      noneAt(1, 100),
      noneAt(2, 81),
    ];

    const bt = runBacktest(candles, [], {
      ...BASE_OPTS,
      customSignals: signals,
      feeRateBps: 10,
      slippageBps: 50,
    });
    const trade = bt.trades[0]!;
    // entry 100 * 1.005 = 100.5 -> qty = 1000 / 100.5 ; exit 80 * 0.995 = 79.6
    expect(trade.entryPrice).toBeCloseTo(100.5, 6);
    const qty = 1000 / 100.5;
    const exitFill = 80 * 0.995;
    const gross = (exitFill - 100.5) * qty;
    const fees = 100.5 * qty * 0.001 + exitFill * qty * 0.001;
    expect(trade.pnlUsd).toBeCloseTo(gross - fees, 6);
    expect(trade.pnlUsd).toBeLessThan(-200);
    expect(trade.feesUsd).toBeGreaterThan(0);
  });
});

describe('PT-11 — equity must not be mark-to-market’ed before the real entry time', () => {
  it('CORE-NO-PREENTRY-MTM: signal at close=100, entry at next open=200 leaves the signal-bar equity untouched', () => {
    const candles = [
      candle(0, 100, 101, 99, 100),  // signal bar
      candle(1, 200, 205, 195, 200), // entry bar (open = 200)
      candle(2, 200, 202, 198, 200),
    ];
    const signals = [
      signalAt(0, 'LONG', 100, { sl: 95, tp1: 260, tp2: 280, tp3: 300 }),
      noneAt(1, 200),
      noneAt(2, 200),
    ];

    const bt = runBacktest(candles, [], { ...BASE_OPTS, customSignals: signals });

    // Pre-fix the engine created the position on the signal bar and valued it at close=100,
    // dropping equity to 9500 before the entry had happened at all.
    expect(bt.equityCurve[0]!.equity).toBe(10_000);
    expect(bt.equityCurve[0]!.equity).not.toBe(9_500);
    expect(bt.equityCurve[0]!.drawdownPct).toBe(0);

    const trade = bt.trades[0]!;
    expect(trade.entryTime).toBe(T0 + STEP);
    expect(trade.entryPrice).toBe(200);
    // From the entry bar onward the position is marked to market normally.
    expect(bt.equityCurve[1]!.time).toBe(T0 + STEP);
    expect(bt.equityCurve[1]!.equity).toBeCloseTo(10_000, 6);
    expect(bt.metrics.netReturnUsd).toBeCloseTo(0, 6);
    expect(bt.fillPolicy?.entryTiming).toBe('NEXT_BAR_OPEN_AFTER_CLOSED_SIGNAL');
    expect(bt.fillPolicy?.preEntryMarkToMarket).toBe(false);
  });

  it('a pending entry never moves balance, peak/trough equity, drawdown or run-up', () => {
    const candles = [
      candle(0, 100, 101, 99, 100),   // signal bar
      candle(1, 200, 300, 150, 250),  // entry bar with a violent intra-bar range
      candle(2, 250, 260, 240, 250),
    ];
    const signals = [
      signalAt(0, 'LONG', 100, { sl: 95, tp1: 400, tp2: 420, tp3: 440 }),
      noneAt(1, 250),
      noneAt(2, 250),
    ];

    const bt = runBacktest(candles, [], { ...BASE_OPTS, customSignals: signals });
    // Signal bar: flat, no position, no drawdown, no run-up.
    expect(bt.equityCurve[0]!.equity).toBe(10_000);
    expect(bt.equityCurve[0]!.drawdownPct).toBe(0);
    // Entry bar: qty = 1000 / 200 = 5, marked at close 250 -> +250 unrealised.
    expect(bt.equityCurve[1]!.equity).toBeCloseTo(10_250, 6);
    expect(bt.metrics.maxDrawdownPct).toBe(0);
    expect(bt.metrics.maxRunupUsd).toBeCloseTo(250, 6);
  });

  it('close-same-bar and entry-next-open are separate, independently asserted timelines', () => {
    const candles = [
      candle(0, 100, 101, 99, 100),
      candle(1, 100, 112, 99, 111), // entry at open 100, TP1=110 hit inside the SAME bar
      candle(2, 111, 112, 110, 111),
    ];
    const signals = [
      signalAt(0, 'LONG', 100, { sl: 95, tp1: 110, tp2: 120, tp3: 130 }),
      noneAt(1, 111),
      noneAt(2, 111),
    ];

    const bt = runBacktest(candles, [], { ...BASE_OPTS, customSignals: signals });
    const trade = bt.trades[0]!;
    expect(trade.entryTime).toBe(T0 + STEP);
    expect(trade.exitTime).toBe(T0 + STEP); // entered and exited on the same bar
    expect(trade.exitPrice).toBe(110);
    expect(trade.pnlUsd).toBeCloseTo(100, 6);
    // Equity on the signal bar is still flat even though the trade closes on the very next bar.
    expect(bt.equityCurve[0]!.equity).toBe(10_000);
    expect(bt.equityCurve[1]!.equity).toBeCloseTo(10_100, 6);
  });
});
