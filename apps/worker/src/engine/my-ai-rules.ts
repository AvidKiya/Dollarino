/**
 * PT-05: single source of truth for the personal-AI (MY_AI) rule contract.
 *
 * This module is deliberately dependency-free (types from @dollarino/core only) so that BOTH the
 * HTTP routes (`routes/my-ai.ts`) and the engine layer (`engine/exclusive-engine.ts`,
 * `engine/bot-do.ts`) can share one definition of "what the user actually asked for" without
 * creating an import cycle. Readiness/activation gating lives in `./my-ai-readiness.ts`.
 */
import type { Timeframe } from '@dollarino/core';

export type MyAiRiskMode = 'PERCENT' | 'ATR';

export interface TrainedAIRules {
  style: 'SCALP' | 'SWING' | 'TREND' | 'HYBRID';
  timeframe: Timeframe;
  directionMode: 'BOTH' | 'LONG_ONLY' | 'SHORT_ONLY';
  symbols: string[];
  indicators: string[];
  rsiOversold: number;
  rsiOverbought: number;
  emaFast: number;
  emaSlow: number;
  riskMode: MyAiRiskMode;
  stopLossPct: number;
  takeProfitPct: number;
  slAtrMult: number;
  tp1ClosePct: number;
  tp2ClosePct: number;
  tp3ClosePct: number;
  maxLeverage: number;
  riskNotes: string[];
  needsClarification?: boolean;
  clarificationQuestion?: string | null;
  ambiguityCode?: 'CONFLICTING_DIRECTION' | 'AMBIGUOUS_DIRECTION' | 'NEGATED_DIRECTION_ONLY' | 'UNRECOGNIZED_INSTRUCTION' | null;
}

export const DEFAULT_TRAINED_RULES: TrainedAIRules = {
  style: 'TREND',
  timeframe: '15m',
  directionMode: 'BOTH',
  symbols: ['BTCUSDT', 'ETHUSDT', 'SOLUSDT'],
  indicators: ['EMA_CROSS', 'RSI'],
  rsiOversold: 35,
  rsiOverbought: 65,
  emaFast: 9,
  emaSlow: 21,
  riskMode: 'PERCENT',
  stopLossPct: 1.8,
  takeProfitPct: 4.5,
  slAtrMult: 1.8,
  tp1ClosePct: 50,
  tp2ClosePct: 30,
  tp3ClosePct: 20,
  maxLeverage: 5,
  riskNotes: [],
  needsClarification: false,
  clarificationQuestion: null,
  ambiguityCode: null,
};

export function normalizeTpCloseSplits(tp1?: unknown, tp2?: unknown, tp3?: unknown): [number, number, number] {
  const a = Number(tp1);
  const b = Number(tp2);
  const c = Number(tp3);
  if (
    Number.isFinite(a) &&
    Number.isFinite(b) &&
    Number.isFinite(c) &&
    a >= 10 &&
    b >= 0 &&
    c >= 0 &&
    Math.abs(a + b + c - 100) <= 0.1
  ) {
    return [Math.round(a), Math.round(b), Math.round(100 - Math.round(a) - Math.round(b))];
  }
  return [50, 30, 20];
}

export function parseRulesJson(raw: string | null | undefined): TrainedAIRules {
  if (!raw) return { ...DEFAULT_TRAINED_RULES };
  try {
    const parsed = JSON.parse(raw) as Partial<TrainedAIRules>;
    const [tp1ClosePct, tp2ClosePct, tp3ClosePct] = normalizeTpCloseSplits(
      parsed.tp1ClosePct,
      parsed.tp2ClosePct,
      parsed.tp3ClosePct
    );
    const riskMode: MyAiRiskMode = parsed.riskMode === 'ATR' ? 'ATR' : 'PERCENT';
    const slAtrMult =
      typeof parsed.slAtrMult === 'number' && Number.isFinite(parsed.slAtrMult)
        ? Math.max(0.5, Math.min(6, parsed.slAtrMult))
        : DEFAULT_TRAINED_RULES.slAtrMult;
    return {
      ...DEFAULT_TRAINED_RULES,
      ...parsed,
      riskMode,
      slAtrMult,
      tp1ClosePct,
      tp2ClosePct,
      tp3ClosePct,
      symbols: Array.isArray(parsed.symbols) && parsed.symbols.length ? parsed.symbols : DEFAULT_TRAINED_RULES.symbols,
      indicators: Array.isArray(parsed.indicators) && parsed.indicators.length ? parsed.indicators : DEFAULT_TRAINED_RULES.indicators,
      riskNotes: Array.isArray(parsed.riskNotes) ? parsed.riskNotes : [],
      needsClarification: Boolean(parsed.needsClarification),
      clarificationQuestion: typeof parsed.clarificationQuestion === 'string' ? parsed.clarificationQuestion : null,
      ambiguityCode: parsed.ambiguityCode ?? null,
    };
  } catch {
    return { ...DEFAULT_TRAINED_RULES };
  }
}

export function normalizeMyAiText(input: string): string {
  const persian = '۰۱۲۳۴۵۶۷۸۹';
  const arabic = '٠١٢٣٤٥٦٧٨٩';
  return String(input || '')
    .replace(/[۰-۹]/g, (d) => String(persian.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(arabic.indexOf(d)))
    .replace(/[يیى]/g, 'ی')
    .replace(/[كک]/g, 'ک')
    .replace(/ة/g, 'ه')
    .replace(/[أإ]/g, 'ا')
    .replace(/ؤ/g, 'و')
    .replace(/[\u064b-\u065f\u0670]/g, '')
    .replace(/[\u200c\u200d\u200e\u200f]/g, ' ')
    .replace(/٪/g, '%')
    .replace(/٫/g, '.')
    .replace(/،/g, ',')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

export function buildMyAiStructuredSummary(rules: TrainedAIRules, estimatedAtrPct?: number | null) {
  const dirLabelFa =
    rules.directionMode === 'LONG_ONLY'
      ? 'فقط خرید (LONG_ONLY)'
      : rules.directionMode === 'SHORT_ONLY'
        ? 'فقط فروش (SHORT_ONLY)'
        : 'دوطرفه (BOTH)';
  const riskMode: MyAiRiskMode = rules.riskMode === 'ATR' ? 'ATR' : 'PERCENT';
  const [c1, c2, c3] = normalizeTpCloseSplits(rules.tp1ClosePct, rules.tp2ClosePct, rules.tp3ClosePct);
  const slMult = Math.max(0.5, Math.min(6, Number(rules.slAtrMult || 1.8)));
  const atrEstPct =
    typeof estimatedAtrPct === 'number' && Number.isFinite(estimatedAtrPct) && estimatedAtrPct > 0
      ? Number(estimatedAtrPct.toFixed(3))
      : null;
  const estAtrSlPct = atrEstPct !== null ? Number((atrEstPct * slMult).toFixed(2)) : null;

  const isSingleTp = c2 === 0 && c3 === 0;
  const tp1Pct = Number(rules.takeProfitPct.toFixed(2));
  const tp2Pct = isSingleTp ? tp1Pct : Number((tp1Pct * 1.5).toFixed(2));
  const tp3Pct = isSingleTp ? tp1Pct : Number((tp1Pct * 2.0).toFixed(2));

  const rr = Math.max(1.2, rules.takeProfitPct / Math.max(0.4, rules.stopLossPct));
  const tp1R = Number(Math.max(1.0, rr * 0.5).toFixed(2));
  const tp2R = Number(Math.max(tp1R + 0.5, rr * 0.85).toFixed(2));
  const tp3R = Number(Math.max(tp2R + 0.5, rr * 1.2).toFixed(2));

  const tpTargets =
    riskMode === 'PERCENT'
      ? [
          {
            target: 'TP1' as const,
            pct: tp1Pct,
            rMult: Number((tp1Pct / Math.max(0.3, rules.stopLossPct)).toFixed(2)),
            closePct: c1,
            meaningFa: isSingleTp ? 'خروج کامل ۱۰۰٪ در هدف اصلی' : 'هدف اولیه + فعال‌سازی ریسک‌فری',
          },
          ...(!isSingleTp
            ? [
                {
                  target: 'TP2' as const,
                  pct: tp2Pct,
                  rMult: Number((tp2Pct / Math.max(0.3, rules.stopLossPct)).toFixed(2)),
                  closePct: c2,
                  meaningFa: 'هدف میانی + انتقال استاپ به TP1',
                },
                {
                  target: 'TP3' as const,
                  pct: tp3Pct,
                  rMult: Number((tp3Pct / Math.max(0.3, rules.stopLossPct)).toFixed(2)),
                  closePct: c3,
                  meaningFa: 'بستن باقی‌مانده پوزیشن',
                },
              ]
            : []),
        ]
      : [
          {
            target: 'TP1' as const,
            pct: atrEstPct !== null ? Number((atrEstPct * slMult * tp1R).toFixed(2)) : null,
            rMult: tp1R,
            closePct: c1,
            meaningFa: isSingleTp ? 'خروج کامل ۱۰۰٪ (متغیر با ATR)' : 'هدف اولیه + ریسک‌فری (متغیر با ATR)',
          },
          ...(!isSingleTp
            ? [
                {
                  target: 'TP2' as const,
                  pct: atrEstPct !== null ? Number((atrEstPct * slMult * tp2R).toFixed(2)) : null,
                  rMult: tp2R,
                  closePct: c2,
                  meaningFa: 'هدف میانی (متغیر با ATR)',
                },
                {
                  target: 'TP3' as const,
                  pct: atrEstPct !== null ? Number((atrEstPct * slMult * tp3R).toFixed(2)) : null,
                  rMult: tp3R,
                  closePct: c3,
                  meaningFa: 'هدف نهایی (متغیر با ATR)',
                },
              ]
            : []),
        ];

  const stopLossSummaryFa =
    riskMode === 'PERCENT'
      ? `دقیقاً ${rules.stopLossPct}% از قیمت ورود (≈ ${(rules.stopLossPct * rules.maxLeverage).toFixed(1)}% مارجین در ${rules.maxLeverage}x)`
      : `ضریب ${slMult}× ATR (متغیر با نوسان${estAtrSlPct !== null ? `؛ در بازار فعلی حدود ${estAtrSlPct}%` : '؛ درصد ثابت نیست'})`;

  return {
    style: rules.style,
    timeframe: rules.timeframe,
    directionMode: rules.directionMode,
    directionLabelFa: dirLabelFa,
    riskMode,
    riskModeLabelFa: riskMode === 'PERCENT' ? 'درصد ثابت از قیمت ورود (PERCENT)' : 'ضریب نوسان بازار (ATR)',
    slAtrMult: slMult,
    estimatedAtrPct: atrEstPct,
    estimatedAtrSlPct: estAtrSlPct,
    stopLossSummaryFa,
    tpClosePcts: [c1, c2, c3] as [number, number, number],
    tpTargets,
    symbols: rules.symbols,
    indicators: rules.indicators,
    ema: `${rules.emaFast}/${rules.emaSlow}`,
    rsi: `${rules.rsiOversold}/${rules.rsiOverbought}`,
    stopLossPct: rules.stopLossPct,
    takeProfitPct: rules.takeProfitPct,
    maxLeverage: rules.maxLeverage,
  };
}

export function parseDirectionIntent(txt: string): {
  mode: 'LONG_ONLY' | 'SHORT_ONLY' | 'BOTH' | null;
  conflict: boolean;
  negatedExclusivity: boolean;
  ambiguousDirectionMention: boolean;
} {
  // Mask negated exclusivity phrases ("فقط معاملات لانگ باز نکن", "نه فقط لانگ", "not long only")
  const negLongExclRe =
    /(?:(?<![\p{L}\p{N}_])نه\s+(?:فقط|تنها|صرفا)(?:\s+[\p{L}\p{N}_]+){0,4}\s+(?:لانگ|خرید|صعودی|long)(?![\p{L}\p{N}_])|(?<![\p{L}\p{N}_])(?:فقط|تنها|صرفا)(?:\s+[\p{L}\p{N}_]+){0,5}\s+(?:لانگ|خرید|صعودی|long)(?:\s+[\p{L}\p{N}_]+){0,2}\s+(?:نگیر|نزن|باز\s*نکن|نکن|نباش[هد]?|ندار(?:د|م)?|نه)(?![\p{L}\p{N}_])|(?<![\p{L}\p{N}_])(?:not|never|don'?t(?:\s+(?:do|open|trade|take))?)\s+(?:only\s+)?(?:long|buy)\s*(?:only)?(?![\p{L}\p{N}_]))/giu;
  const negShortExclRe =
    /(?:(?<![\p{L}\p{N}_])نه\s+(?:فقط|تنها|صرفا)(?:\s+[\p{L}\p{N}_]+){0,4}\s+(?:شورت|فروش|نزولی|short)(?![\p{L}\p{N}_])|(?<![\p{L}\p{N}_])(?:فقط|تنها|صرفا)(?:\s+[\p{L}\p{N}_]+){0,5}\s+(?:شورت|فروش|نزولی|short)(?:\s+[\p{L}\p{N}_]+){0,2}\s+(?:نگیر|نزن|باز\s*نکن|نکن|نباش[هد]?|ندار(?:د|م)?|نه)(?![\p{L}\p{N}_])|(?<![\p{L}\p{N}_])(?:not|never|don'?t(?:\s+(?:do|open|trade|take))?)\s+(?:only\s+)?(?:short|sell)\s*(?:only)?(?![\p{L}\p{N}_]))/giu;

  const hasNegatedExclusivity = negLongExclRe.test(txt) || negShortExclRe.test(txt);
  const masked = txt.replace(negLongExclRe, ' ').replace(negShortExclRe, ' ');

  const bothForbidden =
    /(?<![\p{L}\p{N}_])(?:نه\s+لانگ(?:\s+و)?\s+نه\s+شورت|نه\s+خرید(?:\s+و)?\s+نه\s+فروش|(?:دو\s*طرفه|هر\s*دو\s*(?:جهت|سمت)|هم\s*لانگ(?:\s+و)?\s*هم\s*شورت)(?:\s+[\p{L}\p{N}_]+){0,3}\s+(?:نگیر|نزن|باز\s*نکن|ممنوع|نباش[هد]?)|no\s+long(?:\s+and)?\s+no\s+short|neither\s+long\s+nor\s+short)(?![\p{L}\p{N}_])/iu.test(
      masked
    );

  const hasExplicitBoth =
    !bothForbidden &&
    /(?<![\p{L}\p{N}_])(?:دو\s*طرفه|هر\s*دو\s*(?:جهت|سمت|طرف)|هم\s*لانگ(?:\s+و)?\s*هم\s*شورت|هم\s*خرید(?:\s+و)?\s*هم\s*فروش|لانگ\s*و\s*شورت\s*هر\s*دو|both\s*(?:directions?|sides?)?|long\s*(?:and|&|\+)\s*short)(?![\p{L}\p{N}_])/iu.test(
      masked
    );

  const wantLongOnly =
    /(?<![\p{L}\p{N}_])(?:فقط|تنها|صرفا|منحصرا)(?:\s+[\p{L}\p{N}_/\-]+){0,7}\s+(?:لانگ|خرید|صعودی|long)(?![\p{L}\p{N}_])/iu.test(masked) ||
    /(?<![\p{L}\p{N}_])(?:لانگ|خرید|صعودی)\s+(?:فقط|تنها|صرفا)(?![\p{L}\p{N}_])/iu.test(masked) ||
    /(?<![\p{L}\p{N}_])(?:شورت|فروش|نزولی|short)(?:\s+[\p{L}\p{N}_/\-]+){0,4}\s+(?:نگیر|نزن|باز\s*نکن|ندار(?:د|م)?|ممنوع|نباش[هد]?|حذف)(?![\p{L}\p{N}_])/iu.test(
      masked
    ) ||
    /(?<![\p{L}\p{N}_])(?:بدون|بی|نه|هیچ|ممنوعیت)\s+(?:معاملات\s+)?(?:شورت|فروش|short)(?![\p{L}\p{N}_])/iu.test(masked) ||
    /(?<![\p{L}\p{N}_])(?:only\s+(?:[\p{L}\p{N}_/\-]+\s+){0,3}(?:long|buy)|(?:long|buy)[\s-]+only|(?:no|never|avoid|disable|don'?t\s+(?:open|take|trade)\s+)(?:shorts?|selling))(?![\p{L}\p{N}_])/iu.test(
      masked
    );

  const wantShortOnly =
    /(?<![\p{L}\p{N}_])(?:فقط|تنها|صرفا|منحصرا)(?:\s+[\p{L}\p{N}_/\-]+){0,7}\s+(?:شورت|فروش|نزولی|short)(?![\p{L}\p{N}_])/iu.test(masked) ||
    /(?<![\p{L}\p{N}_])(?:شورت|فروش|نزولی)\s+(?:فقط|تنها|صرفا)(?![\p{L}\p{N}_])/iu.test(masked) ||
    /(?<![\p{L}\p{N}_])(?:لانگ|خرید|صعودی|long)(?:\s+[\p{L}\p{N}_/\-]+){0,4}\s+(?:نگیر|نزن|باز\s*نکن|ندار(?:د|م)?|ممنوع|نباش[هد]?|حذف)(?![\p{L}\p{N}_])/iu.test(
      masked
    ) ||
    /(?<![\p{L}\p{N}_])(?:بدون|بی|نه|هیچ|ممنوعیت)\s+(?:معاملات\s+)?(?:لانگ|خرید|long)(?![\p{L}\p{N}_])/iu.test(masked) ||
    /(?<![\p{L}\p{N}_])(?:only\s+(?:[\p{L}\p{N}_/\-]+\s+){0,3}(?:short|sell)|(?:short|sell)[\s-]+only|(?:no|never|avoid|disable|don'?t\s+(?:open|take|trade)\s+)(?:longs?|buying))(?![\p{L}\p{N}_])/iu.test(
      masked
    );

  if (bothForbidden || (wantLongOnly && wantShortOnly) || (hasExplicitBoth && (wantLongOnly || wantShortOnly))) {
    return { mode: null, conflict: true, negatedExclusivity: hasNegatedExclusivity, ambiguousDirectionMention: false };
  }
  if (hasNegatedExclusivity && !wantLongOnly && !wantShortOnly && !hasExplicitBoth) {
    return { mode: null, conflict: false, negatedExclusivity: true, ambiguousDirectionMention: true };
  }
  if (wantLongOnly) {
    return { mode: 'LONG_ONLY', conflict: false, negatedExclusivity: false, ambiguousDirectionMention: false };
  }
  if (wantShortOnly) {
    return { mode: 'SHORT_ONLY', conflict: false, negatedExclusivity: false, ambiguousDirectionMention: false };
  }
  if (hasExplicitBoth) {
    return { mode: 'BOTH', conflict: false, negatedExclusivity: false, ambiguousDirectionMention: false };
  }

  const mentionsDirectionWords = /(?<![\p{L}\p{N}_])(?:جهت|سمت|لانگ|شورت|long|short|direction)(?![\p{L}\p{N}_])/iu.test(masked);
  return {
    mode: null,
    conflict: false,
    negatedExclusivity: false,
    ambiguousDirectionMention: mentionsDirectionWords,
  };
}
