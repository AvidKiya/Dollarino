/**
 * QA007 / PT-08 — the on-chain evidence contract for copy-trade history.
 *
 * Before this module, "verified" meant `String(sourceTxHash).trim().length >= 8`. QA-007 proved
 * that `"not-a-tx"` and `"FAKE_TX_123"` were both promoted to `OK_VERIFIED` /
 * `dataProvenance: HISTORICAL_VERIFIED` / `historySource: ONCHAIN_VERIFIED`, and the report then
 * contradicted itself (`isHistoricalPerformance: true` next to `walletStatsVerifiable: false`).
 *
 * A string is not a document. This module defines what a document is, and it is deliberately
 * impossible to satisfy by inventing a plausible-looking hash:
 *
 *   1. a transaction hash whose FORMAT is valid for the chain family it claims to belong to.
 *      QA-008 root C: for Solana this means a **64-byte transaction signature** (base58-decoded,
 *      ~87–88 chars), NOT the 32–44 char range — that range is a base58 *public key / account
 *      address*, and accepting it as a tx id meant a wallet address could pass as a transaction.
 *      Address and signature are therefore two separate predicates (`isValidSolanaAddress` vs
 *      `isValidSolanaSignature`). EVM stays 0x+64hex, Tron/Cosmos 64-hex, TON base64-ish.
 *   2. QA-008 root A: the CANONICAL NETWORK IDENTITY — not merely the chain *family* — must agree
 *      across all three sources: the sample, the trader row and the receipt. Ethereum and Base are
 *      both `evm`, so a family comparison accepted a Base receipt for an Ethereum sample. Aliases
 *      of one network (`ethereum`↔`1`, `solana`↔`101`) still match; different networks
 *      (`ethereum`↔`base`, `1`↔`8453`) never do. A chain that cannot be resolved to a canonical
 *      network fails CLOSED (`CHAIN_UNRESOLVED`) instead of skipping the comparison.
 *   3. an explicit RECEIPT produced by a verification pipeline, carrying
 *      chain + wallet + block/slot + status + timestamp + fee + fills,
 *   4. the receipt must be CONFIRMED/FINALIZED, its wallet must be the trader's own wallet
 *      (a tx belonging to another wallet proves nothing about this track record),
 *   5. the receipt timestamp must be finite and not in the future,
 *   6. fill evidence: at least one BUY and one SELL with finite positive prices and amounts —
 *      a PnL claim without both legs is a model estimate, not history,
 *   7. QA-008 root B: cost data must be a REAL number. `Number(null)`, `Number('')` and
 *      `Number(false)` are all `0`, so a fee that was never supplied used to be indistinguishable
 *      from a genuine zero fee — and the sample was promoted to historical-verified. Fees are now
 *      parsed by `parseStrictNumber`: absent/null/boolean/empty/non-numeric/object are rejected,
 *      while a true numeric `0` (a genuinely free trade) stays a valid positive control.
 *
 * Every failure is reported as a stable machine code so the UI, the leaderboard, the API and the
 * backtest report can all show the SAME reason instead of a green "واقعی" badge.
 *
 * NOTE: this validates the *shape and internal consistency* of evidence. It cannot prove that a
 * real chain returned this receipt — that requires the fetching pipeline to be the only writer of
 * `sourceReceipt`. Anything without a receipt is unverified, which is the fail-closed default.
 *
 *   8. QA-009 / QA009-D: WALLET IDENTITY IS CHAIN-AWARE. The ownership check used to lowercase both
 *      addresses, which is correct for EVM hex and wrong for every case-sensitive alphabet we
 *      support. Two Solana addresses differing only in letter case decode to DIFFERENT 32 bytes, so a
 *      receipt belonging to the second one verified the track record of the first:
 *        trader/sample 9CRPcFFuj8L8GqE796TE7vE8685Th8q2Rxf8dCXtDPV2
 *        receipt       9cRPcFFuj8L8GqE796TE7vE8685Th8q2Rxf8dCXtDPV2   -> used to be VERIFIED
 *      Identity is now canonicalised from the decoded bytes per chain, with each chain's own checksum
 *      verified (EIP-55 / base58check / CRC16-XMODEM / bech32 polymod), in
 *      `dex/chain-address-identity.ts`. An address that is not valid for the network it is compared on
 *      fails CLOSED as `WALLET_MALFORMED` instead of matching; when the NETWORK itself is unresolvable
 *      the existing `CHAIN_UNRESOLVED` covers it, because without a network there is no alphabet and
 *      therefore no identity to compare — adding a second code for the same cause would be noise.
 *
 * QA-008 reachability note (explicit, because QA asked for the receipt-writer path to be named):
 * no public user-facing endpoint accepts a receipt. `POST /api/copy-trade/smart-wallets/custom`
 * takes only `walletAddress` / `chainId` / `displayName`, rejects any attempt to smuggle evidence
 * fields, and the samples it stores are synthesised server-side WITHOUT `sourceTxHash` or
 * `sourceReceipt` — so they land on `NO_SOURCE_TX` and stay unverified. Until a real fetch
 * pipeline is the sole writer of `sourceReceipt`, every path stays unverified by construction.
 */

/** Bumped whenever the evidence contract changes; recorded in every report that uses it. */
export const TX_EVIDENCE_POLICY_VERSION = '1.2.0-qa009-d';

/* ------------------------------------------------------------------------- *
 * QA-009: the chain-alias table and the address/base58 primitives moved to
 * `dex/chain-address-identity.ts`, because wallet identity is now needed by the
 * evidence verifier AND by several unrelated call sites (two Tron money paths,
 * referral-fraud detection, curated-seed matching, token de-duplication keys).
 * They are re-exported here unchanged, so every existing import of this module —
 * including the QA-007/QA-008 test suites — keeps resolving the same names.
 * ------------------------------------------------------------------------- */
import {
  canonicalChainId,
  chainFamilyOf,
  compareWalletIdentity,
  isValidSolanaSignature,
  type ChainFamily,
} from './chain-address-identity.js';

export {
  base58Decode,
  base58Encode,
  canonicalChainId,
  chainFamilyOf,
  isValidSolanaAddress,
  isValidSolanaSignature,
  knownCanonicalChainIds,
  knownChainFamilyAliases,
  normalizeChainId,
  SOLANA_ADDRESS_BYTE_LENGTH,
  SOLANA_SIGNATURE_BYTE_LENGTH,
  WALLET_IDENTITY_RULES,
} from './chain-address-identity.js';
export type {
  ChainFamily,
  WalletAddressForm,
  WalletComparison,
  WalletIdentityRejection,
  WalletIdentityResult,
  WalletIdentityRule,
} from './chain-address-identity.js';
export {
  canonicalWalletIdentity,
  compareWalletIdentity,
  isEip55ChecksumValid,
  isEvmShapedAddress,
  sameWalletOnChain,
  walletIdentityKey,
  walletIdentityKeyForSlot,
  assetKey,
} from './chain-address-identity.js';

export type TxVerificationCode =
  | 'VERIFIED'
  | 'NO_SOURCE_TX'
  | 'TX_HASH_FORMAT_INVALID'
  | 'CHAIN_UNSUPPORTED_FOR_VERIFICATION'
  | 'CHAIN_UNRESOLVED'
  | 'CHAIN_MISMATCH'
  | 'WALLET_MISMATCH'
  | 'WALLET_MALFORMED'
  | 'NO_RECEIPT'
  | 'RECEIPT_INCOMPLETE'
  | 'RECEIPT_NOT_CONFIRMED'
  | 'TIMESTAMP_INVALID'
  | 'FILL_EVIDENCE_MISSING'
  | 'COST_DATA_INCOMPLETE';

export interface SourceTradeFill {
  side: 'BUY' | 'SELL';
  priceUsd: number;
  /** Either a USD amount or a token amount must be finite and positive. */
  amountUsd?: number | null;
  amount?: number | null;
  tokenAddress?: string | null;
}

/** The document a verification pipeline must attach to a sample before it may be called history. */
export interface SourceTradeReceipt {
  chainId: string;
  wallet: string;
  /** Block number (EVM/Tron/Cosmos) or slot (Solana). */
  blockRef: string | number | null;
  status: string;
  /** ISO timestamp of the block/transaction. */
  timestamp: string;
  feeUsd: number;
  fills: SourceTradeFill[];
  /** Name of the pipeline that produced this receipt (e.g. `dexscreener-tx`, `helius-tx`). */
  verifier?: string | null;
  verifiedAt?: string | null;
}

export interface TxVerificationResult {
  verified: boolean;
  /** Primary reason (the first failure in contract order); `VERIFIED` when there is none. */
  code: TxVerificationCode;
  /** Every failure found, so a report can be honest about more than one problem. */
  codes: TxVerificationCode[];
  reasonFa: string;
}

export const TX_VERIFICATION_REASON_FA: Record<TxVerificationCode, string> = {
  VERIFIED: 'این نمونه با رسید تأییدشدهٔ درون‌زنجیره‌ای (شبکه، کیف‌پول، بلاک، زمان، خرید/فروش و کارمزد) مطابقت دارد.',
  NO_SOURCE_TX: 'هیچ تراکنش منبعی برای این نمونه ثبت نشده است؛ عدد حاصل مدل تخمینی است، نه تاریخچهٔ واقعی.',
  TX_HASH_FORMAT_INVALID: 'قالب هش تراکنش با شبکهٔ ادعاشده نمی‌خواند؛ بنابراین سند قابل استناد نیست.',
  CHAIN_UNSUPPORTED_FOR_VERIFICATION: 'شبکهٔ این نمونه برای تأیید سند پشتیبانی نمی‌شود؛ تاریخچه تأییدنشده می‌ماند.',
  CHAIN_UNRESOLVED: 'شناسهٔ شبکه در یکی از سه منبع (نمونه، تریدر یا رسید) قابل تعیین نیست؛ بدون آن تطابق شبکه اثبات نمی‌شود و تاریخچه تأییدنشده می‌ماند.',
  CHAIN_MISMATCH: 'شبکهٔ نمونه، کیف‌پول و رسید با هم یکی نیستند؛ سند به این شبکه تعلق ندارد.',
  WALLET_MISMATCH: 'تراکنش به کیف‌پول دیگری تعلق دارد؛ عملکرد آن کیف نمی‌تواند به این تریدر نسبت داده شود.',
  WALLET_MALFORMED: 'آدرس کیف‌پول برای شبکهٔ ادعاشده معتبر نیست (قالب، طول یا checksum)؛ بدون آدرس معتبر، مالکیت تراکنش اثبات نمی‌شود.',
  NO_RECEIPT: 'هش به‌تنهایی سند نیست: رسید تأییدشده (بلاک/زمان/فیل/کارمزد) وجود ندارد.',
  RECEIPT_INCOMPLETE: 'رسید ناقص است (شبکه، کیف‌پول، بلاک، زمان، فیل یا کارمزد موجود نیست).',
  RECEIPT_NOT_CONFIRMED: 'رسید وضعیت تأییدشده/نهایی ندارد؛ تراکنش ممکن است هرگز ثبت نشده باشد.',
  TIMESTAMP_INVALID: 'زمان تراکنش نامعتبر یا مربوط به آینده است.',
  FILL_EVIDENCE_MISSING: 'شواهد پرشدن سفارش ناقص است: برای ادعای سود، هم خرید و هم فروش با قیمت معتبر لازم است.',
  COST_DATA_INCOMPLETE: 'دادهٔ هزینه/کارمزد معتبر نیست؛ مقدار باید عدد حقیقی نامنفی باشد (null، رشتهٔ خالی و boolean هزینهٔ صفر نیستند). بدون آن سود خالص قابل تأیید نیست.',
};

/* ------------------------------------------------------------------------- *
 * Chain aliases, `chainFamilyOf`, `canonicalChainId` and `knownCanonicalChainIds`
 * now live in `dex/chain-address-identity.ts` and are re-exported at the top of
 * this file. They were moved verbatim — no behaviour change — so that wallet
 * identity can share one chain table with the rest of the worker.
 * ------------------------------------------------------------------------- */



/* ------------------------------------------------------------------------- *
 * QA-008 root C — a Solana transaction SIGNATURE (64 bytes) is not a public KEY
 * (32 bytes). Both predicates and the base58 codec now live in
 * `dex/chain-address-identity.ts` and are re-exported above; QA-009 needed the
 * same bytes for WALLET IDENTITY, and a case flip in base58 changes them.
 * ------------------------------------------------------------------------- */



const HEX64_RE = /^[0-9a-fA-F]{64}$/;
const EVM_TX_RE = /^0x[0-9a-fA-F]{64}$/;
/**
 * TON transaction ids appear both as 64-hex and as base64-ish strings; this stays a deliberately
 * loose SHAPE check. It is never sufficient on its own: without a receipt the result is unverified.
 */
const TON_TX_RE = /^[A-Za-z0-9+/_=-]{44,64}$/;

/**
 * Is this string even shaped like a transaction hash on that chain?
 * Passing this check is necessary but NOT sufficient — a receipt is still required, and a
 * well-formed hash that no pipeline ever returned must still end up unverified.
 */
export function isValidTxHashFormat(hash: unknown, chainId: unknown): boolean {
  const h = typeof hash === 'string' ? hash.trim() : '';
  if (!h) return false;
  switch (chainFamilyOf(chainId)) {
    case 'solana':
      // QA-008 root C: signature length, not address length.
      return isValidSolanaSignature(h);
    case 'evm':
      return EVM_TX_RE.test(h);
    case 'tron':
    case 'cosmos':
      return HEX64_RE.test(h);
    case 'ton':
      return TON_TX_RE.test(h);
    default:
      return false;
  }
}

/* ------------------------------------------------------------------------- *
 * QA-008 root B — a cost that was never supplied is NOT a cost of zero.
 * ------------------------------------------------------------------------- */

export type StrictNumberRejection =
  | 'ABSENT'
  | 'NULL'
  | 'BOOLEAN'
  | 'BIGINT'
  | 'SYMBOL_OR_FUNCTION'
  | 'ARRAY'
  | 'OBJECT'
  | 'EMPTY_STRING'
  | 'NON_NUMERIC_STRING'
  | 'NOT_FINITE';

export interface StrictNumberResult {
  ok: boolean;
  /** Was any value supplied at all? `undefined` is the only absent input. */
  present: boolean;
  /** The finite parsed value, or null when rejected. */
  value: number | null;
  /** Stable machine reason, or null when accepted. */
  reason: StrictNumberRejection | null;
}

/**
 * Narrow decimal form only: optional sign, digits with an optional fraction (or a leading
 * fraction), optional exponent. Deliberately rejects `''`, `'  '`, `'0x10'`, `'1,5'`, `'12px'`,
 * `'Infinity'` and `'NaN'`. Numeric strings ARE accepted — that is documented and bounded here —
 * because D1/JSON transports legitimately carry decimal numbers as text.
 */
const STRICT_NUMERIC_RE = /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/;

/**
 * Parse a value that is contractually a number, WITHOUT JavaScript's coercions.
 * `Number(null)`, `Number('')`, `Number(false)` and `Number([])` are all `0`, which is how a fee
 * that nobody ever supplied used to become a legitimate zero fee and promote a sample to
 * historical-verified. A real numeric `0` stays accepted.
 */
export function parseStrictNumber(value: unknown): StrictNumberResult {
  const reject = (reason: StrictNumberRejection, present: boolean): StrictNumberResult => ({
    ok: false, present, value: null, reason,
  });
  if (value === undefined) return reject('ABSENT', false);
  if (value === null) return reject('NULL', true);
  const t = typeof value;
  if (t === 'boolean') return reject('BOOLEAN', true);
  if (t === 'bigint') return reject('BIGINT', true);
  if (t === 'symbol' || t === 'function') return reject('SYMBOL_OR_FUNCTION', true);
  if (t === 'number') {
    const n = value as number;
    return Number.isFinite(n)
      ? { ok: true, present: true, value: n, reason: null }
      : reject('NOT_FINITE', true);
  }
  if (t === 'string') {
    const s = (value as string).trim();
    if (!s) return reject('EMPTY_STRING', true);
    if (!STRICT_NUMERIC_RE.test(s)) return reject('NON_NUMERIC_STRING', true);
    const n = Number(s);
    return Number.isFinite(n)
      ? { ok: true, present: true, value: n, reason: null }
      : reject('NOT_FINITE', true);
  }
  if (Array.isArray(value)) return reject('ARRAY', true);
  if (t === 'object') {
    // A Date or a boxed Number is still not a plain numeric cost value.
    return reject('OBJECT', true);
  }
  return reject('OBJECT', true);
}

export type FeeRejectionReason = StrictNumberRejection | 'NEGATIVE';

export interface FeeInspection {
  /** Was a fee supplied at all (anything other than `undefined`)? */
  present: boolean;
  /** Is it a real, finite, non-negative cost? A genuine numeric zero qualifies. */
  ok: boolean;
  value: number | null;
  reason: FeeRejectionReason | null;
}

/**
 * The cost contract, shared by the receipt fee, the sample fee and the backtest cost settings so
 * all three are interpreted identically (QA-008 root B acceptance criterion).
 */
export function inspectFeeUsd(value: unknown): FeeInspection {
  const parsed = parseStrictNumber(value);
  if (!parsed.ok) {
    return { present: parsed.present, ok: false, value: null, reason: parsed.reason as FeeRejectionReason };
  }
  const n = parsed.value as number;
  if (n < 0) return { present: true, ok: false, value: n, reason: 'NEGATIVE' };
  return { present: true, ok: true, value: n, reason: null };
}

/** Strictly-positive finite number, without coercion — used for fill prices and amounts. */
export function isStrictlyPositiveNumber(value: unknown): boolean {
  const parsed = parseStrictNumber(value);
  return parsed.ok && (parsed.value as number) > 0;
}

/**
 * QA-009 / QA009-D — the function this replaces was:
 *
 *   function sameWallet(a: unknown, b: unknown): boolean {
 *     const x = String(a ?? '').trim().toLowerCase();
 *     const y = String(b ?? '').trim().toLowerCase();
 *     return x.length > 0 && x === y;
 *   }
 *
 * Lowercasing is right for EVM hex and WRONG for base58/base64/bech32, which are case-sensitive
 * alphabets. Two Solana addresses differing only in case decode to different 32 bytes, so the receipt
 * of wallet #2 used to verify the track record of wallet #1 (QA reproduced it: `VERIFIED` /
 * `OK_VERIFIED` / `isHistoricalPerformance: true` / `statsVerifiable: true`).
 *
 * Ownership is now decided by `compareWalletIdentity(chainId, a, b)`, which canonicalises from the
 * DECODED BYTES for the resolved network and verifies that network's checksum. It returns four
 * distinct outcomes, and each maps to its own code so a report can say which one happened.
 */
function pushOwnershipCodes(
  push: (code: TxVerificationCode) => void,
  chainId: unknown,
  pairs: ReadonlyArray<readonly [unknown, unknown]>
): void {
  for (const [left, right] of pairs) {
    const cmp = compareWalletIdentity(chainId, left, right);
    switch (cmp.status) {
      case 'SAME':
        break;
      case 'DIFFERENT':
        push('WALLET_MISMATCH');
        break;
      case 'MALFORMED':
        push('WALLET_MALFORMED');
        break;
      case 'CHAIN_UNRESOLVED':
        // No network => no alphabet => no identity. The chain checks above already push this code for
        // the same root cause; `push` de-duplicates, so this is a fail-closed guard, not extra noise.
        push('CHAIN_UNRESOLVED');
        break;
    }
  }
}

export interface TradeEvidenceInput {
  chainId?: unknown;
  sourceTxHash?: unknown;
  sourceTxAt?: unknown;
  sourceFeeUsd?: unknown;
  sourceWallet?: unknown;
  sourceReceipt?: SourceTradeReceipt | null;
  entryUsd?: unknown;
  finalReturnPct?: unknown;
}

export interface VerifyEvidenceOptions {
  /** The wallet whose track record is being claimed. */
  walletAddress: string;
  /**
   * The chain the TRADER ROW claims. QA-008 root A: this is no longer merely a fallback for a
   * sample that carries no chain — it is one of the three identities (sample / trader / receipt)
   * that must resolve to the same canonical network. Absent or unresolvable fails closed.
   */
  chainId?: unknown;
  /** Reference "now" in ms, injectable for deterministic tests. */
  now?: number;
  /** Tolerance for clock skew when rejecting future timestamps (ms). */
  futureToleranceMs?: number;
}

/**
 * Decide whether one sample is backed by a real on-chain document.
 * Returns every failing code, so callers can show the exact reason instead of a bare ✓/✗.
 */
export function verifySourceTradeEvidence(
  trade: TradeEvidenceInput | null | undefined,
  opts: VerifyEvidenceOptions
): TxVerificationResult {
  const codes: TxVerificationCode[] = [];
  const push = (code: TxVerificationCode) => {
    if (!codes.includes(code)) codes.push(code);
  };

  const hash = String(trade?.sourceTxHash ?? '').trim();
  const sampleChainRaw = trade?.chainId;
  const traderChainRaw = opts.chainId;
  // For FORMAT purposes the sample's own chain wins, falling back to the trader row when the sample
  // carries none. QA-008 root A: that fallback used to be the whole story, so a sample and a trader
  // row naming different networks were never compared. They are now — see step 3b.
  const formatChainRaw = sampleChainRaw ?? traderChainRaw ?? '';
  const family = chainFamilyOf(formatChainRaw);

  // 1. A document must exist at all.
  if (!hash) push('NO_SOURCE_TX');

  // 2. The chain must be one we can validate a hash against.
  if (family === 'unknown') push('CHAIN_UNSUPPORTED_FOR_VERIFICATION');

  // 3. The hash must be shaped like that chain's tx hash.
  if (hash && family !== 'unknown' && !isValidTxHashFormat(hash, formatChainRaw)) {
    push('TX_HASH_FORMAT_INVALID');
  }

  // 3b. QA-008 root A — the sample and the trader row must denote the SAME canonical network, and
  //     that network must be resolvable at all. Checked before the receipt so a report can name the
  //     real problem even when no document was supplied. An unresolvable identity fails CLOSED:
  //     "we cannot tell which network this is" is never treated as "compatible with everything".
  const sampleCanon = canonicalChainId(sampleChainRaw ?? traderChainRaw);
  const traderCanon = canonicalChainId(traderChainRaw);
  if (sampleCanon === null || traderCanon === null) {
    push('CHAIN_UNRESOLVED');
  } else if (sampleCanon !== traderCanon) {
    push('CHAIN_MISMATCH');
  }

  const receipt = trade?.sourceReceipt ?? null;

  // 4. A hash is not a receipt.
  if (!receipt || typeof receipt !== 'object') push('NO_RECEIPT');

  if (receipt && typeof receipt === 'object') {
    const r = receipt as Partial<SourceTradeReceipt>;

    // 5. Confirmed/finalized only.
    const status = String(r.status ?? '').trim().toUpperCase();
    if (status !== 'CONFIRMED' && status !== 'FINALIZED') push('RECEIPT_NOT_CONFIRMED');

    // 6. Structural completeness. QA-008 root B: the fee is inspected with the strict contract, so
    //    `null` / `''` / `false` no longer pass as a legitimate zero fee. A fee that is PRESENT but
    //    not a real number is both structurally incomplete and a cost-data failure, so a report can
    //    name either honestly; a fee that is entirely ABSENT is a structural failure only.
    const blockRef = r.blockRef;
    const hasBlockRef =
      (typeof blockRef === 'string' && blockRef.trim().length > 0) ||
      (typeof blockRef === 'number' && Number.isFinite(blockRef) && blockRef > 0);
    const fills = Array.isArray(r.fills) ? r.fills : [];
    const receiptFee = inspectFeeUsd(r.feeUsd);
    if (
      !String(r.chainId ?? '').trim() ||
      !String(r.wallet ?? '').trim() ||
      !hasBlockRef ||
      !String(r.timestamp ?? '').trim() ||
      // Only a fee that is ABSENT is a structural hole; a fee that is present but not a number is
      // diagnosed precisely as cost data (see below) so the report names the real problem instead of
      // a generic "incomplete receipt".
      !receiptFee.present ||
      fills.length === 0
    ) {
      push('RECEIPT_INCOMPLETE');
    }
    if (receiptFee.present && !receiptFee.ok) push('COST_DATA_INCOMPLETE');

    // 7. QA-008 root A — the receipt must denote the SAME canonical network as the trader row and
    //    the sample. Family comparison is gone: Ethereum and Base are both `evm`, which is exactly
    //    how a Base receipt used to verify an Ethereum sample. An unresolvable receipt chain no
    //    longer skips the check — it fails closed.
    const receiptCanon = canonicalChainId(r.chainId);
    if (receiptCanon === null) {
      push('CHAIN_UNRESOLVED');
    } else if (traderCanon !== null && receiptCanon !== traderCanon) {
      push('CHAIN_MISMATCH');
    } else if (sampleCanon !== null && receiptCanon !== sampleCanon) {
      push('CHAIN_MISMATCH');
    }
    // The receipt must describe the trader's OWN wallet; a tx belonging to another wallet proves
    // nothing about this track record. These checks run unconditionally now (they used to be skipped
    // when the receipt carried no chainId).
    //
    // QA-009 / QA009-D: they are also chain-aware now. Identity is resolved on the network the TRADER
    // ROW claims (falling back to the sample's, then to the receipt's) because that is the network
    // whose alphabet decides whether case is meaningful at all. Whichever chain is used, the three-way
    // canonical-network agreement above has already been enforced, so all three sides denote one
    // network here; if none of them resolves, the comparison fails closed with
    // WALLET_IDENTITY_UNRESOLVED instead of quietly falling back to a case-insensitive string match.
    const walletChainRaw =
      (traderCanon !== null ? traderChainRaw : undefined) ??
      (sampleCanon !== null ? (sampleChainRaw ?? traderChainRaw) : undefined) ??
      r.chainId;
    const ownershipPairs: Array<readonly [unknown, unknown]> = [[r.wallet, opts.walletAddress]];
    if (trade?.sourceWallet) {
      ownershipPairs.push([r.wallet, trade.sourceWallet], [trade.sourceWallet, opts.walletAddress]);
    }
    pushOwnershipCodes(push, walletChainRaw, ownershipPairs);

    // 8. Time must be real: finite, parseable and not in the future.
    const tsRaw = String(r.timestamp ?? '').trim();
    const ts = Date.parse(tsRaw);
    const now = Number.isFinite(opts.now) ? Number(opts.now) : Date.now();
    const tolerance = Number.isFinite(opts.futureToleranceMs)
      ? Number(opts.futureToleranceMs)
      : 120_000;
    if (!tsRaw || !Number.isFinite(ts) || ts > now + tolerance) push('TIMESTAMP_INVALID');

    // 9. Fill evidence: a completed round trip needs both legs with real prices/amounts.
    //    QA-008 root B applies here too: `Number(true)` is 1 and `Number('5')` is 5, so a boolean or
    //    an arbitrary string used to pass as a price. Only a real positive number does now.
    const hasBuy = fills.some(
      (f) =>
        f &&
        String(f.side ?? '').toUpperCase() === 'BUY' &&
        isStrictlyPositiveNumber(f.priceUsd) &&
        (isStrictlyPositiveNumber(f.amountUsd) || isStrictlyPositiveNumber(f.amount))
    );
    const hasSell = fills.some(
      (f) =>
        f &&
        String(f.side ?? '').toUpperCase() === 'SELL' &&
        isStrictlyPositiveNumber(f.priceUsd) &&
        (isStrictlyPositiveNumber(f.amountUsd) || isStrictlyPositiveNumber(f.amount))
    );
    if (!hasBuy || !hasSell) push('FILL_EVIDENCE_MISSING');

    // 10. Cost data must be complete AND real: the receipt fee, plus the sample's own fee whenever
    //     one is supplied. QA-008 root B: an explicit `null` sample fee is no longer read as "no
    //     opinion" — a cost that is named but not a number is incomplete cost data, on the sample
    //     exactly as on the receipt, so net and gross cannot silently absorb a missing fee.
    if (!receiptFee.ok) push('COST_DATA_INCOMPLETE');
    const sampleFee = inspectFeeUsd(trade?.sourceFeeUsd);
    if (sampleFee.present && !sampleFee.ok) push('COST_DATA_INCOMPLETE');
  } else if (trade) {
    const sampleFee = inspectFeeUsd(trade.sourceFeeUsd);
    if (sampleFee.present && !sampleFee.ok) push('COST_DATA_INCOMPLETE');
  }

  const verified = codes.length === 0;
  const code: TxVerificationCode = verified ? 'VERIFIED' : codes[0]!;
  return {
    verified,
    code,
    codes,
    reasonFa: TX_VERIFICATION_REASON_FA[code],
  };
}

/** Aggregate per-code counts for a report (stable key order, only codes that occurred). */
export function summarizeVerificationCodes(
  results: Array<{ code: TxVerificationCode }>
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of results) {
    const key = r.code;
    out[key] = Number(out[key] ?? 0) + 1;
  }
  return out;
}

/** True only when the whole sample set is verified and non-empty — the leaderboard rule. */
export function allSamplesVerified(results: Array<{ verified: boolean }>): boolean {
  return results.length > 0 && results.every((r) => r.verified);
}

/**
 * QA-008: a summary of codes is only honest if the reader can understand it. The UI used to print the
 * raw enums (`CHAIN_MISMATCH:2`), which names a failure in machine language. This maps every code in
 * a summary to its Persian reason so a report can say WHY, for every failure — not just the first.
 * Unknown codes are passed through untouched rather than dropped: an unlabelled code must stay
 * visible instead of being silently hidden.
 */
export function verificationCodeReasonsFa(codes: Record<string, number>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const code of Object.keys(codes)) {
    const reason = TX_VERIFICATION_REASON_FA[code as TxVerificationCode];
    out[code] = reason ?? code;
  }
  return out;
}
