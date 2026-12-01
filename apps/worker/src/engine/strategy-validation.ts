/**
 * PT-07 — Custom strategy validation lifecycle (single source of truth).
 *
 * Before this module, a saved custom strategy was tradeable the instant it was inserted:
 * `POST /strategies/:id/activate` flipped `strategy_key='custom_pine'` + the STRATEGY engine on
 * without ever running the evaluator, and the executor only skipped signals when
 * `evalRes.valid === false`. A strategy with an undefined identifier therefore produced no
 * signals but still *looked* armed, and any later code edit silently invalidated nothing.
 *
 * The lifecycle is now persisted per strategy (migration 0060):
 *   DRAFT      -> saved, never validated (default)
 *   VALIDATED  -> evaluated against real closed candles, `valid === true`, no errors
 *   INVALID    -> evaluated and rejected; the evaluator produced errors (e.g. undefined identifier)
 *   ACTIVE     -> VALIDATED and currently armed for autonomous execution
 *
 * `validated_code_hash` binds the verdict to the exact source text. Editing the code leaves the
 * old hash behind, so the stored verdict no longer applies and the strategy must be re-validated
 * before it can trade again. This is the "candidate revalidation" requirement from Stage A.
 */
import { evaluateCustomStrategy, type Candle, type CustomStrategyLanguage, type Timeframe } from '@dollarino/core';
import type { D1Database } from '@cloudflare/workers-types';
import { sha256Hex } from '../crypto.js';
import { fetchPublicKlinesWithQuality } from '../exchanges/paper.js';

/**
 * Bumped whenever the *identity* of a verdict changes, not only its diagnostics.
 * 1.1.0-qa007-pt07: the persisted verdict is now bound to a semantic FINGERPRINT
 * (code + language + effective timeframe + validator version) instead of the bare code text, so a
 * verdict produced by one interpreter can never be consumed by another. Every verdict stored under
 * an older version is therefore stale by construction and must be re-validated.
 */
export const STRATEGY_VALIDATOR_VERSION = '1.1.0-qa007-pt07';

/** Identity of the fingerprint scheme; stored inside every report. */
export const STRATEGY_FINGERPRINT_SCHEMA = 'pt07-fp-2';

export type StrategyValidationStatus = 'DRAFT' | 'VALIDATED' | 'INVALID' | 'ACTIVE';

export type StrategyGateBlockedCode =
  | 'STRATEGY_NOT_FOUND'
  | 'STRATEGY_NOT_VALIDATED'
  | 'STRATEGY_CODE_CHANGED'
  | 'STRATEGY_LANGUAGE_CHANGED'
  | 'STRATEGY_TIMEFRAME_CHANGED'
  | 'STRATEGY_VALIDATOR_UPGRADED'
  | 'STRATEGY_VERDICT_STALE'
  | 'STRATEGY_INVALID'
  | 'STRATEGY_VALIDATION_UNAVAILABLE';

/** QA007/PT-07: which semantic component invalidated a stored verdict. */
export type StrategyStaleReason =
  | 'NONE'
  | 'CODE'
  | 'LANGUAGE'
  | 'TIMEFRAME'
  | 'VALIDATOR_VERSION'
  | 'REPORT_MISSING'
  | 'REPORT_INCONSISTENT';

export interface UserStrategyValidationRow {
  id: string;
  user_id: string;
  name: string;
  language: CustomStrategyLanguage;
  code: string;
  timeframe: string;
  is_active?: number | null;
  validation_status?: string | null;
  validated_code_hash?: string | null;
  validation_report_json?: string | null;
  validated_at?: string | null;
  validation_engine_version?: string | null;
  /** QA007/PT-07 (migration 0061): interpreter the stored verdict was produced by. */
  validated_language?: string | null;
  /** QA007/PT-07 (migration 0061): effective timeframe the stored verdict was produced for. */
  validated_timeframe?: string | null;
}

export interface StrategyValidationReport {
  valid: boolean;
  status: StrategyValidationStatus;
  validatorVersion: string;
  /** Hash of the code text alone — kept for diagnostics and diffing. */
  codeHash: string;
  /** QA007/PT-07: hash of the whole semantic identity this verdict was produced for. */
  codeFingerprint: string;
  /** QA007/PT-07: exactly what went into `codeFingerprint`, so a stale verdict can be explained. */
  fingerprintInputs: {
    schema: string;
    language: CustomStrategyLanguage;
    timeframe: string;
    validatorVersion: string;
  };
  language: CustomStrategyLanguage;
  timeframe: string;
  symbol: string;
  candleCount: number;
  errors: string[];
  warnings: string[];
  diagnostics: Array<{
    severity: 'error' | 'warning';
    line: number | null;
    column: number | null;
    message: string;
    code: string;
  }>;
  signalCount: number;
  dataQuality?: {
    source: string;
    receivedCount: number;
    validCount: number;
    repairedCount: number;
    droppedCount: number;
    duplicateCount: number;
    lastCandleOpen: boolean;
  } | null;
  checkedAt: string;
}

export interface StrategyGateResult {
  ok: boolean;
  code: StrategyGateBlockedCode | null;
  /** Persian, user-facing reason — mirrors the pattern used by `describeMyAiBlocked`. */
  reasonFa: string;
  strategyId: string | null;
  status: StrategyValidationStatus;
  codeHash: string;
  validatedCodeHash: string | null;
  hashMatches: boolean;
  /** QA007/PT-07: semantic identity of the row as it stands right now. */
  codeFingerprint: string;
  /** QA007/PT-07: identity the stored verdict was produced for (`validated_code_hash` column). */
  validatedFingerprint: string | null;
  fingerprintMatches: boolean;
  /** QA007/PT-07: why the stored verdict no longer applies ('NONE' when it does). */
  staleReason: StrategyStaleReason;
  report: StrategyValidationReport | null;
}

const REASON_FA: Record<StrategyGateBlockedCode, string> = {
  STRATEGY_NOT_FOUND: 'استراتژی سفارشی پیدا نشد.',
  STRATEGY_NOT_VALIDATED: 'این استراتژی هنوز اعتبارسنجی نشده است. ابتدا «اعتبارسنجی کد» را بزنید تا خطاها مشخص شوند.',
  STRATEGY_CODE_CHANGED: 'کد استراتژی پس از اعتبارسنجی تغییر کرده است. برای معامله مجدد باید دوباره اعتبارسنجی شود.',
  STRATEGY_LANGUAGE_CHANGED: 'زبان اجرای استراتژی پس از اعتبارسنجی تغییر کرده است. اعتبار قبلی مربوط به مفسر دیگری بود و باطل شد؛ دوباره اعتبارسنجی کنید.',
  STRATEGY_TIMEFRAME_CHANGED: 'تایم‌فریم مؤثر استراتژی پس از اعتبارسنجی تغییر کرده است. نتیجه قبلی برای این بازه زمانی اثبات نشده و باطل شد.',
  STRATEGY_VALIDATOR_UPGRADED: 'موتور اعتبارسنجی ارتقا یافته است؛ نتیجه قبلی با نسخهٔ جدید سنجه نشده و باید دوباره اعتبارسنجی شود.',
  STRATEGY_VERDICT_STALE: 'گزارش اعتبارسنجی ذخیره‌شده با وضعیت فعلی استراتژی هم‌خوانی ندارد؛ برای معامله باید دوباره اعتبارسنجی شود.',
  STRATEGY_INVALID: 'استراتژی نامعتبر است (خطای کامپایل یا شناسه تعریف‌نشده). خطاها را اصلاح کنید و دوباره اعتبارسنجی کنید.',
  STRATEGY_VALIDATION_UNAVAILABLE: 'داده کندل برای اعتبارسنجی در دسترس نبود. کمی بعد دوباره تلاش کنید.',
};

export function normalizeStrategyValidationStatus(raw: unknown): StrategyValidationStatus {
  const s = String(raw ?? '').toUpperCase();
  if (s === 'VALIDATED' || s === 'INVALID' || s === 'ACTIVE') return s;
  return 'DRAFT';
}

export function parseStrategyValidationReport(raw: unknown): StrategyValidationReport | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StrategyValidationReport>;
    if (typeof parsed.codeHash !== 'string') return null;
    return {
      valid: Boolean(parsed.valid),
      status: normalizeStrategyValidationStatus(parsed.status),
      validatorVersion: String(parsed.validatorVersion || STRATEGY_VALIDATOR_VERSION),
      codeHash: parsed.codeHash,
      codeFingerprint: String(parsed.codeFingerprint || ''),
      fingerprintInputs: {
        schema: String(parsed.fingerprintInputs?.schema || STRATEGY_FINGERPRINT_SCHEMA),
        language: ((parsed.fingerprintInputs?.language as CustomStrategyLanguage) ||
          (parsed.language as CustomStrategyLanguage) ||
          'pine') as CustomStrategyLanguage,
        timeframe: String(parsed.fingerprintInputs?.timeframe || parsed.timeframe || '15m'),
        validatorVersion: String(parsed.fingerprintInputs?.validatorVersion || parsed.validatorVersion || ''),
      },
      language: (parsed.language as CustomStrategyLanguage) || 'pine',
      timeframe: String(parsed.timeframe || '15m'),
      symbol: String(parsed.symbol || 'BTCUSDT'),
      candleCount: Number(parsed.candleCount || 0),
      errors: Array.isArray(parsed.errors) ? parsed.errors.map(String) : [],
      warnings: Array.isArray(parsed.warnings) ? parsed.warnings.map(String) : [],
      diagnostics: Array.isArray(parsed.diagnostics) ? (parsed.diagnostics as StrategyValidationReport['diagnostics']) : [],
      signalCount: Number(parsed.signalCount || 0),
      dataQuality: parsed.dataQuality ?? null,
      checkedAt: String(parsed.checkedAt || ''),
    };
  } catch {
    return null;
  }
}

export async function hashStrategyCode(code: string): Promise<string> {
  return sha256Hex(String(code ?? ''));
}

export interface StrategyFingerprintInput {
  code: string;
  language: CustomStrategyLanguage | string | null | undefined;
  timeframe: string | null | undefined;
  validatorVersion?: string | null;
}

/** Normalize the semantic inputs so trivial representation noise cannot fake a new identity. */
export function normalizeStrategyFingerprintInput(input: StrategyFingerprintInput): {
  schema: string;
  validatorVersion: string;
  language: CustomStrategyLanguage;
  timeframe: string;
  code: string;
} {
  const rawLang = String(input.language ?? 'pine').trim().toLowerCase();
  const language: CustomStrategyLanguage =
    rawLang === 'python' || rawLang === 'visual' ? rawLang : 'pine';
  const timeframe = String(input.timeframe ?? '15m').trim().toLowerCase() || '15m';
  return {
    schema: STRATEGY_FINGERPRINT_SCHEMA,
    validatorVersion: String(input.validatorVersion ?? STRATEGY_VALIDATOR_VERSION),
    language,
    timeframe,
    // Deliberately NOT trimmed: the evaluator sees the exact text, so the exact text is the identity.
    code: String(input.code ?? ''),
  };
}

/**
 * QA007/PT-07: the identity a verdict is bound to.
 *
 * QA proved that saving the SAME text with `language: 'visual'` after a Pine validation kept the
 * Pine verdict (`invalidated: false`, `VALIDATED`, activate -> 200 `custom_visual`) even though an
 * independent `/strategies/evaluate` call on that text as visual returned `valid: false`. A verdict
 * is a statement about *an interpreter evaluating a text over a timeframe*, so all four are hashed.
 */
export async function computeStrategyFingerprint(input: StrategyFingerprintInput): Promise<string> {
  const normalized = normalizeStrategyFingerprintInput(input);
  // Key order is fixed by the object literal above, so the digest is stable across runtimes.
  return sha256Hex(JSON.stringify(normalized));
}

/** Fingerprint of a stored strategy row (uses the CURRENT validator version). */
export async function computeStrategyFingerprintFromRow(row: {
  code?: string | null;
  language?: CustomStrategyLanguage | string | null;
  timeframe?: string | null;
}): Promise<string> {
  return computeStrategyFingerprint({
    code: String(row.code ?? ''),
    language: row.language ?? 'pine',
    timeframe: row.timeframe ?? '15m',
    validatorVersion: STRATEGY_VALIDATOR_VERSION,
  });
}

/**
 * Explain WHICH semantic component broke a stored verdict, for the gate code and the UI.
 *
 * The persisted verdict inputs (migration 0061) are consulted BEFORE the report, because the report
 * is deliberately cleared once it is stale — the reason must survive the document it describes.
 */
export function resolveStrategyStaleReason(args: {
  fingerprintMatches: boolean;
  storedFingerprint: string | null;
  validatedEngineVersion?: string | null;
  validatedLanguage?: string | null;
  validatedTimeframe?: string | null;
  report: StrategyValidationReport | null;
  rowLanguage: CustomStrategyLanguage;
  rowTimeframe: string;
}): StrategyStaleReason {
  if (!args.storedFingerprint) return 'REPORT_MISSING';
  if (args.fingerprintMatches) return args.report ? 'NONE' : 'REPORT_INCONSISTENT';

  // The identity changed — name the component instead of blaming the code text by default.
  const validatedVersion = String(args.report?.validatorVersion || args.validatedEngineVersion || '');
  if (validatedVersion && validatedVersion !== STRATEGY_VALIDATOR_VERSION) return 'VALIDATOR_VERSION';

  const validatedLanguage = String(args.validatedLanguage || args.report?.language || '')
    .trim()
    .toLowerCase();
  if (validatedLanguage && validatedLanguage !== String(args.rowLanguage).trim().toLowerCase()) {
    return 'LANGUAGE';
  }

  const validatedTimeframe = String(args.validatedTimeframe || args.report?.timeframe || '')
    .trim()
    .toLowerCase();
  if (validatedTimeframe && validatedTimeframe !== args.rowTimeframe) return 'TIMEFRAME';

  return 'CODE';
}

const STALE_REASON_TO_CODE: Record<StrategyStaleReason, StrategyGateBlockedCode> = {
  NONE: 'STRATEGY_NOT_VALIDATED',
  CODE: 'STRATEGY_CODE_CHANGED',
  LANGUAGE: 'STRATEGY_LANGUAGE_CHANGED',
  TIMEFRAME: 'STRATEGY_TIMEFRAME_CHANGED',
  VALIDATOR_VERSION: 'STRATEGY_VALIDATOR_UPGRADED',
  REPORT_MISSING: 'STRATEGY_NOT_VALIDATED',
  REPORT_INCONSISTENT: 'STRATEGY_VERDICT_STALE',
};

export function staleReasonToCode(reason: StrategyStaleReason): StrategyGateBlockedCode {
  return STALE_REASON_TO_CODE[reason];
}

/**
 * Run the evaluator over real closed candles and persist the verdict bound to the code hash.
 * Returns the report even when the strategy is INVALID so the UI can show line-level diagnostics.
 */
export async function validateAndPersistStrategy(
  db: D1Database,
  userId: string,
  strategyId: string,
  opts?: { candles?: Candle[]; symbol?: string; source?: string }
): Promise<{ report: StrategyValidationReport | null; gate: StrategyGateResult; row: UserStrategyValidationRow | null }> {
  const row = await db
    .prepare(`SELECT * FROM user_strategies WHERE id = ? AND user_id = ? LIMIT 1`)
    .bind(strategyId, userId)
    .first<UserStrategyValidationRow>()
    .catch(() => null);

  if (!row) {
    return {
      report: null,
      row: null,
      gate: {
        ok: false,
        code: 'STRATEGY_NOT_FOUND',
        reasonFa: REASON_FA.STRATEGY_NOT_FOUND,
        strategyId,
        status: 'DRAFT',
        codeHash: '',
        codeFingerprint: '',
        validatedCodeHash: null,
        validatedFingerprint: null,
        hashMatches: false,
        fingerprintMatches: false,
        staleReason: 'REPORT_MISSING',
        report: null,
      },
    };
  }

  const symbol = String(opts?.symbol || 'BTCUSDT').toUpperCase();
  const tf = String(row.timeframe || '15m') as Timeframe;
  let candles = opts?.candles;
  let dataQuality: StrategyValidationReport['dataQuality'] = null;

  if (!candles) {
    const fetched = await fetchPublicKlinesWithQuality(symbol, tf, 500).catch(() => null);
    candles = fetched?.candles ?? [];
    if (fetched) {
      dataQuality = {
        source: fetched.dataQuality.source,
        receivedCount: fetched.dataQuality.receivedCount,
        validCount: fetched.dataQuality.validCount,
        repairedCount: fetched.dataQuality.repairedCount,
        droppedCount: fetched.dataQuality.droppedCount,
        duplicateCount: fetched.dataQuality.duplicateCount,
        lastCandleOpen: fetched.dataQuality.lastCandleOpen,
      };
    }
  }

  const codeHash = await hashStrategyCode(row.code);
  // QA007/PT-07: the verdict identity is the semantic fingerprint, not the bare code text.
  const codeFingerprint = await computeStrategyFingerprintFromRow(row);
  const storedFingerprint = row.validated_code_hash ? String(row.validated_code_hash) : null;
  const baseReport = parseStrategyValidationReport(row.validation_report_json);
  const baseStaleReason = resolveStrategyStaleReason({
    fingerprintMatches: Boolean(storedFingerprint) && storedFingerprint === codeFingerprint,
    storedFingerprint,
    validatedEngineVersion: row.validation_engine_version ?? null,
    validatedLanguage: row.validated_language ?? null,
    validatedTimeframe: row.validated_timeframe ?? null,
    report: baseReport,
    rowLanguage: row.language,
    rowTimeframe: String(row.timeframe || '15m').trim().toLowerCase(),
  });
  const baseGate: StrategyGateResult = {
    ok: false,
    code: null,
    reasonFa: '',
    strategyId: row.id,
    status: 'DRAFT',
    codeHash,
    codeFingerprint,
    validatedCodeHash: storedFingerprint,
    validatedFingerprint: storedFingerprint,
    hashMatches: baseStaleReason === 'NONE',
    fingerprintMatches: Boolean(storedFingerprint) && storedFingerprint === codeFingerprint,
    staleReason: baseStaleReason,
    report: baseReport,
  };

  // PT-06 dependency: refusing to validate on an empty/absent candle set is the honest outcome —
  // a green checkmark derived from zero bars would be exactly the kind of fabricated proof PT-06 forbids.
  if (!candles || candles.length < 40) {
    baseGate.code = 'STRATEGY_VALIDATION_UNAVAILABLE';
    baseGate.reasonFa = REASON_FA.STRATEGY_VALIDATION_UNAVAILABLE;
    baseGate.status = normalizeStrategyValidationStatus(row.validation_status);
    return { report: null, gate: baseGate, row };
  }

  const res = evaluateCustomStrategy(row.language, row.code, candles, tf);
  const status: StrategyValidationStatus = res.valid && res.errors.length === 0 ? 'VALIDATED' : 'INVALID';
  const report: StrategyValidationReport = {
    valid: res.valid && res.errors.length === 0,
    status,
    validatorVersion: STRATEGY_VALIDATOR_VERSION,
    codeHash,
    codeFingerprint,
    fingerprintInputs: {
      schema: STRATEGY_FINGERPRINT_SCHEMA,
      language: row.language,
      timeframe: tf,
      validatorVersion: STRATEGY_VALIDATOR_VERSION,
    },
    language: row.language,
    timeframe: tf,
    symbol,
    candleCount: candles.length,
    errors: res.errors,
    warnings: res.warnings,
    diagnostics: res.diagnostics ?? [],
    signalCount: res.signals.length,
    dataQuality,
    checkedAt: new Date().toISOString(),
  };

  await db
    .prepare(
      `UPDATE user_strategies
         SET validation_status = ?, validated_code_hash = ?, validation_report_json = ?, validated_at = datetime('now'),
             validation_engine_version = ?, validated_language = ?, validated_timeframe = ?, updated_at = datetime('now')
       WHERE id = ? AND user_id = ?`
    )
    .bind(
      status,
      codeFingerprint,
      JSON.stringify(report),
      STRATEGY_VALIDATOR_VERSION,
      row.language,
      tf,
      row.id,
      userId
    )
    .run()
    .catch(() => null);

  return {
    report,
    row: {
      ...row,
      validation_status: status,
      validated_code_hash: codeFingerprint,
      validation_report_json: JSON.stringify(report),
      validated_language: row.language,
      validated_timeframe: tf,
    },
    gate: {
      ok: status === 'VALIDATED',
      code: status === 'VALIDATED' ? null : 'STRATEGY_INVALID',
      reasonFa: status === 'VALIDATED' ? '' : REASON_FA.STRATEGY_INVALID,
      strategyId: row.id,
      status,
      codeHash,
      codeFingerprint,
      validatedCodeHash: codeFingerprint,
      validatedFingerprint: codeFingerprint,
      hashMatches: true,
      fingerprintMatches: true,
      staleReason: 'NONE',
      report,
    },
  };
}

/**
 * PT-07 gate used by every path that can arm a custom strategy for autonomous execution
 * (`POST /strategies/:id/activate`, `POST /engines` STRATEGY selection, Telegram activation).
 */
export async function resolveStrategyValidationGate(
  db: D1Database,
  userId: string,
  strategyId: string | null | undefined
): Promise<StrategyGateResult> {
  if (!strategyId) {
    return {
      ok: false,
      code: 'STRATEGY_NOT_FOUND',
      reasonFa: REASON_FA.STRATEGY_NOT_FOUND,
      strategyId: null,
      status: 'DRAFT',
      codeHash: '',
      codeFingerprint: '',
      validatedCodeHash: null,
      validatedFingerprint: null,
      hashMatches: false,
      fingerprintMatches: false,
      staleReason: 'REPORT_MISSING',
      report: null,
    };
  }

  const row = await db
    .prepare(`SELECT * FROM user_strategies WHERE id = ? AND user_id = ? LIMIT 1`)
    .bind(strategyId, userId)
    .first<UserStrategyValidationRow>()
    .catch(() => null);

  if (!row) {
    return {
      ok: false,
      code: 'STRATEGY_NOT_FOUND',
      reasonFa: REASON_FA.STRATEGY_NOT_FOUND,
      strategyId,
      status: 'DRAFT',
      codeHash: '',
      codeFingerprint: '',
      validatedCodeHash: null,
      validatedFingerprint: null,
      hashMatches: false,
      fingerprintMatches: false,
      staleReason: 'REPORT_MISSING',
      report: null,
    };
  }

  const codeHash = await hashStrategyCode(row.code);
  // QA007/PT-07: identity = code + language + effective timeframe + validator version. A Pine
  // verdict can therefore never be consumed by the visual interpreter (or by a newer validator).
  const codeFingerprint = await computeStrategyFingerprintFromRow(row);
  const storedHash = row.validated_code_hash ? String(row.validated_code_hash) : null;
  const status = normalizeStrategyValidationStatus(row.validation_status);
  const report = parseStrategyValidationReport(row.validation_report_json);
  const rowLanguage = row.language;
  const rowTimeframe = String(row.timeframe || '15m').trim().toLowerCase();
  const fingerprintMatches = Boolean(storedHash) && storedHash === codeFingerprint;
  const staleReason = resolveStrategyStaleReason({
    fingerprintMatches,
    storedFingerprint: storedHash,
    validatedEngineVersion: row.validation_engine_version ?? null,
    validatedLanguage: row.validated_language ?? null,
    validatedTimeframe: row.validated_timeframe ?? null,
    report,
    rowLanguage,
    rowTimeframe,
  });
  const hashMatches = staleReason === 'NONE';

  const base: StrategyGateResult = {
    ok: false,
    code: null,
    reasonFa: '',
    strategyId: row.id,
    status,
    codeHash,
    codeFingerprint,
    validatedCodeHash: storedHash,
    validatedFingerprint: storedHash,
    hashMatches,
    fingerprintMatches,
    staleReason,
    report,
  };

  if (status === 'INVALID') {
    return { ...base, code: 'STRATEGY_INVALID', reasonFa: REASON_FA.STRATEGY_INVALID };
  }
  if (!hashMatches) {
    // A stored verdict exists but it describes a DIFFERENT semantic input (other text, other
    // interpreter, other timeframe or an older validator) -> treat as never validated, demote to
    // DRAFT and never hand the old report back as if it described what is stored now.
    const code = staleReasonToCode(staleReason);
    return {
      ...base,
      status: 'DRAFT',
      report: null,
      code,
      reasonFa: REASON_FA[code],
    };
  }
  if (status === 'VALIDATED' || status === 'ACTIVE') {
    return { ...base, ok: true, status };
  }
  return { ...base, code: 'STRATEGY_NOT_VALIDATED', reasonFa: REASON_FA.STRATEGY_NOT_VALIDATED };
}

/** Mark a validated strategy ACTIVE (or demote it back to VALIDATED) after arming/disarming. */
export async function markStrategyActiveStatus(
  db: D1Database,
  userId: string,
  strategyId: string,
  active: boolean
): Promise<void> {
  await db
    .prepare(
      `UPDATE user_strategies
         SET validation_status = CASE WHEN validation_status IN ('VALIDATED','ACTIVE') THEN ? ELSE validation_status END,
             is_active = ?
       WHERE id = ? AND user_id = ?`
    )
    .bind(active ? 'ACTIVE' : 'VALIDATED', active ? 1 : 0, strategyId, userId)
    .run()
    .catch(() => null);
}

/**
 * Saving a strategy invalidates any previous verdict whose SEMANTIC IDENTITY changed.
 *
 * QA007/PT-07: comparing only the code text let a Pine verdict survive a `pine -> visual` save of
 * the identical text (`invalidated: false`, still VALIDATED, activate -> 200). The identity now
 * covers language and effective timeframe as well, so that save demotes the strategy to DRAFT and
 * disarms it. Editing only `name`/`description` still does NOT invalidate: those are not inputs to
 * the evaluator.
 *
 * Called by `POST /strategies` (create + update).
 */
export async function invalidateStrategyOnSemanticChange(
  db: D1Database,
  userId: string,
  strategyId: string,
  previousFingerprint: string | null
): Promise<{ invalidated: boolean; staleReason: StrategyStaleReason }> {
  const row = await db
    .prepare(
      `SELECT code, language, timeframe, validation_status, validated_code_hash, validation_report_json,
              validation_engine_version, validated_language, validated_timeframe
       FROM user_strategies WHERE id = ? AND user_id = ? LIMIT 1`
    )
    .bind(strategyId, userId)
    .first<{
      code: string;
      language?: CustomStrategyLanguage | null;
      timeframe?: string | null;
      validation_status?: string | null;
      validated_code_hash?: string | null;
      validation_report_json?: string | null;
      validation_engine_version?: string | null;
      validated_language?: string | null;
      validated_timeframe?: string | null;
    }>()
    .catch(() => null);
  if (!row) return { invalidated: false, staleReason: 'NONE' };

  const codeFingerprint = await computeStrategyFingerprint({
    code: row.code,
    language: row.language ?? 'pine',
    timeframe: row.timeframe ?? '15m',
    validatorVersion: STRATEGY_VALIDATOR_VERSION,
  });
  const storedHash = row.validated_code_hash ? String(row.validated_code_hash) : null;
  const unchangedFromPrevious = Boolean(previousFingerprint) && previousFingerprint === codeFingerprint;
  const verdictStillApplies =
    Boolean(storedHash) &&
    storedHash === codeFingerprint &&
    normalizeStrategyValidationStatus(row.validation_status) !== 'DRAFT';
  if (unchangedFromPrevious || verdictStillApplies) return { invalidated: false, staleReason: 'NONE' };

  const staleReason = resolveStrategyStaleReason({
    fingerprintMatches: Boolean(storedHash) && storedHash === codeFingerprint,
    storedFingerprint: storedHash,
    validatedEngineVersion: row.validation_engine_version ?? null,
    validatedLanguage: row.validated_language ?? null,
    validatedTimeframe: row.validated_timeframe ?? null,
    report: parseStrategyValidationReport(row.validation_report_json),
    rowLanguage: (row.language ?? 'pine') as CustomStrategyLanguage,
    rowTimeframe: String(row.timeframe || '15m').trim().toLowerCase(),
  });

  // PT-07: `validated_code_hash` is deliberately KEPT — it now records the code text the previous
  // verdict was about, which is what lets the gate say STRATEGY_CODE_CHANGED instead of the vaguer
  // STRATEGY_NOT_VALIDATED. The report itself is cleared: it describes source that no longer exists.
  await db
    .prepare(
      `UPDATE user_strategies
         SET validation_status = 'DRAFT', validation_report_json = NULL, is_active = 0, updated_at = datetime('now')
       WHERE id = ? AND user_id = ?`
    )
    .bind(strategyId, userId)
    .run()
    .catch(() => null);
  return { invalidated: true, staleReason };
}

/**
 * @deprecated QA007/PT-07: use `invalidateStrategyOnSemanticChange`. Kept as an alias so older
 * call sites keep compiling; the fourth argument is now a FINGERPRINT, not a bare code hash.
 */
export async function invalidateStrategyOnCodeChange(
  db: D1Database,
  userId: string,
  strategyId: string,
  previousFingerprint: string | null
): Promise<{ invalidated: boolean }> {
  const res = await invalidateStrategyOnSemanticChange(db, userId, strategyId, previousFingerprint);
  return { invalidated: res.invalidated };
}

export function describeStrategyBlocked(gate: StrategyGateResult): string {
  return gate.reasonFa || REASON_FA[gate.code ?? 'STRATEGY_NOT_VALIDATED'];
}
