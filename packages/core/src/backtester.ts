import { buildBacktestMatrices } from './kiya-bot.js';
import { computeStrategySignals, type StrategyParams } from './strategies.js';
import { calcPriceFromPct, priceDecimalsFor } from './tpsl.js';
import type { BacktestFillPolicy, BacktestMetrics, BacktestResult, BacktestTrade, Candle, StrategyKey, StrategySignalOutput, Timeframe } from './types.js';

/**
 * PT-10: classification of how an exit was filled relative to the ideal trigger price.
 * - `IDEAL`          — the trigger price traded inside the bar, fill at the trigger price.
 * - `GAP_THROUGH`    — the bar opened beyond a stop; fill at the first available price (open).
 * - `GAP_FAVORABLE`  — the bar opened beyond a take-profit; fill at the open (price improvement).
 * - `UNFILLED_STOP`  — a STOP_LIMIT gapped through its limit and never traded back; no fill.
 * - `MIXED`          — partial exits of the same trade used more than one of the above.
 */
export type ExitFillKind = 'IDEAL' | 'GAP_THROUGH' | 'GAP_FAVORABLE' | 'UNFILLED_STOP' | 'MIXED';

export interface BacktestOptions {
  symbol: string;
  strategyKey: StrategyKey;
  timeframe: Timeframe;
  higherTimeframe?: Timeframe;
  initialBalance: number;
  marginPct: number;
  leverage: number;
  tp1ClosePct: number;
  tp2ClosePct: number;
  tp3ClosePct: number;
  autoBreakevenOnTp1: boolean;
  moveSlToTp1OnTp2: boolean;
  useTrailingStop?: boolean;
  trailPct?: number;
  trailAfterTp1?: boolean;
  feeRateBps?: number;      // default 5 bps (0.05%) taker
  slippageBps?: number;     // default 3 bps (0.03%)
  params?: StrategyParams;
  customSignals?: StrategySignalOutput[];
  /**
   * PT-10: Stop order contract used for SL / trailing / risk-free exits.
   * - `STOP_MARKET` (default): once the stop level is touched the position exits at the first
   *   available price. On an adverse gap (bar opens beyond the stop) the fill is the BAR OPEN,
   *   never the ideal stop price, so tail risk and drawdown are reported honestly.
   * - `STOP_LIMIT`: the stop becomes a resting limit order at the stop price once triggered.
   *   It only fills when the market actually trades back through that price; a gap straight
   *   through the level leaves the position OPEN (recorded as an unfilled stop).
   */
  stopOrderType?: 'STOP_MARKET' | 'STOP_LIMIT';
  /**
   * PT-10: Take-profit contract.
   * - `LIMIT` (default): a TP resting above (LONG) / below (SHORT) the market fills at its own
   *   price, or at the BAR OPEN when the bar gaps favourably through it (price improvement).
   * - `MARKET_IF_TOUCHED`: identical to LIMIT for fill price, kept as an explicit alias so the
   *   caller states the intent instead of relying on a silent default.
   */
  tpOrderType?: 'LIMIT' | 'MARKET_IF_TOUCHED';
}

/**
 * Deterministic no-lookahead sequential backtester with 3-TP partial exits + Risk-Free + Trailing Stop.
 *
 * Documented fill & timeline policy (PT-10 / PT-11):
 * 1. Intra-bar conflict: if both SL and TP are touched inside the same bar, Stop Loss wins
 *    (conservative — the adverse path is assumed first).
 * 2. Adverse gap: a stop-market exits at the first available price (the bar open), not at the
 *    ideal stop price. A stop-limit may stay unfilled and is reported as such.
 * 3. Favourable gap: a take-profit limit fills at the bar open when the open is beyond the target.
 * 4. Timeline: signal on a CLOSED bar -> PENDING -> entry at the NEXT bar open. Equity is
 *    mark-to-market'ed only from the bar whose timestamp equals `entryTime`; a pending entry
 *    never moves balance, equity, drawdown or run-up before it actually exists.
 */
export function runBacktest(
  ltfCandles: Candle[],
  htfCandles: Candle[],
  opts: BacktestOptions
): BacktestResult {
  const feeRate = (opts.feeRateBps ?? 5) / 10_000;
  const slipRate = (opts.slippageBps ?? 3) / 10_000;
  const stopOrderType: 'STOP_MARKET' | 'STOP_LIMIT' = opts.stopOrderType === 'STOP_LIMIT' ? 'STOP_LIMIT' : 'STOP_MARKET';
  const signals =
    opts.customSignals && opts.customSignals.length === ltfCandles.length
      ? opts.customSignals
      : computeStrategySignals(
          opts.strategyKey,
          ltfCandles,
          htfCandles,
          opts.timeframe,
          opts.higherTimeframe ?? '1h',
          opts.params
        );

  const signalByTs = new Map(signals.map((s) => [s.timestamp, s]));

  let balance = opts.initialBalance;
  let peakEquity = balance;
  let troughEquity = balance;
  let maxDrawdownUsd = 0;
  let maxDrawdownPct = 0;
  let maxRunupUsd = 0;
  let maxRunupPct = 0;
  let gapThroughExits = 0;
  let gapFavorableFills = 0;
  let unfilledStopBars = 0;

  interface ActivePos {
    id: string;
    direction: 'LONG' | 'SHORT';
    entryTime: number;
    entryPrice: number;
    initialQty: number;
    remQty: number;
    marginUsed: number;
    sl: number;
    tp1: number;
    tp2: number;
    tp3: number;
    tp1ClosePct: number;
    tp2ClosePct: number;
    tp3ClosePct: number;
    tp1Hit: boolean;
    tp2Hit: boolean;
    tp3Hit: boolean;
    riskFreeTriggered: boolean;
    trailingTriggered: boolean;
    highSince: number;
    lowSince: number;
    realizedPnl: number;
    fees: number;
    /** PT-10: how the exits of this trade were filled (gap-aware). */
    exitFillKind: ExitFillKind;
    /** PT-10: USD difference between the ideal stop/target price and the realistic gap fill. */
    gapSlippageUsd: number;
    /** PT-10: last realistic fill price used by an exit (bar open on gaps, trigger price otherwise). */
    lastExitPrice: number;
    /** PT-10: bar timestamp at which a STOP_LIMIT was triggered but could not fill. */
    stopLimitTriggeredAt: number | null;
  }

  /**
   * PT-11: a signal on a CLOSED bar becomes a PENDING entry that is only materialised at the
   * open of the following bar. Nothing about it touches balance/equity while it is pending.
   */
  interface PendingEntry {
    signalTs: number;
    direction: 'LONG' | 'SHORT';
    stopLoss: number;
    tp1: number;
    tp2: number;
    tp3: number;
    tp1ClosePct: number;
    tp2ClosePct: number;
    tp3ClosePct: number;
    riskMode?: 'PERCENT' | 'ATR';
    stopLossPct?: number;
    tp1Pct?: number;
    tp2Pct?: number;
    tp3Pct?: number;
  }

  let active: ActivePos | null = null;
  let pendingEntry: PendingEntry | null = null;
  const trades: BacktestTrade[] = [];
  const equityCurve: Array<{ time: number; equity: number; drawdownPct: number }> = [];

  for (let i = 0; i < ltfCandles.length; i++) {
    const c = ltfCandles[i]!;

    // 0. PT-11: materialise a PENDING entry at THIS bar's open — never before its entryTime.
    if (!active && pendingEntry) {
      const pend = pendingEntry;
      pendingEntry = null;
      const isLongEntry = pend.direction === 'LONG';
      const entryPrice = isLongEntry ? c.open * (1 + slipRate) : c.open * (1 - slipRate);
      const marginUsed = Math.max(0, balance * (opts.marginPct / 100));
      if (marginUsed >= 1 && entryPrice > 0) {
        const qty = (marginUsed * opts.leverage) / entryPrice;
        const openFee = entryPrice * qty * feeRate;
        balance -= openFee;

        let sl = pend.stopLoss;
        let tp1 = pend.tp1;
        let tp2 = pend.tp2;
        let tp3 = pend.tp3;
        if (pend.riskMode === 'PERCENT' && typeof pend.stopLossPct === 'number' && pend.stopLossPct > 0) {
          const dec = priceDecimalsFor(entryPrice);
          const tick = 10 ** -dec;
          sl = calcPriceFromPct({ entryPrice, side: pend.direction, kind: 'SL', pct: pend.stopLossPct }) ?? sl;
          const p1 = pend.tp1Pct ?? pend.stopLossPct * 2;
          const p2 = pend.tp2Pct ?? p1 * 1.5;
          const p3 = pend.tp3Pct ?? p1 * 2;
          tp1 = calcPriceFromPct({ entryPrice, side: pend.direction, kind: 'TP', pct: p1 }) ?? tp1;
          tp2 = calcPriceFromPct({ entryPrice, side: pend.direction, kind: 'TP', pct: p2 }) ?? tp2;
          tp3 = calcPriceFromPct({ entryPrice, side: pend.direction, kind: 'TP', pct: p3 }) ?? tp3;
          if (isLongEntry && sl >= entryPrice) sl = Number(Math.max(tick, entryPrice - tick).toFixed(dec));
          if (!isLongEntry && sl <= entryPrice) sl = Number((entryPrice + tick).toFixed(dec));
        }

        active = {
          id: `bt-${trades.length + 1}`,
          direction: pend.direction,
          entryTime: c.timestamp,
          entryPrice,
          initialQty: qty,
          remQty: qty,
          marginUsed,
          sl,
          tp1,
          tp2,
          tp3,
          tp1ClosePct: pend.tp1ClosePct,
          tp2ClosePct: pend.tp2ClosePct,
          tp3ClosePct: pend.tp3ClosePct,
          tp1Hit: false,
          tp2Hit: false,
          tp3Hit: false,
          riskFreeTriggered: false,
          trailingTriggered: false,
          highSince: c.high,
          lowSince: c.low,
          realizedPnl: -openFee,
          fees: openFee,
          exitFillKind: 'IDEAL',
          gapSlippageUsd: 0,
          lastExitPrice: entryPrice,
          stopLimitTriggeredAt: null,
        };
      }
    }

    // 1. Evaluate open position on current bar
    if (active) {
      const isLong = active.direction === 'LONG';
      active.highSince = Math.max(active.highSince, c.high);
      active.lowSince = Math.min(active.lowSince, c.low);

      const slHit = isLong ? c.low <= active.sl : c.high >= active.sl;
      const tp3HitNow = !active.tp3Hit && (isLong ? c.high >= active.tp3 : c.low <= active.tp3);
      const tp2HitNow = !active.tp2Hit && (isLong ? c.high >= active.tp2 : c.low <= active.tp2);
      const tp1HitNow = !active.tp1Hit && (isLong ? c.high >= active.tp1 : c.low <= active.tp1);

      const closePartial = (
        qty: number,
        rawExitPrice: number,
        fillKind: ExitFillKind = 'IDEAL',
        idealPrice?: number
      ) => {
        const q = Math.min(qty, active!.remQty);
        if (q <= 0) return;
        const fill = isLong ? rawExitPrice * (1 - slipRate) : rawExitPrice * (1 + slipRate);
        const grossPnl = isLong ? (fill - active!.entryPrice) * q : (active!.entryPrice - fill) * q;
        const fee = fill * q * feeRate;
        active!.realizedPnl += grossPnl - fee;
        active!.fees += fee;
        active!.remQty -= q;
        balance += grossPnl - fee;
        active!.lastExitPrice = rawExitPrice;
        if (fillKind === 'GAP_THROUGH') gapThroughExits++;
        if (fillKind === 'GAP_FAVORABLE') gapFavorableFills++;
        if (typeof idealPrice === 'number' && Number.isFinite(idealPrice) && idealPrice !== rawExitPrice) {
          // Positive = extra loss vs the ideal trigger price, negative = favourable price improvement.
          active!.gapSlippageUsd += isLong
            ? (idealPrice - rawExitPrice) * q
            : (rawExitPrice - idealPrice) * q;
        }
        active!.exitFillKind =
          active!.exitFillKind === fillKind || active!.exitFillKind === 'IDEAL'
            ? fillKind
            : 'MIXED';
      };

      const finalizeTrade = (exitPrice: number, exitReason: string) => {
        if (!active) return;
        const net = active.realizedPnl;
        const pnlPct = active.marginUsed > 0 ? (net / active.marginUsed) * 100 : 0;
        trades.push({
          id: active.id,
          symbol: opts.symbol,
          direction: active.direction,
          entryTime: active.entryTime,
          exitTime: c.timestamp,
          entryPrice: active.entryPrice,
          exitPrice,
          quantity: active.initialQty,
          leverage: opts.leverage,
          marginUsed: active.marginUsed,
          pnlUsd: net,
          pnlPct,
          feesUsd: active.fees,
          exitReason,
          tp1Hit: active.tp1Hit,
          tp2Hit: active.tp2Hit,
          tp3Hit: active.tp3Hit,
          riskFreeTriggered: active.riskFreeTriggered,
          trailingTriggered: active.trailingTriggered,
          exitFillKind: active.exitFillKind,
          gapSlippageUsd: Number(active.gapSlippageUsd.toFixed(6)),
        });
        active = null;
      };

      // Conservative policy: Stop Loss evaluated first on intra-bar conflicts.
      // PT-10: the stop fills at the FIRST AVAILABLE price, never at an unreachable ideal level.
      let stopExecuted = false;
      const stopTriggered = slHit || active.stopLimitTriggeredAt !== null;
      if (stopTriggered) {
        const idealStop = active.sl;
        const gappedThrough = isLong ? c.open <= idealStop : c.open >= idealStop;
        let exitPx: number | null = null;
        let fillKind: ExitFillKind = 'IDEAL';

        if (stopOrderType === 'STOP_LIMIT') {
          const firstTrigger = active.stopLimitTriggeredAt === null;
          if (firstTrigger) active.stopLimitTriggeredAt = c.timestamp;
          // A resting stop-limit only fills when the market actually trades at/through the stop
          // price from the fillable side. On the trigger bar the market must not have gapped beyond
          // it; on later bars the resting limit fills whenever price trades back through the level.
          const limitFillable = firstTrigger
            ? isLong
              ? c.open >= idealStop && c.low <= idealStop
              : c.open <= idealStop && c.high >= idealStop
            : isLong
              ? c.high >= idealStop
              : c.low <= idealStop;
          if (limitFillable) {
            exitPx = idealStop;
            fillKind = 'IDEAL';
          } else {
            unfilledStopBars++;
          }
        } else if (gappedThrough) {
          exitPx = c.open;
          fillKind = 'GAP_THROUGH';
        } else {
          exitPx = idealStop;
          fillKind = 'IDEAL';
        }

        if (exitPx !== null) {
          const reason = active.trailingTriggered
            ? 'TRAILING_SL'
            : active.riskFreeTriggered
              ? 'RISK_FREE_SL'
              : 'SL';
          closePartial(active.remQty, exitPx, fillKind, idealStop);
          finalizeTrade(exitPx, fillKind === 'GAP_THROUGH' ? `${reason}_GAP_THROUGH` : reason);
          stopExecuted = true;
        }
      }

      if (!stopExecuted && active) {
        if (tp1HitNow && active.remQty > 0) {
          active.tp1Hit = true;
          const q1 = active.initialQty * (active.tp1ClosePct / 100);
          const fav1 = isLong ? c.open >= active.tp1 : c.open <= active.tp1;
          closePartial(q1, fav1 ? c.open : active.tp1, fav1 ? 'GAP_FAVORABLE' : 'IDEAL', active.tp1);
          if (opts.autoBreakevenOnTp1 && active.remQty > 0) {
            active.sl = isLong ? Math.max(active.sl, active.entryPrice) : Math.min(active.sl, active.entryPrice);
            active.riskFreeTriggered = true;
          }
        }
        if (tp2HitNow && active && active.remQty > 0 && active.tp2ClosePct > 0) {
          active.tp2Hit = true;
          const q2 = active.initialQty * (active.tp2ClosePct / 100);
          const fav2 = isLong ? c.open >= active.tp2 : c.open <= active.tp2;
          closePartial(q2, fav2 ? c.open : active.tp2, fav2 ? 'GAP_FAVORABLE' : 'IDEAL', active.tp2);
          if (opts.moveSlToTp1OnTp2 && active.remQty > 0) {
            active.sl = isLong ? Math.max(active.sl, active.tp1) : Math.min(active.sl, active.tp1);
          }
        }
        if (tp3HitNow && active && active.remQty > 0) {
          active.tp3Hit = true;
          const fav3 = isLong ? c.open >= active.tp3 : c.open <= active.tp3;
          closePartial(
            active.remQty,
            fav3 ? c.open : active.tp3,
            fav3 ? 'GAP_FAVORABLE' : 'IDEAL',
            active.tp3
          );
        }
        if (active && active.remQty <= 1e-10) {
          const exitPx = active.lastExitPrice;
          const exitTag = active.tp3Hit ? 'TP3' : active.tp2Hit ? 'TP2' : 'TP1';
          finalizeTrade(exitPx, exitTag);
        } else if (active && opts.useTrailingStop && (opts.trailPct ?? 0) > 0) {
          const canTrail = active.tp1Hit || opts.trailAfterTp1 === false;
          if (canTrail) {
            const pct = (opts.trailPct ?? 2.0) / 100;
            const trailStop = isLong ? active.highSince * (1 - pct) : active.lowSince * (1 + pct);
            const tightened = isLong ? trailStop > active.sl : trailStop < active.sl;
            if (tightened) {
              active.sl = trailStop;
              active.trailingTriggered = true;
            }
          }
        }
      }
    }

    // 2. Queue a new position strictly on a CLOSED bar signal -> fills at the NEXT bar open (PT-11)
    if (!active && !pendingEntry && i + 1 < ltfCandles.length) {
      const sig = signalByTs.get(c.timestamp);
      if (sig && sig.signal !== 'NONE' && sig.stopLoss && sig.tp1 && sig.tp2 && sig.tp3) {
        const hasCustomSplits =
          Array.isArray(sig.tpClosePcts) &&
          sig.tpClosePcts.length === 3 &&
          Math.abs(sig.tpClosePcts[0] + sig.tpClosePcts[1] + sig.tpClosePcts[2] - 100) <= 0.1;
        pendingEntry = {
          signalTs: c.timestamp,
          direction: sig.signal,
          stopLoss: sig.stopLoss,
          tp1: sig.tp1,
          tp2: sig.tp2,
          tp3: sig.tp3,
          tp1ClosePct: hasCustomSplits ? sig.tpClosePcts![0] : opts.tp1ClosePct,
          tp2ClosePct: hasCustomSplits ? sig.tpClosePcts![1] : opts.tp2ClosePct,
          tp3ClosePct: hasCustomSplits ? sig.tpClosePcts![2] : opts.tp3ClosePct,
          riskMode: sig.riskMode,
          stopLossPct: sig.stopLossPct,
          tp1Pct: sig.tp1Pct,
          tp2Pct: sig.tp2Pct,
          tp3Pct: sig.tp3Pct,
        };
      }
    }

    // Mark-to-market equity — PT-11: a position only affects equity from its own entryTime onward,
    // and a still-pending entry never touches balance, equity, drawdown or run-up.
    let unrealized = 0;
    if (active && active.entryTime <= c.timestamp) {
      unrealized = active.direction === 'LONG'
        ? (c.close - active.entryPrice) * active.remQty
        : (active.entryPrice - c.close) * active.remQty;
    }
    const equity = balance + unrealized;
    if (equity > peakEquity) peakEquity = equity;
    if (equity < troughEquity) troughEquity = equity;
    const ddUsd = Math.max(0, peakEquity - equity);
    const ddPct = peakEquity > 0 ? (ddUsd / peakEquity) * 100 : 0;
    const ruUsd = Math.max(0, equity - troughEquity);
    const ruPct = troughEquity > 0 ? (ruUsd / troughEquity) * 100 : 0;
    if (ddUsd > maxDrawdownUsd) maxDrawdownUsd = ddUsd;
    if (ddPct > maxDrawdownPct) maxDrawdownPct = ddPct;
    if (ruUsd > maxRunupUsd) maxRunupUsd = ruUsd;
    if (ruPct > maxRunupPct) maxRunupPct = ruPct;
    equityCurve.push({ time: c.timestamp, equity, drawdownPct: ddPct });
  }

  // Close open position at end of data
  if (active && ltfCandles.length > 0) {
    const last = ltfCandles[ltfCandles.length - 1]!;
    const isLong = active.direction === 'LONG';
    const gross = isLong ? (last.close - active.entryPrice) * active.remQty : (active.entryPrice - last.close) * active.remQty;
    const fee = last.close * active.remQty * feeRate;
    balance += gross - fee;
    const net = active.realizedPnl + gross - fee;
    trades.push({
      id: active.id,
      symbol: opts.symbol,
      direction: active.direction,
      entryTime: active.entryTime,
      exitTime: last.timestamp,
      entryPrice: active.entryPrice,
      exitPrice: last.close,
      quantity: active.initialQty,
      leverage: opts.leverage,
      marginUsed: active.marginUsed,
      pnlUsd: net,
      pnlPct: active.marginUsed > 0 ? (net / active.marginUsed) * 100 : 0,
      feesUsd: active.fees + fee,
      exitReason: active.stopLimitTriggeredAt !== null ? 'EOD_UNFILLED_STOP_LIMIT' : 'EOD',
      tp1Hit: active.tp1Hit,
      tp2Hit: active.tp2Hit,
      tp3Hit: active.tp3Hit,
      riskFreeTriggered: active.riskFreeTriggered,
      trailingTriggered: active.trailingTriggered,
      exitFillKind: active.stopLimitTriggeredAt !== null ? 'UNFILLED_STOP' : active.exitFillKind,
      gapSlippageUsd: Number(active.gapSlippageUsd.toFixed(6)),
    });
  }

  const wins = trades.filter((t) => t.pnlUsd > 0);
  const losses = trades.filter((t) => t.pnlUsd < 0);
  const grossWins = wins.reduce((s, t) => s + t.pnlUsd, 0);
  const grossLosses = Math.abs(losses.reduce((s, t) => s + t.pnlUsd, 0));

  let curW = 0;
  let maxW = 0;
  let curL = 0;
  let maxL = 0;
  for (const t of trades) {
    if (t.pnlUsd > 0) {
      curW++;
      curL = 0;
      if (curW > maxW) maxW = curW;
    } else if (t.pnlUsd < 0) {
      curL++;
      curW = 0;
      if (curL > maxL) maxL = curL;
    }
  }

  const returns = trades.map((t) => (opts.initialBalance > 0 ? t.pnlUsd / opts.initialBalance : 0));
  const meanRet = returns.length ? returns.reduce((s, r) => s + r, 0) / returns.length : 0;
  const variance = returns.length > 1
    ? returns.reduce((s, r) => s + (r - meanRet) ** 2, 0) / (returns.length - 1)
    : 0;
  const stdRet = Math.sqrt(variance);
  const sharpeEstimate = stdRet > 0 ? (meanRet / stdRet) * Math.sqrt(returns.length) : 0;

  const netReturnUsd = balance - opts.initialBalance;
  const metrics: BacktestMetrics = {
    initialBalance: opts.initialBalance,
    finalEquity: balance,
    netReturnUsd,
    netReturnPct: opts.initialBalance > 0 ? (netReturnUsd / opts.initialBalance) * 100 : 0,
    totalTrades: trades.length,
    winCount: wins.length,
    lossCount: losses.length,
    winRatePct: trades.length > 0 ? (wins.length / trades.length) * 100 : 0,
    profitFactor: grossLosses > 0 ? grossWins / grossLosses : grossWins > 0 ? 99 : 0,
    grossProfitUsd: grossWins,
    grossLossUsd: grossLosses,
    maxDrawdownUsd,
    maxDrawdownPct,
    maxRunupUsd,
    maxRunupPct,
    expectancyUsd: trades.length > 0 ? netReturnUsd / trades.length : 0,
    avgWinUsd: wins.length > 0 ? grossWins / wins.length : 0,
    avgLossUsd: losses.length > 0 ? -(grossLosses / losses.length) : 0,
    totalFeesUsd: trades.reduce((s, t) => s + t.feesUsd, 0),
    longTrades: trades.filter((t) => t.direction === 'LONG').length,
    shortTrades: trades.filter((t) => t.direction === 'SHORT').length,
    maxConsecutiveWins: maxW,
    maxConsecutiveLosses: maxL,
    riskFreeCount: trades.filter((t) => t.riskFreeTriggered).length,
    sharpeEstimate,
    gapThroughExits,
    gapFavorableFills,
    unfilledStopBars,
  };

  const { monthlyBreakdown, dayOfWeekStats } = buildBacktestMatrices(trades, opts.initialBalance);

  const fillPolicy: BacktestFillPolicy = {
    stopOrderType,
    tpOrderType: opts.tpOrderType === 'MARKET_IF_TOUCHED' ? 'MARKET_IF_TOUCHED' : 'LIMIT',
    intraBarConflict: 'STOP_LOSS_FIRST',
    adverseGapFill: stopOrderType === 'STOP_LIMIT' ? 'NO_FILL_UNTIL_TRADED_BACK' : 'FIRST_AVAILABLE_PRICE',
    favorableGapFill: 'BAR_OPEN_PRICE_IMPROVEMENT',
    entryTiming: 'NEXT_BAR_OPEN_AFTER_CLOSED_SIGNAL',
    preEntryMarkToMarket: false,
    feeRateBps: opts.feeRateBps ?? 5,
    slippageBps: opts.slippageBps ?? 3,
  };

  return { metrics, trades, equityCurve, monthlyBreakdown, dayOfWeekStats, fillPolicy };
}
