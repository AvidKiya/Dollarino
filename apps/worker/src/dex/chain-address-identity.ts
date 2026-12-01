/**
 * QA-009 / QA009-D — chain-aware WALLET IDENTITY, and the chain/address primitives it needs.
 *
 * Why this module exists
 * ----------------------
 * QA-009 proved that two DIFFERENT Solana addresses which differ only in letter case were treated as
 * the same wallet, so a receipt belonging to the second address produced `VERIFIED` /
 * `OK_VERIFIED` / `isHistoricalPerformance: true` / `statsVerifiable: true`:
 *
 *   trader/sample wallet : 9CRPcFFuj8L8GqE796TE7vE8685Th8q2Rxf8dCXtDPV2
 *   receipt wallet       : 9cRPcFFuj8L8GqE796TE7vE8685Th8q2Rxf8dCXtDPV2   (2nd char C -> c)
 *
 * Both decode to 32 valid base58 bytes and their byte buffers are NOT equal. The cause was a single
 * helper, `sameWallet()` in `dex/tx-evidence.ts`, which did `String(a).trim().toLowerCase()` on both
 * sides — and three ownership checks called it without any chain awareness.
 *
 * Blanket lowercasing is only correct for ONE address family. EVM addresses are hexadecimal, where
 * case carries no identity (and EIP-55 uses case as a *checksum*). Every other supported family uses
 * a case-SENSITIVE alphabet:
 *
 *   solana  base58            32 bytes, no checksum in the address, case-sensitive
 *   tron    base58check       25 bytes: 0x41 | 20-byte hash | 4-byte double-SHA256 checksum
 *   ton     base64(url) 36 B  tag | workchain | 32-byte hash | CRC16/XMODEM  — or raw `-1:hex64`
 *   cosmos  bech32/bech32m    hrp + 20/32 data bytes + 6-char polymod checksum
 *
 * So a case flip on any of those is either a different identity (Solana) or an outright invalid
 * address (Tron/TON/Cosmos, because the checksum no longer matches). This module makes that
 * distinction explicit, per chain, and fails CLOSED whenever identity cannot be established.
 *
 * A sweep of the whole monorepo found the same defect class outside the evidence verifier, including
 * two Tron money paths; these sites were converted in QA-009 (R4):
 *   dex/tx-evidence.ts      receipt/trader/sample ownership (QA009-D itself)
 *   services/treasury.ts    automatic TRC20 deposit detection (chainKind === 'TRON')
 *   routes/subscriptions.ts automatic TRC20 subscription-payment detection
 *   dex/smart-copy.ts       curated-seed matching (seed labelling/hiding)
 *   routes/trustwallet.ts   duplicate-wallet referral-fraud detection (SQL + bound params)
 *   services/server-fee.ts  referral-fraud wallet overlap across four slots
 *
 * QA-010 then reproduced, in real SQL, that the ASSET side of the same class was still open: three
 * predicates matched a token by `LOWER(token_address)` with no `chain_id` term, and four in-memory
 * price/de-duplication maps were keyed on a lowercased `chain:address` string. Those sites are converted
 * in section 7 below (QA009-ASSET), together with the TON friendly/raw false negative in the fraud
 * predicate (QA009-TONSQL):
 *   dex/smart-copy.ts        copy-sell close-match, only-new-positions filter   (SQL, assetSqlMatch)
 *   engine/listing-sniper.ts 24h de-duplication (SQL), client-candidate echo (TS)
 *   dex/screener.ts          pair/token de-duplication keys    (compositeAssetKey)
 *   engine/executor.ts       trailing-stop price cache         (compositeAssetKey)
 *   routes/trading.ts        shared DEX quote map + export     (compositeAssetKey)
 *   services/portfolio-accounting.ts   price lookups behind that map
 *   routes/trustwallet.ts    canonical wallet-identity keys + TON spelling expansion
 *
 * Sites that legitimately keep case-insensitive comparison are EVM-only by construction (hex topics,
 * `padAddr`, Moralis/Bitquery ERC-20 branches, signature-recovery comparison) or are not addresses at
 * all (emails, roles, search haystacks). Each of those carries a comment saying why.
 *
 * Design rules
 * ------------
 * 1. Identity is only ever established FOR A RESOLVED NETWORK. `canonicalChainId()` returning `null`
 *    means "we do not know which network this is", and unknown identity fails closed.
 * 2. Canonicalisation must be TOTAL for comparison purposes but never lossy: two strings are the same
 *    identity only if their canonical forms are equal, and a canonical form is derived from the
 *    DECODED BYTES wherever the format has a checksum or a byte-level meaning.
 * 3. Checksums are verified, not merely pattern-matched. That is strictly stronger than the reviewer's
 *    suggestion: a case-flipped Tron/TON/Cosmos address is rejected as malformed even before any
 *    comparison happens, and a mixed-case EVM address must satisfy EIP-55.
 * 4. Where the chain is UNKNOWN (legacy fraud-detection sets built from four different columns), the
 *    comparison falls back to an exact, case-sensitive match for anything that is not EVM-shaped.
 *    Case-folding a case-sensitive alphabet is never a safe default, not even "to catch more fraud".
 */

import { keccak_256 } from '@noble/hashes/sha3.js';
import { sha256 } from '@noble/hashes/sha2.js';

export type ChainFamily = 'solana' | 'evm' | 'tron' | 'ton' | 'cosmos' | 'unknown';

/* ------------------------------------------------------------------------- *
 * 1. Chain aliases and canonical NETWORK identity (moved here unchanged from
 *    dex/tx-evidence.ts so that identity primitives live in one place and the
 *    dependency stays one-directional: tx-evidence -> this module).
 * ------------------------------------------------------------------------- */

// Every alias set is stored in `normalizeChainId` form. `chainFamilyOf` normalises its input before
// lookup, so a set entry that still contained a separator could NEVER match — which is how
// `mainnet-beta`, `solana-mainnet` and `solana_mainnet` were silently dead aliases for Solana (they
// resolved to family `unknown` and therefore to CHAIN_UNSUPPORTED_FOR_VERIFICATION).
const toAliasSet = (aliases: readonly string[]): Set<string> => new Set(aliases.map(normalizeChainId));

const SOLANA_IDS = toAliasSet([
  'solana', 'sol', 'solana-mainnet', 'mainnet-beta', 'solana_mainnet', 'solana-devnet',
  'solana-testnet', '101',
  // QA-010: `normalizeChainId` strips separators, so `sol-mainnet` / `sol_mainnet` / `SOL-Devnet`
  // arrive here as `solmainnet` / `soldevnet` / `soltestnet`. Without these three entries those
  // spellings had a FAMILY but no canonical NETWORK, which made every asset predicate below degrade
  // to label-exact matching (`sol-mainnet` would not equal a stored `solana`).
  'solmainnet', 'soldevnet', 'soltestnet',
  // Legacy alias kept so the *hash format* check still recognises the family. It deliberately has
  // NO entry in CANONICAL_CHAIN_BY_ALIAS: `900` is not a resolvable network identity, so it fails
  // closed (CHAIN_UNRESOLVED) instead of matching mainnet.
  '900',
]);
const EVM_IDS = toAliasSet([
  'ethereum', 'eth', 'mainnet', 'bsc', 'bnb', 'binance', 'binancesmartchain', 'bnbchain',
  'arbitrum', 'arbitrumone', 'arbitrum-one', 'base', 'polygon', 'matic', 'optimism', 'avalanche',
  'avax', 'fantom', 'cronos', 'linea', 'blast', 'scroll', 'zksync', 'zksyncera', 'zksync-era',
  'era', 'gnosis', 'gnosischain', 'celo', 'moonbeam', '1', '56', '137', '42161', '8453', '10',
  '43114', '250', '25', '59144', '534352', '324', '100', '42220', '1284', '81457',
]);
const TRON_IDS = toAliasSet(['tron', 'trx', 'tronmainnet', 'tron-mainnet', '728126424']);
const TON_IDS = toAliasSet(['ton', 'theopennetwork', 'tonmainnet', 'ton-mainnet', '607']);
const COSMOS_IDS = toAliasSet([
  'cosmos', 'osmosis', 'injective', 'sei', 'celestia', 'cosmoshub', 'cosmos-hub', 'juno', 'kujira',
  'dymension',
]);

export function normalizeChainId(chainId: unknown): string {
  return String(chainId ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s\-_.]+/g, '');
}

/** Map any chain label/numeric id we accept to the family whose address/tx-hash format we validate. */
export function chainFamilyOf(chainId: unknown): ChainFamily {
  const id = normalizeChainId(chainId);
  if (!id) return 'unknown';
  if (SOLANA_IDS.has(id)) return 'solana';
  if (EVM_IDS.has(id)) return 'evm';
  if (TRON_IDS.has(id)) return 'tron';
  if (TON_IDS.has(id)) return 'ton';
  if (COSMOS_IDS.has(id)) return 'cosmos';
  if (id.includes('solana') || id.startsWith('sol')) return 'solana';
  if (id.includes('tron')) return 'tron';
  if (id.includes('ton')) return 'ton';
  return 'unknown';
}

/**
 * QA-008 root A — canonical NETWORK identity, which is strictly finer than `chainFamilyOf`.
 *
 * `chainFamilyOf` answers "which format can I validate?" and deliberately lumps every EVM chain
 * together. That is fine for format, fatal for identity: Ethereum and Base are both `evm`, so a
 * family comparison accepted a Base receipt as evidence for an Ethereum sample.
 *
 * Keys are already in `normalizeChainId` form. Aliases of ONE network collapse to the same canonical
 * key (`ethereum`↔`eth`↔`mainnet`↔`1`), while distinct networks never do (`ethereum` vs `base`,
 * `1` vs `8453`). Each Cosmos-ecosystem chain is its own network.
 *
 * Invariant (asserted by the test suite): every key here resolves to a known family. A label that has
 * a family but no canonical key — e.g. the legacy `900` alias — resolves to `null` and therefore
 * FAILS CLOSED rather than silently matching anything.
 */
const CANONICAL_CHAIN_BY_ALIAS: Record<string, string> = {
  // Ethereum mainnet
  ethereum: 'ethereum', eth: 'ethereum', mainnet: 'ethereum', '1': 'ethereum',
  // Base (its own network — NOT interchangeable with Ethereum)
  base: 'base', '8453': 'base',
  // BNB Smart Chain
  bsc: 'bsc', bnb: 'bsc', binance: 'bsc', binancesmartchain: 'bsc', bnbchain: 'bsc', '56': 'bsc',
  // Polygon
  polygon: 'polygon', matic: 'polygon', '137': 'polygon',
  // Arbitrum One
  arbitrum: 'arbitrum', arbitrumone: 'arbitrum', '42161': 'arbitrum',
  // Optimism
  optimism: 'optimism', '10': 'optimism',
  // Avalanche C-Chain
  avalanche: 'avalanche', avax: 'avalanche', '43114': 'avalanche',
  // Fantom
  fantom: 'fantom', '250': 'fantom',
  // Cronos
  cronos: 'cronos', '25': 'cronos',
  // Linea
  linea: 'linea', '59144': 'linea',
  // Blast
  blast: 'blast', '81457': 'blast',
  // Scroll
  scroll: 'scroll', '534352': 'scroll',
  // zkSync Era
  zksync: 'zksync-era', zksyncera: 'zksync-era', era: 'zksync-era', '324': 'zksync-era',
  // Gnosis
  gnosis: 'gnosis', gnosischain: 'gnosis', '100': 'gnosis',
  // Celo
  celo: 'celo', '42220': 'celo',
  // Moonbeam
  moonbeam: 'moonbeam', '1284': 'moonbeam',
  // Solana — mainnet / devnet / testnet are three different networks
  solana: 'solana-mainnet', sol: 'solana-mainnet', solanamainnet: 'solana-mainnet',
  mainnetbeta: 'solana-mainnet', '101': 'solana-mainnet', solmainnet: 'solana-mainnet',
  solanadevnet: 'solana-devnet', soldevnet: 'solana-devnet',
  solanatestnet: 'solana-testnet', soltestnet: 'solana-testnet',
  // Tron
  tron: 'tron', trx: 'tron', tronmainnet: 'tron', '728126424': 'tron',
  // TON
  ton: 'ton', theopennetwork: 'ton', tonmainnet: 'ton', '607': 'ton',
  // Cosmos ecosystem — each is its own network, never interchangeable
  cosmos: 'cosmos-hub', cosmoshub: 'cosmos-hub',
  osmosis: 'osmosis', injective: 'injective', sei: 'sei', celestia: 'celestia',
  juno: 'juno', kujira: 'kujira', dymension: 'dymension',
};

/**
 * Resolve a chain label/numeric id to the single network it denotes.
 * Returns `null` when the label is absent or cannot be resolved — callers MUST fail closed on `null`.
 */
export function canonicalChainId(chainId: unknown): string | null {
  const id = normalizeChainId(chainId);
  if (!id) return null;
  return CANONICAL_CHAIN_BY_ALIAS[id] ?? null;
}

/** Every alias this build can resolve to a canonical network (used by tests and by reports). */
export function knownCanonicalChainIds(): string[] {
  return [...new Set(Object.values(CANONICAL_CHAIN_BY_ALIAS))].sort();
}

/** Every alias this build recognises at family level (used by the identity matrix test). */
export function knownChainFamilyAliases(): string[] {
  return [
    ...[...SOLANA_IDS].map((a) => `solana:${a}`),
    ...[...EVM_IDS].map((a) => `evm:${a}`),
    ...[...TRON_IDS].map((a) => `tron:${a}`),
    ...[...TON_IDS].map((a) => `ton:${a}`),
    ...[...COSMOS_IDS].map((a) => `cosmos:${a}`),
  ].sort();
}

/* ------------------------------------------------------------------------- *
 * 2. base58 — decode (moved) and encode (new, needed to derive a canonical
 *    text form from decoded bytes).
 * ------------------------------------------------------------------------- */

/** Bitcoin/Solana base58 alphabet (no `0`, `O`, `I`, `l`). */
const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const BASE58_STRING_RE = /^[1-9A-HJ-NP-Za-km-z]+$/;

/**
 * Strict, non-throwing base58 decoder. Returns `null` for a non-string, an empty string or any
 * character outside the alphabet. Length is NOT validated here — callers decide what byte length they
 * expect, which is exactly the distinction QA-008 root C is about.
 */
export function base58Decode(value: unknown): Uint8Array | null {
  if (typeof value !== 'string') return null;
  const s = value.trim();
  if (!s || !BASE58_STRING_RE.test(s)) return null;
  const bytes: number[] = [];
  for (const ch of s) {
    const digit = BASE58_ALPHABET.indexOf(ch);
    if (digit < 0) return null;
    let carry = digit;
    for (let j = 0; j < bytes.length; j++) {
      carry += (bytes[j] as number) * 58;
      bytes[j] = carry & 0xff;
      carry >>= 8;
    }
    while (carry > 0) {
      bytes.push(carry & 0xff);
      carry >>= 8;
    }
  }
  // Each leading '1' character encodes one leading zero byte.
  for (let i = 0; i < s.length && s[i] === '1'; i++) bytes.push(0);
  return new Uint8Array(bytes.reverse());
}

/**
 * base58 encoder — the inverse of `base58Decode`. QA009-D needs it because the canonical form of a
 * base58 address is derived from its DECODED BYTES, not from the submitted text: two texts that
 * decode to the same 32 bytes are the same identity, and any text that differs by case decodes to
 * DIFFERENT bytes (base58 is case-sensitive), so it can never canonicalise to the same string.
 */
export function base58Encode(bytes: Uint8Array): string {
  if (bytes.length === 0) return '';
  const digits: number[] = [0];
  for (const byte of bytes) {
    let carry = byte;
    for (let j = 0; j < digits.length; j++) {
      carry += (digits[j] as number) << 8;
      digits[j] = carry % 58;
      carry = Math.floor(carry / 58);
    }
    while (carry > 0) {
      digits.push(carry % 58);
      carry = Math.floor(carry / 58);
    }
  }
  let out = '';
  for (let i = 0; i < bytes.length && bytes[i] === 0; i++) out += '1';
  for (let i = digits.length - 1; i >= 0; i--) out += BASE58_ALPHABET[digits[i] as number];
  return out;
}

/** A Solana transaction signature is an Ed25519 signature: exactly 64 bytes (≈87–88 base58 chars). */
export const SOLANA_SIGNATURE_BYTE_LENGTH = 64;
/** A Solana account/public key is exactly 32 bytes (≈32–44 base58 chars). */
export const SOLANA_ADDRESS_BYTE_LENGTH = 32;

/** Is this a Solana TRANSACTION SIGNATURE? Decoded byte length is the criterion (QA-008 root C). */
export function isValidSolanaSignature(hash: unknown): boolean {
  const bytes = base58Decode(hash);
  return bytes !== null && bytes.length === SOLANA_SIGNATURE_BYTE_LENGTH;
}

/** Is this a Solana ACCOUNT/PUBLIC KEY? A separate type — never accepted as a transaction id. */
export function isValidSolanaAddress(hash: unknown): boolean {
  const bytes = base58Decode(hash);
  return bytes !== null && bytes.length === SOLANA_ADDRESS_BYTE_LENGTH;
}

/* ------------------------------------------------------------------------- *
 * 3. Small encoding helpers (hex, base64url/base64, CRC16/XMODEM, bech32).
 * ------------------------------------------------------------------------- */

const HEX_RE = /^[0-9a-fA-F]+$/;

export function toHex(bytes: Uint8Array): string {
  let out = '';
  for (const b of bytes) out += b.toString(16).padStart(2, '0');
  return out;
}

function fromHex(hex: string): Uint8Array | null {
  if (!HEX_RE.test(hex) || hex.length % 2 !== 0) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

/** base64 / base64url decoder (TON friendly addresses use either alphabet). */
function base64ToBytes(value: string): Uint8Array | null {
  const s = value.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
  if (!/^[A-Za-z0-9+/]+$/.test(s)) return null;
  const bits = s.length * 6;
  const byteLen = Math.floor(bits / 8);
  const out = new Uint8Array(byteLen);
  let buffer = 0;
  let bufferLen = 0;
  let pos = 0;
  for (const ch of s) {
    const idx = B64_ALPHABET.indexOf(ch);
    if (idx < 0) return null;
    buffer = (buffer << 6) | idx;
    bufferLen += 6;
    if (bufferLen >= 8) {
      bufferLen -= 8;
      out[pos++] = (buffer >> bufferLen) & 0xff;
    }
  }
  return pos === byteLen ? out : null;
}
const B64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** CRC16/XMODEM — the checksum TON user-friendly addresses carry (poly 0x1021, init 0x0000). */
export function crc16Xmodem(data: Uint8Array): number {
  let crc = 0;
  for (const byte of data) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc & 0xffff;
}

const BECH32_CHARSET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
const BECH32M_CONST = 0x2bc830a3;

function bech32Polymod(values: number[]): number {
  const GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
  let chk = 1;
  for (const v of values) {
    const b = chk >> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ v;
    for (let i = 0; i < 5; i++) if (((b >> i) & 1) === 1) chk ^= GEN[i] as number;
  }
  return chk;
}

function bech32HrpExpand(hrp: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < hrp.length; i++) out.push(hrp.charCodeAt(i) >> 5);
  out.push(0);
  for (let i = 0; i < hrp.length; i++) out.push(hrp.charCodeAt(i) & 31);
  return out;
}

function convertBits(values: number[], from: number, to: number, pad: boolean): Uint8Array | null {
  let acc = 0;
  let bits = 0;
  const out: number[] = [];
  const maxv = (1 << to) - 1;
  for (const v of values) {
    if (v < 0 || v >> from !== 0) return null;
    acc = (acc << from) | v;
    bits += from;
    while (bits >= to) {
      bits -= to;
      out.push((acc >> bits) & maxv);
    }
  }
  if (pad) {
    if (bits > 0) out.push((acc << (to - bits)) & maxv);
  } else if (bits >= from || ((acc << (to - bits)) & maxv) !== 0) {
    return null;
  }
  return new Uint8Array(out);
}

/**
 * Decode a bech32 / bech32m string. Returns `null` for mixed case (BIP-173 forbids it), a bad
 * charset, a bad length or a failing polymod checksum. Both the all-lowercase and the all-uppercase
 * spelling of the SAME address decode to the same bytes, which is the only case-insensitivity Cosmos
 * legitimately has.
 */
export function bech32Decode(value: string): { hrp: string; data: Uint8Array; variant: 'bech32' | 'bech32m' } | null {
  if (value !== value.toLowerCase() && value !== value.toUpperCase()) return null;
  const s = value.toLowerCase();
  const sep = s.lastIndexOf('1');
  if (sep < 1 || sep + 7 > s.length || s.length > 90) return null;
  const hrp = s.slice(0, sep);
  const dataPart = s.slice(sep + 1);
  const values: number[] = [];
  for (const ch of dataPart) {
    const d = BECH32_CHARSET.indexOf(ch);
    if (d < 0) return null;
    values.push(d);
  }
  const polymod = bech32Polymod([...bech32HrpExpand(hrp), ...values]);
  const variant = polymod === 1 ? 'bech32' : polymod === BECH32M_CONST ? 'bech32m' : null;
  if (!variant) return null;
  const words = values.slice(0, values.length - 6);
  const data = convertBits(words, 5, 8, false);
  if (!data || data.length === 0) return null;
  return { hrp, data, variant };
}

/* ------------------------------------------------------------------------- *
 * 4. Per-family address canonicalisation, with checksum verification.
 * ------------------------------------------------------------------------- */

// The `0x` prefix is matched case-insensitively (`0X…` occurs in the wild) while the hex body's case
// is handled by the EIP-55 rule below; the canonical form always uses a lowercase `0x`.
const EVM_ADDRESS_RE = /^0[xX][0-9a-fA-F]{40}$/;

/** Is this shaped like an EVM address (0x + 40 hex)? Shape only — no checksum claim. */
export function isEvmShapedAddress(value: unknown): boolean {
  return typeof value === 'string' && EVM_ADDRESS_RE.test(value.trim());
}

/**
 * EIP-55 mixed-case checksum. keccak256 is taken from `@noble/hashes/sha3.js`, which is ALREADY a
 * worker dependency (`@noble/curves`), so this adds no new dependency and no Node-only API.
 */
export function isEip55ChecksumValid(address: string): boolean {
  const body = address.replace(/^0[xX]/, '');
  if (!/^[0-9a-fA-F]{40}$/.test(body)) return false;
  const hashBytes = keccak_256(new TextEncoder().encode(body.toLowerCase()));
  const hash = toHex(hashBytes);
  for (let i = 0; i < body.length; i++) {
    const ch = body[i] as string;
    if (ch >= '0' && ch <= '9') continue;
    const nibble = parseInt(hash[i] as string, 16);
    const mustBeUpper = nibble >= 8;
    if (mustBeUpper !== (ch === ch.toUpperCase())) return false;
  }
  return true;
}

export type WalletAddressForm = 'hex-eip55' | 'base58' | 'base58check' | 'base64-crc16' | 'bech32';

export type WalletIdentityRejection =
  | 'EMPTY'
  | 'NOT_A_STRING'
  | 'CHAIN_UNRESOLVED'
  | 'CHAIN_UNSUPPORTED_FOR_IDENTITY'
  | 'FORMAT_INVALID'
  | 'LENGTH_INVALID'
  | 'CHECKSUM_INVALID'
  | 'MIXED_CASE_INVALID'
  | 'PREFIX_MISMATCH';

export type WalletIdentityResult =
  | { ok: true; canonical: string; family: ChainFamily; form: WalletAddressForm }
  | { ok: false; canonical: null; reason: WalletIdentityRejection; family: ChainFamily; form: WalletAddressForm | null };

/** Tron addresses are 25 bytes: 0x41 prefix | 20-byte account hash | 4-byte double-SHA256 checksum. */
export const TRON_ADDRESS_BYTE_LENGTH = 25;
export const TRON_ADDRESS_PREFIX_BYTE = 0x41;
/** TON user-friendly addresses are 36 bytes: tag | workchain | 32-byte hash | CRC16/XMODEM (BE). */
export const TON_FRIENDLY_BYTE_LENGTH = 36;
/** Cosmos bech32 payloads are 20 bytes (secp256k1) or 32 bytes on a few chains. */
export const COSMOS_DATA_BYTE_LENGTHS: readonly number[] = [20, 32];

const TON_RAW_RE = /^(-?\d+):([0-9a-fA-F]{64})$/;

function canonicalSolanaAddress(value: string): WalletIdentityResult {
  const bytes = base58Decode(value);
  if (!bytes) return { ok: false, canonical: null, reason: 'FORMAT_INVALID', family: 'solana', form: 'base58' };
  if (bytes.length !== SOLANA_ADDRESS_BYTE_LENGTH) {
    return { ok: false, canonical: null, reason: 'LENGTH_INVALID', family: 'solana', form: 'base58' };
  }
  return { ok: true, canonical: `solana:${base58Encode(bytes)}`, family: 'solana', form: 'base58' };
}

function canonicalEvmAddress(value: string): WalletIdentityResult {
  if (!EVM_ADDRESS_RE.test(value)) {
    return { ok: false, canonical: null, reason: 'FORMAT_INVALID', family: 'evm', form: 'hex-eip55' };
  }
  const body = value.slice(2);
  const letters = body.replace(/[0-9]/g, '');
  const allLower = letters === letters.toLowerCase();
  const allUpper = letters === letters.toUpperCase();
  // All-lowercase and all-uppercase hex carry no checksum claim, so both denote the same identity.
  // A MIXED-case address is claiming EIP-55; if the checksum does not hold it is not a valid address
  // at all, and accepting it would re-introduce exactly the ambiguity QA009-D is about.
  if (!allLower && !allUpper && !isEip55ChecksumValid(value)) {
    return { ok: false, canonical: null, reason: 'CHECKSUM_INVALID', family: 'evm', form: 'hex-eip55' };
  }
  return { ok: true, canonical: `evm:0x${body.toLowerCase()}`, family: 'evm', form: 'hex-eip55' };
}

function canonicalTronAddress(value: string): WalletIdentityResult {
  const bytes = base58Decode(value);
  if (!bytes) return { ok: false, canonical: null, reason: 'FORMAT_INVALID', family: 'tron', form: 'base58check' };
  if (bytes.length !== TRON_ADDRESS_BYTE_LENGTH) {
    return { ok: false, canonical: null, reason: 'LENGTH_INVALID', family: 'tron', form: 'base58check' };
  }
  if (bytes[0] !== TRON_ADDRESS_PREFIX_BYTE) {
    return { ok: false, canonical: null, reason: 'FORMAT_INVALID', family: 'tron', form: 'base58check' };
  }
  const payload = bytes.slice(0, 21);
  const first = sha256(payload);
  const second = sha256(first);
  const expected = second.slice(0, 4);
  const actual = bytes.slice(21, 25);
  for (let i = 0; i < 4; i++) {
    if (expected[i] !== actual[i]) {
      return { ok: false, canonical: null, reason: 'CHECKSUM_INVALID', family: 'tron', form: 'base58check' };
    }
  }
  return { ok: true, canonical: `tron:${base58Encode(bytes)}`, family: 'tron', form: 'base58check' };
}

function canonicalTonAddress(value: string): WalletIdentityResult {
  // Raw form: `<workchain>:<64 hex>` — the account hash is the identity.
  const raw = TON_RAW_RE.exec(value);
  if (raw) {
    const wc = Number(raw[1]);
    if (!Number.isInteger(wc) || wc < -1 || wc > 255) {
      return { ok: false, canonical: null, reason: 'FORMAT_INVALID', family: 'ton', form: 'base64-crc16' };
    }
    const hash = (raw[2] as string).toLowerCase();
    return { ok: true, canonical: `ton:${wc}:${hash}`, family: 'ton', form: 'base64-crc16' };
  }
  // User-friendly form: 48 chars of base64/base64url -> 36 bytes with a CRC16/XMODEM trailer.
  if (value.length !== 48) {
    return { ok: false, canonical: null, reason: 'FORMAT_INVALID', family: 'ton', form: 'base64-crc16' };
  }
  const bytes = base64ToBytes(value);
  if (!bytes || bytes.length !== TON_FRIENDLY_BYTE_LENGTH) {
    return { ok: false, canonical: null, reason: 'FORMAT_INVALID', family: 'ton', form: 'base64-crc16' };
  }
  const tag = bytes[0] as number;
  const tagBase = tag & ~0x80; // 0x80 marks the testnet flag; 0x11 bounceable, 0x51 non-bounceable
  if (tagBase !== 0x11 && tagBase !== 0x51) {
    return { ok: false, canonical: null, reason: 'FORMAT_INVALID', family: 'ton', form: 'base64-crc16' };
  }
  const expectedCrc = crc16Xmodem(bytes.slice(0, 34));
  const actualCrc = ((bytes[34] as number) << 8) | (bytes[35] as number);
  if (expectedCrc !== actualCrc) {
    return { ok: false, canonical: null, reason: 'CHECKSUM_INVALID', family: 'ton', form: 'base64-crc16' };
  }
  const wcByte = bytes[1] as number;
  const wc = wcByte > 127 ? wcByte - 256 : wcByte;
  if (wc < -1 || wc > 255) {
    return { ok: false, canonical: null, reason: 'FORMAT_INVALID', family: 'ton', form: 'base64-crc16' };
  }
  // DELIBERATE, DOCUMENTED DECISION: the tag bits (bounceable / non-bounceable / testnet) are
  // presentation flags, not identity. The same account is routinely written in both forms — an
  // explorer shows the bounceable one, a wallet the raw one — so treating them as different wallets
  // would wrongly reject a legitimate match, which is one of QA's acceptance criteria. Network
  // separation is the chain check's job (`canonicalChainId`), not the address's.
  return { ok: true, canonical: `ton:${wc}:${toHex(bytes.slice(2, 34))}`, family: 'ton', form: 'base64-crc16' };
}

/**
 * The bech32 human-readable part is network-specific: a `cosmos1…` address on Osmosis is an address of
 * the WRONG network, exactly the mistake QA-008 root A closed for chain ids. So the hrp is checked
 * against the resolved canonical network, not merely parsed.
 */
const COSMOS_HRP_BY_CANONICAL_CHAIN: Record<string, string> = {
  'cosmos-hub': 'cosmos',
  osmosis: 'osmo',
  injective: 'inj',
  sei: 'sei',
  celestia: 'celestia',
  juno: 'juno',
  kujira: 'kujira',
  dymension: 'dym',
};

function canonicalCosmosAddress(value: string, canonicalChain: string): WalletIdentityResult {
  const decoded = bech32Decode(value);
  if (!decoded) {
    // bech32Decode rejects mixed case explicitly; distinguish it for the report/matrix.
    if (value !== value.toLowerCase() && value !== value.toUpperCase()) {
      return { ok: false, canonical: null, reason: 'MIXED_CASE_INVALID', family: 'cosmos', form: 'bech32' };
    }
    return { ok: false, canonical: null, reason: 'CHECKSUM_INVALID', family: 'cosmos', form: 'bech32' };
  }
  if (!COSMOS_DATA_BYTE_LENGTHS.includes(decoded.data.length)) {
    return { ok: false, canonical: null, reason: 'LENGTH_INVALID', family: 'cosmos', form: 'bech32' };
  }
  const expectedHrp = COSMOS_HRP_BY_CANONICAL_CHAIN[canonicalChain];
  if (expectedHrp && decoded.hrp !== expectedHrp) {
    return { ok: false, canonical: null, reason: 'PREFIX_MISMATCH', family: 'cosmos', form: 'bech32' };
  }
  return {
    ok: true,
    canonical: `cosmos:${decoded.hrp}:${toHex(decoded.data)}`,
    family: 'cosmos',
    form: 'bech32',
  };
}

/**
 * Canonicalise a wallet address FOR A RESOLVED NETWORK.
 *
 * Fails closed: an unresolvable chain yields `CHAIN_UNRESOLVED` (we cannot know which alphabet — and
 * therefore which case rules — apply), and an unsupported family yields
 * `CHAIN_UNSUPPORTED_FOR_IDENTITY`. Neither is ever treated as "matches anything".
 */
/**
 * STRUCTURAL TON address check (QA-010, dev find next to QA009-TONSQL).
 *
 * `isValidTon` in routes/trustwallet.ts used to accept only `/^(EQ|UQ|kQ|0Q)[A-Za-z0-9_-]{46}$/` or
 * `0:<hex64>`. That rejected three things that are real TON addresses:
 *   - the STANDARD base64 alphabet. A user-friendly address containing `+` or `/` — including one of this
 *     product's own curated demo seeds, `EQDI9KHZK35QY/Go1MK55/OhXYwrTm8anTx7Xi+KTRybbquf`, which
 *     `canonicalWalletIdentity` accepts — was refused at the connect form with "must start with EQ or UQ";
 *   - masterchain (workchain -1) friendly addresses, whose first two characters are `Ef`/`Uf`, not `EQ`/`UQ`;
 *   - raw `-1:<hex64>`.
 * The identity layer and the input layer disagreed about what a TON address is, which is how a wallet ends
 * up stored in one spelling and compared in another.
 *
 * This is a SHAPE check on purpose: it verifies length, alphabet, tag byte and workchain range, but NOT the
 * CRC16 trailer. Requiring a valid checksum here would be stricter than the behaviour this replaces and
 * would reject values existing tests and stored rows legitimately carry; checksums are verified where
 * IDENTITY is decided (`canonicalTonAddress`), and an address whose checksum fails degrades to exact
 * matching instead of being equated with anything.
 */
export function isTonAddressShape(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const v = value.trim();
  if (!v) return false;
  const raw = TON_RAW_RE.exec(v);
  if (raw) {
    const wc = Number(raw[1]);
    return Number.isInteger(wc) && wc >= -1 && wc <= 255;
  }
  if (v.length !== 48) return false;
  const bytes = base64ToBytes(v);
  if (!bytes || bytes.length !== TON_FRIENDLY_BYTE_LENGTH) return false;
  const tagBase = (bytes[0] as number) & ~0x80;
  if (tagBase !== 0x11 && tagBase !== 0x51) return false;
  const wcByte = bytes[1] as number;
  const wc = wcByte > 127 ? wcByte - 256 : wcByte;
  return wc >= -1 && wc <= 255;
}

export function canonicalWalletIdentity(chainId: unknown, address: unknown): WalletIdentityResult {
  const family = chainFamilyOf(chainId);
  const canonChain = canonicalChainId(chainId);
  if (typeof address !== 'string') {
    return { ok: false, canonical: null, reason: 'NOT_A_STRING', family, form: null };
  }
  const value = address.trim();
  if (!value) return { ok: false, canonical: null, reason: 'EMPTY', family, form: null };
  if (canonChain === null) {
    return { ok: false, canonical: null, reason: 'CHAIN_UNRESOLVED', family, form: null };
  }
  switch (family) {
    case 'solana':
      return canonicalSolanaAddress(value);
    case 'evm':
      return canonicalEvmAddress(value);
    case 'tron':
      return canonicalTronAddress(value);
    case 'ton':
      return canonicalTonAddress(value);
    case 'cosmos':
      return canonicalCosmosAddress(value, canonChain);
    default:
      return { ok: false, canonical: null, reason: 'CHAIN_UNSUPPORTED_FOR_IDENTITY', family, form: null };
  }
}

export type WalletComparison =
  | { status: 'SAME'; canonical: string; family: ChainFamily }
  | { status: 'DIFFERENT'; family: ChainFamily; canonicalA: string; canonicalB: string }
  | { status: 'MALFORMED'; side: 'a' | 'b' | 'both'; reasonA: WalletIdentityRejection | null; reasonB: WalletIdentityRejection | null; family: ChainFamily }
  | { status: 'CHAIN_UNRESOLVED'; family: ChainFamily };

/**
 * Compare two wallet addresses on a given network. This is the ONLY correct replacement for the old
 * `sameWallet()` lowercase comparison: it distinguishes "same identity", "different identity",
 * "malformed address" and "we do not know which network this is" — and the caller decides which
 * failure code each case deserves. Nothing here ever returns `SAME` for an unresolved chain.
 */
export function compareWalletIdentity(chainId: unknown, a: unknown, b: unknown): WalletComparison {
  const family = chainFamilyOf(chainId);
  if (canonicalChainId(chainId) === null) return { status: 'CHAIN_UNRESOLVED', family };
  const ra = canonicalWalletIdentity(chainId, a);
  const rb = canonicalWalletIdentity(chainId, b);
  if (!ra.ok || !rb.ok) {
    return {
      status: 'MALFORMED',
      side: !ra.ok && !rb.ok ? 'both' : !ra.ok ? 'a' : 'b',
      reasonA: ra.ok ? null : ra.reason,
      reasonB: rb.ok ? null : rb.reason,
      family,
    };
  }
  if (ra.canonical === rb.canonical) return { status: 'SAME', canonical: ra.canonical, family };
  return { status: 'DIFFERENT', family, canonicalA: ra.canonical, canonicalB: rb.canonical };
}

/** Convenience predicate for callers that only need a boolean (still fail-closed). */
export function sameWalletOnChain(chainId: unknown, a: unknown, b: unknown): boolean {
  return compareWalletIdentity(chainId, a, b).status === 'SAME';
}

/* ------------------------------------------------------------------------- *
 * 5. Chain-UNKNOWN comparison keys (legacy fraud/dedupe sets).
 * ------------------------------------------------------------------------- */

/**
 * A TOTAL, chain-agnostic identity key for the places that compare wallets without knowing the
 * network (referral-fraud sets built from four different columns, curated-seed lookups by address).
 *
 * Rule: EVM-shaped values are hex, so case is folded (and the `evm:` prefix keeps them from ever
 * colliding with a base58 string). EVERYTHING ELSE is compared exactly, case-sensitively, because
 * base58 / base64 / bech32 alphabets are case-sensitive and folding them merges two different
 * wallets — the exact defect QA009-D is about. This function never fails, so it cannot be used to
 * drop a legitimate fraud match; it only stops inventing false ones.
 */
export function walletIdentityKey(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const v = value.trim();
  if (!v) return null;
  if (EVM_ADDRESS_RE.test(v)) return `evm:0x${v.slice(2).toLowerCase()}`;
  return `raw:${v}`;
}

/** The four wallet slots stored on a user row, and the network each one belongs to. */
export type WalletSlot = 'evm' | 'tron' | 'solana' | 'ton';
export const WALLET_SLOT_CHAIN: Record<WalletSlot, string> = {
  evm: 'ethereum',
  tron: 'tron',
  solana: 'solana',
  ton: 'ton',
};

/**
 * Slot-aware identity key: strict canonical identity when the slot's network can establish one,
 * otherwise the exact-match fallback from `walletIdentityKey`. Used by the fraud paths, where the
 * requirement is "never merge two different wallets" AND "never drop a real match because a stored
 * value happens to be malformed".
 */
export function walletIdentityKeyForSlot(slot: WalletSlot, value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const strict = canonicalWalletIdentity(WALLET_SLOT_CHAIN[slot], value);
  if (strict.ok) return `id:${strict.canonical}`;
  return walletIdentityKey(value);
}

/**
 * De-duplication key for TOKEN/PAIR addresses in market-data caches. Same rule as
 * `walletIdentityKey`, with the chain used when it is known: EVM hex folds case, base58 (Solana
 * mints, pair ids) does not. Lowercasing a Solana mint used to merge two distinct tokens into one
 * cache entry.
 */
export function assetKey(chainId: unknown, address: unknown): string | null {
  if (typeof address !== 'string') return null;
  const v = address.trim();
  if (!v) return null;
  const family = chainFamilyOf(chainId);
  if (family === 'evm' || (family === 'unknown' && EVM_ADDRESS_RE.test(v))) {
    return `evm:0x${v.replace(/^0[xX]/, '').toLowerCase()}`;
  }
  return `raw:${v}`;
}

/* ------------------------------------------------------------------------- *
 * 6. The published rules matrix (QA-009 acceptance: "a case/prefix/format
 *    matrix for the supported chains must be recorded"). Tests assert that the
 *    implementation behaves the way this table says, so the table cannot drift.
 * ------------------------------------------------------------------------- */

export interface WalletIdentityRule {
  family: Exclude<ChainFamily, 'unknown'>;
  canonicalNetworks: string[];
  alphabet: string;
  caseSensitive: boolean;
  prefix: string;
  byteLengths: number[];
  checksum: string;
  canonicalForm: string;
  caseFlipEffect: 'DIFFERENT identity' | 'CHECKSUM_INVALID' | 'MIXED_CASE_INVALID';
  note: string;
}

export const WALLET_IDENTITY_RULES: WalletIdentityRule[] = [
  {
    family: 'solana',
    canonicalNetworks: ['solana-mainnet', 'solana-devnet', 'solana-testnet'],
    alphabet: 'base58 (no 0, O, I, l)',
    caseSensitive: true,
    prefix: 'none',
    byteLengths: [32],
    checksum: 'none in the address (Ed25519 public key bytes)',
    canonicalForm: 'solana:<base58 of the 32 decoded bytes>',
    caseFlipEffect: 'DIFFERENT identity',
    note: 'THE QA009-D CASE: a case flip changes the decoded bytes, so it is a different wallet.',
  },
  {
    family: 'evm',
    canonicalNetworks: ['ethereum', 'base', 'bsc', 'polygon', 'arbitrum', 'optimism', 'avalanche', 'fantom', 'cronos', 'linea', 'blast', 'scroll', 'zksync-era', 'gnosis', 'celo', 'moonbeam'],
    alphabet: 'hexadecimal',
    caseSensitive: false,
    prefix: '0x',
    byteLengths: [20],
    checksum: 'EIP-55 (keccak256 of the lowercase hex body) — enforced only for mixed-case input',
    canonicalForm: 'evm:0x<40 lowercase hex>',
    caseFlipEffect: 'CHECKSUM_INVALID',
    note: 'All-lower and all-upper denote the same identity; mixed case must satisfy EIP-55.',
  },
  {
    family: 'tron',
    canonicalNetworks: ['tron'],
    alphabet: 'base58check',
    caseSensitive: true,
    prefix: 'T (byte 0x41)',
    byteLengths: [25],
    checksum: 'first 4 bytes of sha256(sha256(0x41 || 20-byte hash))',
    canonicalForm: 'tron:<base58 of the 25 decoded bytes>',
    caseFlipEffect: 'CHECKSUM_INVALID',
    note: 'Two Tron money paths used to compare case-insensitively; they no longer do.',
  },
  {
    family: 'ton',
    canonicalNetworks: ['ton'],
    alphabet: 'base64 / base64url, or raw workchain:hex',
    caseSensitive: true,
    prefix: 'UQ / EQ / 0Q / kQ … (tag byte) or "-1:" / "0:" raw',
    byteLengths: [36],
    checksum: 'CRC16/XMODEM over the first 34 bytes',
    canonicalForm: 'ton:<workchain>:<64 lowercase hex of the account hash>',
    caseFlipEffect: 'CHECKSUM_INVALID',
    note: 'Bounceable/non-bounceable/testnet tag bits are presentation, not identity; the network check separates mainnet from testnet.',
  },
  {
    family: 'cosmos',
    canonicalNetworks: ['cosmos-hub', 'osmosis', 'injective', 'sei', 'celestia', 'juno', 'kujira', 'dymension'],
    alphabet: 'bech32 / bech32m',
    caseSensitive: true,
    prefix: 'hrp + "1" (cosmos1…, osmo1…, inj1…, sei1…, celestia1…)',
    byteLengths: [20, 32],
    checksum: 'bech32 polymod (6 characters)',
    canonicalForm: 'cosmos:<hrp>:<hex of the converted data bytes>',
    caseFlipEffect: 'MIXED_CASE_INVALID',
    note: 'BIP-173 allows an all-uppercase spelling of the same address; mixed case is invalid. The hrp must also belong to the resolved network (cosmos1… on Osmosis is PREFIX_MISMATCH).',
  },
];

/* ------------------------------------------------------------------------- *
 * 7. ASSET identity and SQL predicates (QA-010 / QA009-ASSET, QA009-TONSQL).
 *
 * QA-010 reproduced, in real SQL, what QA-009 had only disclosed: three
 * predicates matched a TOKEN/ASSET by `LOWER(token_address)` alone —
 *
 *   dex/smart-copy.ts        copy-sell close-match       (user_id, rule_id, LOWER(token_address), OPEN)
 *   dex/smart-copy.ts        only-new-positions filter   (user_id, LOWER(token_address), OPEN|PENDING)
 *   engine/listing-sniper.ts 24h de-duplication          (user_id, LOWER(token_address), opened_at)
 *
 * Two independent defects in one line of SQL each:
 *   (a) case folding. A Solana mint is base58, where case IS identity, so `LOWER()` merged the exact
 *       QA009-D pair of distinct addresses into one asset — the query returned 1 match where 0 are
 *       correct. The consequence is a wrong row being selected: a copy-sell closing someone else's
 *       position, or a "only new positions" filter refusing a genuinely new token.
 *   (b) no chain predicate. The same hex on Ethereum and on Base is TWO assets, and the queries had no
 *       `chain_id` term at all, so an Ethereum row matched a Base signal.
 *
 * The rules below make asset identity a COMPOSITE of (canonical network, address canonicalised by that
 * network's own alphabet), which is the same construction the wallet identity in sections 1–6 uses.
 * They are expressed twice, because the two consumers differ:
 *   `compositeAssetKey()` — an in-process key (price caches, pair de-duplication sets).
 *   `assetSqlMatch()`     — the WHERE fragment + bound params for the D1 predicates above.
 * Both derive their behaviour from ONE table (`ASSET_IDENTITY_RULES`) that the tests assert against, so
 * the documented rule and the executed rule cannot drift apart.
 * ------------------------------------------------------------------------- */

/** base64 / base64url encoder (the inverse of `base64ToBytes`), needed to spell TON identities out. */
function bytesToBase64(bytes: Uint8Array, alphabet: 'std' | 'url'): string {
  const alpha = alphabet === 'url' ? B64_ALPHABET.replace('+/', '-_') : B64_ALPHABET;
  let out = '';
  let buffer = 0;
  let bufferLen = 0;
  for (const byte of bytes) {
    buffer = (buffer << 8) | byte;
    bufferLen += 8;
    while (bufferLen >= 6) {
      bufferLen -= 6;
      out += alpha[(buffer >> bufferLen) & 0x3f] as string;
    }
  }
  if (bufferLen > 0) out += alpha[(buffer << (6 - bufferLen)) & 0x3f] as string;
  const pad = (4 - (out.length % 4)) % 4;
  return alphabet === 'url' ? out : out + '='.repeat(pad);
}

/**
 * Every textual spelling that denotes the SAME TON account identity (QA-010 / QA009-TONSQL).
 *
 * SQL string comparison cannot convert between TON's user-friendly form and its raw
 * `workchain:hex64` form, so a fraud predicate that compared them exactly reported 0 matches where 1
 * is correct: the same account stored friendly and presented raw (or bounceable vs non-bounceable, or
 * base64 vs base64url) walked straight through the anti-sybil check. This is the false NEGATIVE side of
 * the same coin as QA009-D's false positive.
 *
 * The expansion is derived from the DECODED bytes of a checksum-valid address, so it can only ever
 * enumerate spellings of one identity: it never merges two different accounts. An invalid input is
 * returned as a single exact form (no expansion), which keeps the predicate honest instead of guessing.
 */
export function tonIdentityForms(value: unknown): string[] {
  if (typeof value !== 'string') return [];
  const v = value.trim();
  if (!v) return [];
  const canon = canonicalTonAddress(v);
  if (!canon.ok || !canon.canonical) return [v];
  const parts = canon.canonical.split(':'); // ton:<wc>:<hex64>
  const wc = Number(parts[1]);
  const hashHex = String(parts[2] || '');
  const hashBytes = fromHex(hashHex);
  if (!Number.isInteger(wc) || !hashBytes || hashBytes.length !== 32) return [v];

  const forms = new Set<string>([`${wc}:${hashHex.toLowerCase()}`, `${wc}:${hashHex.toUpperCase()}`]);
  // Tag byte: 0x11 bounceable, 0x51 non-bounceable, |0x80 testnet. `canonicalTonAddress` treats the
  // tag bits as presentation, not identity (documented decision), so all four spellings are enumerated.
  const wcByte = wc < 0 ? wc + 256 : wc;
  for (const tag of [0x11, 0x51, 0x91, 0xd1]) {
    const body = new Uint8Array(34);
    body[0] = tag;
    body[1] = wcByte;
    body.set(hashBytes, 2);
    const crc = crc16Xmodem(body);
    const full = new Uint8Array(36);
    full.set(body, 0);
    full[34] = (crc >> 8) & 0xff;
    full[35] = crc & 0xff;
    forms.add(bytesToBase64(full, 'std'));
    forms.add(bytesToBase64(full, 'url'));
  }
  return [...forms];
}

/**
 * Match forms for one of the four wallet slots stored on a user row: the canonical identity key (the
 * value written to `users.trust_wallet_<slot>_key`) plus every LEGACY spelling of the same identity
 * that may still sit in the raw `trust_wallet_<slot>` column of a row written before the key columns
 * existed. Used by the referral anti-sybil predicate, which must match old rows without a backfill.
 */
export function walletSlotMatchForms(slot: WalletSlot, value: unknown): { key: string | null; legacyForms: string[] } {
  const key = walletIdentityKeyForSlot(slot, value);
  if (typeof value !== 'string' || !value.trim()) return { key: null, legacyForms: [] };
  const v = value.trim();
  if (slot === 'evm') {
    // Hex carries no identity in its case: one key, and the legacy column is compared with LOWER().
    return { key, legacyForms: [v.toLowerCase()] };
  }
  if (slot === 'ton') return { key, legacyForms: tonIdentityForms(v) };
  // base58 / base58check have exactly one spelling per payload, so the exact string is the whole set.
  return { key, legacyForms: [v] };
}

/** Inverse of `CANONICAL_CHAIN_BY_ALIAS`: every alias label that denotes one canonical network. */
const ALIAS_FORMS_BY_CANONICAL_CHAIN: Record<string, string[]> = (() => {
  const out: Record<string, string[]> = {};
  for (const [alias, canonical] of Object.entries(CANONICAL_CHAIN_BY_ALIAS)) {
    (out[canonical] ||= []).push(alias);
  }
  for (const list of Object.values(out)) list.sort();
  return out;
})();

/**
 * All `normalizeChainId`-shaped labels that denote the SAME network as `chainId`. Empty when the label
 * cannot be resolved — callers must then compare the label exactly instead of widening the match.
 */
export function canonicalChainMatchForms(chainId: unknown): string[] {
  const canonical = canonicalChainId(chainId);
  if (canonical === null) return [];
  return ALIAS_FORMS_BY_CANONICAL_CHAIN[canonical] ?? [normalizeChainId(chainId)];
}

/**
 * SQL expression that reduces a stored chain label to `normalizeChainId` form (trim/lowercase, strip
 * spaces, hyphens, underscores and dots) so that `solana`, `SOL` and `solana-mainnet` can be compared
 * with the alias set above. Column name is code-controlled, never user input.
 */
export function sqlNormalizeChainIdExpr(column: string): string {
  return `LOWER(REPLACE(REPLACE(REPLACE(REPLACE(${column}, '-', ''), '_', ''), '.', ''), ' ', ''))`;
}

export type AssetSqlMatchMode =
  /** Resolved network + EVM alphabet: chain compared by alias set, hex address case-folded. */
  | 'CANONICAL_EVM'
  /** Resolved network + case-sensitive alphabet (base58/base64/bech32): both compared exactly. */
  | 'CANONICAL_EXACT'
  /** Chain label present but not resolvable: label and address both compared exactly (never folded). */
  | 'LABEL_EXACT'
  /** No usable chain label at all: matches nothing, because networks cannot be separated. */
  | 'UNRESOLVED';

export interface AssetSqlMatch {
  /** WHERE fragment with `?` placeholders, in the same order as `params`. */
  sql: string;
  params: unknown[];
  mode: AssetSqlMatchMode;
  family: ChainFamily;
  canonicalChain: string | null;
}

/**
 * Build the chain-aware asset predicate for a D1 query. This is the drop-in replacement for
 * `LOWER(token_address) = LOWER(?)`:
 *
 *   - the NETWORK is part of the match (alias-tolerant, so `solana` still equals `solana-mainnet`, but
 *     Ethereum never equals Base);
 *   - the ADDRESS is folded only for the hexadecimal family, and compared byte-exactly for every
 *     case-sensitive alphabet;
 *   - anything that cannot be resolved fails CLOSED (`1 = 0` / exact-only) instead of widening.
 *
 * It never invents a match, which is the acceptance criterion QA-010 set for all three queries.
 */
export function assetSqlMatch(
  columns: { chainColumn: string; addressColumn: string },
  chainId: unknown,
  address: unknown
): AssetSqlMatch {
  const family = chainFamilyOf(chainId);
  const canonicalChain = canonicalChainId(chainId);
  const label = normalizeChainId(chainId);
  const addr = typeof address === 'string' ? address.trim() : '';
  const chainExpr = sqlNormalizeChainIdExpr(columns.chainColumn);
  const addrCol = columns.addressColumn;

  if (!addr) {
    return { sql: '1 = 0', params: [], mode: 'UNRESOLVED', family, canonicalChain };
  }

  let chainSql: string;
  let chainParams: unknown[];
  let mode: AssetSqlMatchMode;
  const forms = canonicalChainMatchForms(chainId);
  if (forms.length > 0) {
    chainSql = `${chainExpr} IN (${forms.map(() => '?').join(', ')})`;
    chainParams = forms;
    mode = family === 'evm' ? 'CANONICAL_EVM' : 'CANONICAL_EXACT';
  } else if (label) {
    chainSql = `${chainExpr} = ?`;
    chainParams = [label];
    mode = 'LABEL_EXACT';
  } else {
    return { sql: '1 = 0', params: [], mode: 'UNRESOLVED', family, canonicalChain };
  }

  // EVM hex is the only family whose case carries no identity. An unresolved chain with an EVM-shaped
  // address is treated as hex too (that is what `assetKey` does), but only in LABEL_EXACT mode, i.e.
  // the chain label itself must still be equal — no cross-network widening.
  const foldCase = family === 'evm' || (family === 'unknown' && EVM_ADDRESS_RE.test(addr));
  const addrSql = foldCase ? `LOWER(${addrCol}) = LOWER(?)` : `${addrCol} = ?`;
  return { sql: `(${chainSql}) AND (${addrSql})`, params: [...chainParams, addr], mode, family, canonicalChain };
}

/**
 * Composite ASSET identity key: canonical network + address canonicalised by that network's alphabet.
 * Used for in-process maps (price caches, pair de-duplication) that used to key on
 * `${chain.toLowerCase()}:${address.toLowerCase()}` — which merged two distinct Solana mints AND two
 * distinct networks holding the same hex.
 *
 * Returns `null` when no chain label is available: a key that cannot name its network would be exactly
 * the ambiguity QA-008 root A and QA-010 QA009-ASSET are about, so callers must skip rather than guess.
 */
export function compositeAssetKey(chainId: unknown, address: unknown): string | null {
  if (typeof address !== 'string') return null;
  const v = address.trim();
  if (!v) return null;
  const canonicalChain = canonicalChainId(chainId);
  const label = normalizeChainId(chainId);
  const chainPart = canonicalChain ?? (label ? `label:${label}` : null);
  if (chainPart === null) return null;
  const identity = canonicalWalletIdentity(chainId, v);
  if (identity.ok && identity.canonical) return `${chainPart}|id:${identity.canonical}`;
  const family = chainFamilyOf(chainId);
  if (family === 'evm' || (family === 'unknown' && EVM_ADDRESS_RE.test(v))) {
    return `${chainPart}|evm:0x${v.replace(/^0[xX]/, '').toLowerCase()}`;
  }
  return `${chainPart}|raw:${v}`;
}

/**
 * The published asset-identity matrix, mirroring `WALLET_IDENTITY_RULES` for the asset side. Tests
 * assert the implementation against this table, and the QA response report quotes it, so the rule the
 * reviewer can read and the rule the code executes are the same object.
 */
export interface AssetIdentityRule {
  family: ChainFamily;
  networkPartOfIdentity: boolean;
  addressCaseFolded: boolean;
  sqlAddressComparison: string;
  sqlChainComparison: string;
  caseFlipEffect: 'DIFFERENT asset' | 'SAME asset (hex case is not identity)' | 'CHECKSUM_INVALID' | 'MIXED_CASE_INVALID';
  note: string;
}

export const ASSET_IDENTITY_RULES: AssetIdentityRule[] = [
  {
    family: 'solana',
    networkPartOfIdentity: true,
    addressCaseFolded: false,
    sqlAddressComparison: 'token_address = ? (BINARY collation, byte-exact)',
    sqlChainComparison: `${sqlNormalizeChainIdExpr('chain_id')} IN (<aliases of one canonical network>)`,
    caseFlipEffect: 'DIFFERENT asset',
    note: 'THE QA009-ASSET CASE: LOWER() merged the QA009-D pair of distinct mints into one asset.',
  },
  {
    family: 'evm',
    networkPartOfIdentity: true,
    addressCaseFolded: true,
    sqlAddressComparison: 'LOWER(token_address) = LOWER(?)',
    sqlChainComparison: `${sqlNormalizeChainIdExpr('chain_id')} IN (<aliases of one canonical network>)`,
    caseFlipEffect: 'SAME asset (hex case is not identity)',
    note: 'One wallet/asset key per EVM address is preserved, but Ethereum and Base never match each other.',
  },
  {
    family: 'tron',
    networkPartOfIdentity: true,
    addressCaseFolded: false,
    sqlAddressComparison: 'token_address = ? (byte-exact)',
    sqlChainComparison: `${sqlNormalizeChainIdExpr('chain_id')} IN (<aliases of tron>)`,
    caseFlipEffect: 'CHECKSUM_INVALID',
    note: 'TRC20 contract addresses are base58check; a case flip is not a valid address at all.',
  },
  {
    family: 'ton',
    networkPartOfIdentity: true,
    addressCaseFolded: false,
    sqlAddressComparison: 'token_address = ? (byte-exact) or IN (<identity spellings>)',
    sqlChainComparison: `${sqlNormalizeChainIdExpr('chain_id')} IN (<aliases of ton>)`,
    caseFlipEffect: 'CHECKSUM_INVALID',
    note: 'Friendly and raw spellings of ONE account are enumerated by tonIdentityForms() instead of being folded.',
  },
  {
    family: 'cosmos',
    networkPartOfIdentity: true,
    addressCaseFolded: false,
    sqlAddressComparison: 'token_address = ? (byte-exact)',
    sqlChainComparison: `${sqlNormalizeChainIdExpr('chain_id')} IN (<aliases of one cosmos network>)`,
    caseFlipEffect: 'MIXED_CASE_INVALID',
    note: 'bech32 is case-sensitive except for the all-uppercase spelling allowed by BIP-173.',
  },
  {
    family: 'unknown',
    networkPartOfIdentity: true,
    addressCaseFolded: false,
    sqlAddressComparison: 'token_address = ? (byte-exact); nothing is ever folded',
    sqlChainComparison: `${sqlNormalizeChainIdExpr('chain_id')} = ? (the given label, exactly)`,
    caseFlipEffect: 'DIFFERENT asset',
    note: 'Unresolvable chain: exact label + exact address (LABEL_EXACT), or no match at all when the label is absent.',
  },
];
