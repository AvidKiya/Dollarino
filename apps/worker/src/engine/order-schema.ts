/**
 * PT-12 — one order schema for MARKET and LIMIT, for every consumer, checked twice.
 *
 * The reported defect: a LIMIT order is validated more weakly than a direct MARKET order, so a
 * fabricated symbol and a LONG with `TP2 < TP1` reached `pending_orders` with HTTP 200, and the
 * queue->fill path re-checked nothing: whatever was stored was executed as soon as the price
 * touched it, no matter how far the market had moved in between.
 *
 * This module is the single schema:
 *   1. `validateOrderGeometry` — the direction/SL/TP/tick/min-notional invariants, used at
 *      preview time, at queue time and again at fill time.
 *   2. `resolveSymbolTradability` — a symbol must exist in a real market universe; a paper
 *      simulator being able to *price* an invented symbol is not evidence that it is tradable.
 *   3. `revalidatePendingOrderAtFill` — the queue->fill gate. If the stored geometry is invalid,
 *      or the market has already moved through SL/TP so the fill would open a position that is
 *      stopped out (or beyond its target) on arrival, the pending order is CANCELLED with a
 *      reason instead of filled.
 *
 * Hard limits are unchanged; this only makes them apply on the LIMIT/pending path too.
 */
import type { InstrumentSpec, MarketType } from '@dollarino/core';

export const ORDER_SCHEMA_VERSION = '2.0.0-pt12';

export type OrderSchemaField =
  | 'symbol'
  | 'orderType'
  | 'marketType'
  | 'direction'
  | 'entryPrice'
  | 'limitPrice'
  | 'stopLoss'
  | 'tp1'
  | 'tp2'
  | 'tp3'
  | 'quantity'
  | 'notional'
  | 'marginMode'
  | 'marginPct'
  | 'leverage';

export type OrderSchemaCode =
  | 'SYMBOL_NOT_TRADABLE'
  | 'SPOT_SHORT_FORBIDDEN'
  | 'PRICE_NOT_FINITE'
  | 'PRICE_NOT_POSITIVE'
  | 'LIMIT_PRICE_DEVIATION'
  | 'SL_ON_WRONG_SIDE'
  | 'SL_CROSSES_TP1'
  | 'TP1_ON_WRONG_SIDE'
  | 'TP_ORDERING'
  | 'TICK_SIZE'
  | 'MIN_NOTIONAL'
  | 'MAX_PRICE_DISTANCE_AT_FILL'
  | 'STALE_PRICE_BEYOND_STOP'
  | 'STALE_PRICE_BEYOND_TARGET'
  | 'GEOMETRY_INVALID_AT_FILL'
  /** QA007-C01: parse/enum level refusals, previously answered as a bare `{error}` sentence. */
  | 'MARKET_TYPE_INVALID'
  | 'ORDER_TYPE_INVALID'
  | 'MARGIN_MODE_INVALID'
  | 'MARGIN_PCT_OUT_OF_RANGE'
  | 'SYMBOL_OR_DIRECTION_INVALID'
  | 'LEVERAGE_NOT_ALLOWED_SPOT'
  | 'LEVERAGE_OUT_OF_RANGE';

/**
 * QA007-C01: Persian text for the parse/enum level refusals. Geometry violations build their own
 * message inline (it depends on the numbers involved), these are fixed sentences.
 */
export const ORDER_PARSE_REASON_FA: Record<
  | 'MARKET_TYPE_INVALID'
  | 'ORDER_TYPE_INVALID'
  | 'MARGIN_MODE_INVALID'
  | 'MARGIN_PCT_OUT_OF_RANGE'
  | 'SYMBOL_OR_DIRECTION_INVALID'
  | 'LEVERAGE_NOT_ALLOWED_SPOT'
  | 'LEVERAGE_OUT_OF_RANGE'
  | 'SPOT_SHORT_FORBIDDEN'
  | 'PRICE_NOT_POSITIVE',
  string
> = {
  MARKET_TYPE_INVALID: 'نوع بازار باید FUTURES یا SPOT باشد.',
  ORDER_TYPE_INVALID: 'نوع سفارش باید MARKET یا LIMIT باشد.',
  MARGIN_MODE_INVALID: 'حالت مارجین باید ISOLATED یا CROSS باشد.',
  MARGIN_PCT_OUT_OF_RANGE: 'درصد سرمایه درگیر باید بین ۰.۱٪ تا ۱۰۰٪ باشد.',
  SYMBOL_OR_DIRECTION_INVALID: 'نماد معتبر و جهت معامله (LONG/SHORT) الزامی است.',
  LEVERAGE_NOT_ALLOWED_SPOT: 'در بازار اسپات فقط اهرم ۱× مجاز است.',
  LEVERAGE_OUT_OF_RANGE: 'اهرم انتخابی خارج از بازهٔ مجاز این نماد است.',
  SPOT_SHORT_FORBIDDEN:
    'در بازار اسپات امکان باز کردن پوزیشن Short مارجین وجود ندارد؛ فقط خرید (Buy / Long) یا بستن موجودی مجاز است.',
  PRICE_NOT_POSITIVE: 'قیمت واردشده معتبر نیست.',
};

/**
 * QA007-C01: build one violation in the shared PT-12 shape so early parse/enum refusals answer
 * with `{code, schemaVersion, violations}` exactly like a geometry refusal — one schema, one answer.
 */
export function buildOrderSchemaViolation(
  field: OrderSchemaField,
  code: OrderSchemaCode,
  opts?: { messageFa?: string; detail?: Record<string, unknown> }
): OrderSchemaViolation {
  const fallback = (ORDER_PARSE_REASON_FA as Record<string, string | undefined>)[code];
  return {
    field,
    code,
    messageFa: opts?.messageFa || fallback || 'درخواست سفارش معتبر نیست.',
    detail: opts?.detail,
  };
}

export interface OrderSchemaViolation {
  field: OrderSchemaField;
  code: OrderSchemaCode;
  /** Persian, user-facing — the API returns this verbatim as `error`. */
  messageFa: string;
  detail?: Record<string, unknown>;
}

export interface OrderGeometryInput {
  symbol: string;
  direction: 'LONG' | 'SHORT';
  orderType: 'MARKET' | 'LIMIT';
  marketType: MarketType;
  /** Reference price the SL/TP geometry is judged against (limit price for LIMIT, mark for MARKET). */
  entryPrice: number;
  stopLoss: number | string | null | undefined;
  tp1: number | string | null | undefined;
  tp2?: number | string | null;
  tp3?: number | string | null;
  /** Raw strings, so decimal-count validation judges what the user actually typed. */
  raw?: {
    limitPrice?: string;
    stopLoss?: string;
    tp1?: string;
    tp2?: string;
    tp3?: string;
  };
  /** Live mark price, used for the LIMIT deviation guard. */
  livePrice?: number;
  quantity?: number | string | null;
  leverage?: number | null;
  marginPct?: number | null;
  marginUsd?: number | null;
}

export interface OrderGeometryOptions {
  spec?: Pick<InstrumentSpec, 'quotePrecision' | 'basePrecision' | 'minNotional' | 'minTradeVolume'> | null;
  /**
   * Skip the "SL/TP must sit on the correct side of the ENTRY price" checks. Used only by
   * `PATCH /positions/:id/tpsl` on an already-open position, where moving SL to/above entry is a
   * legitimate trailing or break-even stop. Ordering (SL vs TP1, TP1<TP2<TP3), positivity and tick
   * size are still enforced there — those are not entry-relative.
   */
  skipEntrySideChecks?: boolean;
  /** Maximum decimals accepted for a price, resolved from the anchor price when omitted. */
  maxDecimals?: number;
  /** LIMIT price may not sit further than this multiple away from the live mark (both ways). */
  maxLimitDeviationRatio?: number;
  minLimitDeviationRatio?: number;
}

export interface OrderGeometryResult {
  ok: boolean;
  violations: OrderSchemaViolation[];
  /** First violation message, ready for the API `error` field. */
  error: string | null;
  code: OrderSchemaCode | null;
  schemaVersion: string;
  resolved: {
    entryPrice: number;
    stopLoss: number | null;
    tp1: number | null;
    tp2: number | null;
    tp3: number | null;
    maxDecimals: number;
    minPriceStep: number;
    minNotionalUsd: number;
  };
}

const LABEL_FA: Record<string, string> = {
  entryPrice: 'قیمت ورود',
  limitPrice: 'قیمت لیمیت',
  stopLoss: 'حد ضرر (SL)',
  tp1: 'تارگت ۱ (TP1)',
  tp2: 'تارگت ۲ (TP2)',
  tp3: 'تارگت ۳ (TP3)',
};

function toFinite(raw: unknown): number | null {
  if (raw === undefined || raw === null) return null;
  const s = typeof raw === 'string' ? raw.trim() : raw;
  if (s === '') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : Number.NaN as unknown as number;
}

function isProvided(raw: unknown): boolean {
  if (raw === undefined || raw === null) return false;
  return typeof raw === 'string' ? raw.trim() !== '' : true;
}

/**
 * Significant decimal places of the text the caller sent (trailing zeros and exponent folded in),
 * mirroring the long-standing `countSignificantDecimals` helper so precision behaviour is unchanged.
 */
export function countDecimals(raw: string | number | undefined | null): number {
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s) return 0;
  const sci = s.match(/^(-?\d+(?:\.\d+)?)e(-?\d+)$/);
  if (sci) {
    const mant = sci[1]!.includes('.') ? sci[1]!.split('.')[1]!.replace(/0+$/, '').length : 0;
    const exp = parseInt(sci[2]!, 10);
    return Math.max(0, mant - exp);
  }
  if (!s.includes('.')) return 0;
  return s.split('.')[1]!.replace(/0+$/, '').length;
}

/** Decimals allowed for a price, from the anchor price magnitude and the instrument precision. */
export function resolveMaxPriceDecimals(anchorPrice: number, spec?: OrderGeometryOptions['spec']): number {
  const quotePrecision = Number(spec?.quotePrecision ?? 0) || 0;
  if (anchorPrice >= 1000) return Math.max(quotePrecision || 2, 4);
  if (anchorPrice >= 1) return Math.max(quotePrecision || 4, 6);
  return Math.max(quotePrecision || 6, 10);
}

export function resolveMinNotionalUsd(spec?: OrderGeometryOptions['spec']): number {
  const n = Number(spec?.minNotional ?? 0);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/**
 * The unified geometry/instrument schema. Returns every violation (not just the first) so a UI can
 * show field-level errors; `error`/`code` carry the first one for the HTTP response.
 */
export function validateOrderGeometry(input: OrderGeometryInput, opts: OrderGeometryOptions = {}): OrderGeometryResult {
  const violations: OrderSchemaViolation[] = [];
  const push = (field: OrderSchemaField, code: OrderSchemaCode, messageFa: string, detail?: Record<string, unknown>) =>
    violations.push({ field, code, messageFa, detail });

  const entry = toFinite(input.entryPrice);
  const anchor = Number.isFinite(entry as number) && (entry as number) > 0 ? (entry as number) : Number(input.livePrice ?? 0) || 0;
  const maxDecimals = opts.maxDecimals ?? resolveMaxPriceDecimals(anchor, opts.spec);
  const minPriceStep = Math.pow(10, -Math.max(0, maxDecimals));
  const minNotionalUsd = resolveMinNotionalUsd(opts.spec);

  const resolved = {
    entryPrice: anchor,
    stopLoss: null as number | null,
    tp1: null as number | null,
    tp2: null as number | null,
    tp3: null as number | null,
    maxDecimals,
    minPriceStep,
    minNotionalUsd,
  };

  if (input.marketType === 'SPOT' && input.direction === 'SHORT') {
    push(
      'direction',
      'SPOT_SHORT_FORBIDDEN',
      'در بازار اسپات امکان باز کردن پوزیشن Short مارجین وجود ندارد؛ فقط خرید (Buy / Long) یا بستن موجودی مجاز است.'
    );
  }

  if (!Number.isFinite(anchor) || anchor <= 0) {
    push('entryPrice', 'PRICE_NOT_POSITIVE', `قیمت مرجع ${input.orderType === 'LIMIT' ? 'لیمیت' : 'ورود'} باید عددی مثبت و معتبر باشد.`);
  }

  // LIMIT deviation guard: a queued price 100x away from the mark is a fat-finger, not a strategy.
  if (input.orderType === 'LIMIT' && anchor > 0) {
    const live = Number(input.livePrice ?? 0);
    if (Number.isFinite(live) && live > 0) {
      const ratio = anchor / live;
      const minRatio = opts.minLimitDeviationRatio ?? 0.1;
      const maxRatio = opts.maxLimitDeviationRatio ?? 10;
      if (ratio < minRatio || ratio > maxRatio) {
        push(
          'limitPrice',
          'LIMIT_PRICE_DEVIATION',
          `قیمت سفارش لیمیت (${anchor}) فاصله غیرمنطقی با قیمت فعلی بازار (${live}) دارد.`
        );
      }
    }
  }

  const priceFields: Array<{ field: OrderSchemaField; raw: unknown; value: number | null }> = [];
  const slRaw = isProvided(input.stopLoss) ? input.stopLoss : input.raw?.stopLoss;
  const tp1Raw = isProvided(input.tp1) ? input.tp1 : input.raw?.tp1;
  const slNum = toFinite(slRaw);
  const tp1Num = toFinite(tp1Raw);

  if (slNum === null || Number.isNaN(slNum as number)) {
    push('stopLoss', 'PRICE_NOT_FINITE', `وارد کردن حد ضرر (SL) معتبر و مثبت الزامی است.`);
  } else if ((slNum as number) <= 0) {
    push('stopLoss', 'PRICE_NOT_POSITIVE', `حد ضرر (SL) باید بزرگ‌تر از صفر باشد.`);
  } else {
    resolved.stopLoss = slNum as number;
    priceFields.push({ field: 'stopLoss', raw: input.raw?.stopLoss ?? slRaw, value: slNum });
  }

  if (tp1Num === null || Number.isNaN(tp1Num as number)) {
    push('tp1', 'PRICE_NOT_FINITE', `وارد کردن تارگت ۱ (TP1) معتبر و مثبت الزامی است.`);
  } else if ((tp1Num as number) <= 0) {
    push('tp1', 'PRICE_NOT_POSITIVE', `تارگت ۱ (TP1) باید بزرگ‌تر از صفر باشد.`);
  } else {
    resolved.tp1 = tp1Num as number;
    priceFields.push({ field: 'tp1', raw: input.raw?.tp1 ?? tp1Raw, value: tp1Num });
  }

  for (const [field, value, rawValue] of [
    ['tp2', input.tp2, input.raw?.tp2] as const,
    ['tp3', input.tp3, input.raw?.tp3] as const,
  ]) {
    if (!isProvided(value) && !isProvided(rawValue)) continue;
    const n = toFinite(value ?? rawValue);
    if (n === null || Number.isNaN(n as number) || (n as number) <= 0) {
      push(field, 'PRICE_NOT_POSITIVE', `مقدار ${LABEL_FA[field]} نامعتبر است.`);
      continue;
    }
    resolved[field] = n as number;
    priceFields.push({ field, raw: rawValue ?? value, value: n });
  }

  // Tick size / decimal precision, judged on the text the caller actually sent.
  for (const pf of priceFields) {
    const raw = String(pf.raw ?? '');
    if (countDecimals(raw) > maxDecimals || (pf.value as number) < minPriceStep) {
      push(
        pf.field,
        'TICK_SIZE',
        `دقت اعشار ${LABEL_FA[pf.field] ?? pf.field} (${raw}) از حداقل تیک مجاز نماد ${input.symbol} (حداکثر ${maxDecimals} رقم اعشار) بیشتر یا غیرمنطقی است.`
      );
    }
  }

  const sl0 = resolved.stopLoss;
  const tp10 = resolved.tp1;
  // SL must never cross TP1 — independent of entry, so it also applies to trailing stops.
  if (sl0 !== null && tp10 !== null) {
    if (input.direction === 'LONG' && sl0 >= tp10) {
      push('stopLoss', 'SL_CROSSES_TP1', 'در پوزیشن LONG، حد ضرر (SL) باید کمتر از تارگت ۱ (TP1) باشد.');
    }
    if (input.direction === 'SHORT' && sl0 <= tp10) {
      push('stopLoss', 'SL_CROSSES_TP1', 'در پوزیشن SHORT، حد ضرر (SL) باید بیشتر از تارگت ۱ (TP1) باشد.');
    }
  }

  if (anchor > 0) {
    const sl = resolved.stopLoss;
    const tp1 = resolved.tp1;
    if (sl !== null && !opts.skipEntrySideChecks) {
      if (input.direction === 'LONG' && sl >= anchor) {
        push('stopLoss', 'SL_ON_WRONG_SIDE', `در سفارش LONG باید حد ضرر کمتر از قیمت ${input.orderType === 'LIMIT' ? 'لیمیت' : 'ورود'} (${anchor}) باشد.`);
      }
      if (input.direction === 'SHORT' && sl <= anchor) {
        push('stopLoss', 'SL_ON_WRONG_SIDE', `در سفارش SHORT باید حد ضرر بیشتر از قیمت ${input.orderType === 'LIMIT' ? 'لیمیت' : 'ورود'} (${anchor}) باشد.`);
      }
    }
    if (tp1 !== null && !opts.skipEntrySideChecks) {
      if (input.direction === 'LONG' && tp1 <= anchor) {
        push('tp1', 'TP1_ON_WRONG_SIDE', `در سفارش LONG باید TP1 بیشتر از قیمت ${input.orderType === 'LIMIT' ? 'لیمیت' : 'ورود'} (${anchor}) باشد.`);
      }
      if (input.direction === 'SHORT' && tp1 >= anchor) {
        push('tp1', 'TP1_ON_WRONG_SIDE', `در سفارش SHORT باید TP1 کمتر از قیمت ${input.orderType === 'LIMIT' ? 'لیمیت' : 'ورود'} (${anchor}) باشد.`);
      }
    }
    // Staged targets must stay monotonic in the trade direction — LONG: TP1<TP2<TP3.
    let prev = tp1;
    for (const field of ['tp2', 'tp3'] as const) {
      const n = resolved[field];
      if (n === null || prev === null) continue;
      if (input.direction === 'LONG' && n <= prev) {
        push(
          field,
          'TP_ORDERING',
          opts.skipEntrySideChecks
            ? `در LONG مقدار ${LABEL_FA[field]} باید بالاتر از تارگت قبلی (${prev}) باشد.`
            : `در LONG مقدار ${LABEL_FA[field]} باید بالاتر از قیمت ورود و تارگت قبلی (${prev}) باشد.`
        );
      }
      if (input.direction === 'SHORT' && n >= prev) {
        push(
          field,
          'TP_ORDERING',
          opts.skipEntrySideChecks
            ? `در SHORT مقدار ${LABEL_FA[field]} باید پایین‌تر از تارگت قبلی (${prev}) باشد.`
            : `در SHORT مقدار ${LABEL_FA[field]} باید پایین‌تر از قیمت ورود و تارگت قبلی (${prev}) باشد.`
        );
      }
      prev = n;
    }
  }

  // Minimum notional: quantity x price (or the margin the caller declared) must clear the exchange floor.
  if (minNotionalUsd > 0 && anchor > 0) {
    const qty = toFinite(input.quantity);
    const notional = qty !== null && Number.isFinite(qty as number) && (qty as number) > 0 ? (qty as number) * anchor : Number.NaN;
    if (Number.isFinite(notional) && notional < minNotionalUsd) {
      push(
        'notional',
        'MIN_NOTIONAL',
        `حداقل ارزش سفارش برای نماد ${input.symbol} برابر ${minNotionalUsd} است؛ سفارش شما ${Number(notional.toFixed(6))} است.`
      );
    }
  }

  return {
    ok: violations.length === 0,
    violations,
    error: violations[0]?.messageFa ?? null,
    code: violations[0]?.code ?? null,
    schemaVersion: ORDER_SCHEMA_VERSION,
    resolved,
  };
}

export interface SymbolTradabilityInput {
  symbol: string;
  marketType: MarketType;
  /** True when the symbol was found in a real exchange universe (not synthesised by the simulator). */
  foundInMarketUniverse: boolean;
  /** True when the symbol is one of the platform's known major/liquid coins. */
  isMajorCoin?: boolean;
  /** Price the trading adapter returned — a paper simulator can price invented symbols. */
  adapterPrice?: number;
}

export interface SymbolTradabilityResult {
  ok: boolean;
  code: OrderSchemaCode | null;
  error: string | null;
  /** Recorded so the API/UI can show *why* a symbol was accepted or refused. */
  evidence: {
    foundInMarketUniverse: boolean;
    isMajorCoin: boolean;
    adapterPrice: number;
    adapterPriceOnly: boolean;
  };
}

/**
 * PT-12: a symbol is tradable only when it exists in a real market universe (or is a known major
 * coin). `adapterPrice > 0` alone is NOT sufficient: in PAPER the simulator answers any string,
 * which is exactly how `NOTAREALCOINUSDT` used to be queued as a pending order.
 */
export function resolveSymbolTradability(input: SymbolTradabilityInput): SymbolTradabilityResult {
  const adapterPrice = Number(input.adapterPrice ?? 0);
  const found = Boolean(input.foundInMarketUniverse);
  const major = Boolean(input.isMajorCoin);
  const evidence = {
    foundInMarketUniverse: found,
    isMajorCoin: major,
    adapterPrice: Number.isFinite(adapterPrice) ? adapterPrice : 0,
    adapterPriceOnly: !found && !major && Number.isFinite(adapterPrice) && adapterPrice > 0,
  };
  if (found || major) return { ok: true, code: null, error: null, evidence };
  return {
    ok: false,
    code: 'SYMBOL_NOT_TRADABLE',
    error: `نماد معاملاتی ${input.symbol} در فهرست بازارهای معتبر ${input.marketType === 'SPOT' ? 'اسپات' : 'فیوچرز'} وجود ندارد و قابل معامله نیست.`,
    evidence,
  };
}

export interface PendingOrderAtFillInput {
  id: string;
  symbol: string;
  direction: 'LONG' | 'SHORT';
  orderType?: string | null;
  marketType?: MarketType | null;
  price: string | number;
  stopLoss: string | number | null;
  tp1: string | number | null;
  tp2?: string | number | null;
  tp3?: string | number | null;
  quantity?: string | number | null;
  leverage?: number | null;
  marginPct?: number | null;
}

export interface PendingFillRevalidation {
  ok: boolean;
  code: OrderSchemaCode | null;
  /** Persian reason recorded in the audit log and shown to the user. */
  reasonFa: string | null;
  schemaVersion: string;
  livePrice: number;
  targetPrice: number;
  violations: OrderSchemaViolation[];
}

/**
 * PT-12 queue->fill gate. Runs the SAME schema that gated the order at queue time, against the
 * stored values and the live mark, immediately before the pending order is allowed to fill.
 *
 * Two extra staleness guards exist only here, because they can only be evaluated against a live
 * market: a LONG whose mark has already fallen to/below its stop would open instantly stopped out,
 * and one whose mark has already risen to/above TP1 would open beyond its own target. Filling
 * either would bypass the risk the user configured, so the order is cancelled with a code instead.
 */
export function revalidatePendingOrderAtFill(
  po: PendingOrderAtFillInput,
  livePrice: number,
  opts: OrderGeometryOptions = {}
): PendingFillRevalidation {
  const target = Number(po.price);
  const live = Number(livePrice);
  const base = {
    schemaVersion: ORDER_SCHEMA_VERSION,
    livePrice: Number.isFinite(live) ? live : 0,
    targetPrice: Number.isFinite(target) ? target : 0,
  };

  if (!Number.isFinite(target) || target <= 0 || !Number.isFinite(live) || live <= 0) {
    return {
      ...base,
      ok: false,
      code: 'PRICE_NOT_FINITE',
      reasonFa: 'قیمت سفارش یا قیمت لحظه‌ای بازار معتبر نیست؛ سفارش لغو شد.',
      violations: [],
    };
  }

  const geometry = validateOrderGeometry(
    {
      symbol: po.symbol,
      direction: po.direction,
      orderType: 'LIMIT',
      marketType: (po.marketType === 'SPOT' ? 'SPOT' : 'FUTURES') as MarketType,
      entryPrice: target,
      stopLoss: po.stopLoss,
      tp1: po.tp1,
      tp2: po.tp2 ?? null,
      tp3: po.tp3 ?? null,
      quantity: po.quantity ?? null,
      leverage: po.leverage ?? null,
      marginPct: po.marginPct ?? null,
      livePrice: live,
    },
    // At fill time the LIMIT deviation guard is informational: the market moved, that is expected.
    { ...opts, maxLimitDeviationRatio: Number.POSITIVE_INFINITY, minLimitDeviationRatio: 0 }
  );

  if (!geometry.ok) {
    const deviationOnly = geometry.violations.every((v) => v.code === 'LIMIT_PRICE_DEVIATION');
    return {
      ...base,
      ok: deviationOnly,
      code: deviationOnly ? null : geometry.code,
      reasonFa: deviationOnly ? null : `سفارش در لحظه فعال شدن بازاعتبارسنجی و رد شد: ${geometry.error}`,
      violations: geometry.violations.filter((v) => v.code !== 'LIMIT_PRICE_DEVIATION'),
    };
  }

  const sl = geometry.resolved.stopLoss;
  const tp1 = geometry.resolved.tp1;
  if (po.direction === 'LONG') {
    if (sl !== null && live <= sl) {
      return {
        ...base,
        ok: false,
        code: 'STALE_PRICE_BEYOND_STOP',
        reasonFa: `قیمت لحظه‌ای (${live}) به حد ضرر سفارش (${sl}) رسیده یا از آن گذشته است؛ ورود در این نقطه یعنی پوزیشن از همان ابتدا استاپ‌شده. سفارش لغو شد.`,
        violations: [],
      };
    }
    if (tp1 !== null && live >= tp1) {
      return {
        ...base,
        ok: false,
        code: 'STALE_PRICE_BEYOND_TARGET',
        reasonFa: `قیمت لحظه‌ای (${live}) از تارگت ۱ سفارش (${tp1}) عبور کرده است؛ ورود در این نقطه ریسک/ریوارد تنظیم‌شده را نقض می‌کند. سفارش لغو شد.`,
        violations: [],
      };
    }
  } else {
    if (sl !== null && live >= sl) {
      return {
        ...base,
        ok: false,
        code: 'STALE_PRICE_BEYOND_STOP',
        reasonFa: `قیمت لحظه‌ای (${live}) به حد ضرر سفارش (${sl}) رسیده یا از آن گذشته است؛ ورود در این نقطه یعنی پوزیشن از همان ابتدا استاپ‌شده. سفارش لغو شد.`,
        violations: [],
      };
    }
    if (tp1 !== null && live <= tp1) {
      return {
        ...base,
        ok: false,
        code: 'STALE_PRICE_BEYOND_TARGET',
        reasonFa: `قیمت لحظه‌ای (${live}) از تارگت ۱ سفارش (${tp1}) عبور کرده است؛ ورود در این نقطه ریسک/ریوارد تنظیم‌شده را نقض می‌کند. سفارش لغو شد.`,
        violations: [],
      };
    }
  }

  return { ...base, ok: true, code: null, reasonFa: null, violations: [] };
}
