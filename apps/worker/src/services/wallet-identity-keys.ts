/**
 * QA-010 / QA009-TONSQL — canonical WALLET identity keys: how they are stored and how they are matched.
 *
 * The defect QA reproduced in real SQL
 * ------------------------------------
 * `routes/trustwallet.ts` flags a referral as self-referral fraud when the connecting user's wallet is
 * already bound to another account. After QA-009 (R4) that predicate was chain-aware for CASE, which
 * closed the false positive (a case-flipped Solana address no longer flags an innocent account). The
 * false NEGATIVE stayed: TON accounts are routinely written in two different spellings —
 *
 *   user-friendly  EQAj/DS48LnBwrej+dHmpMiy1efxo8a50uT3ocO12OL0prpL      (base64 or base64url,
 *                                                                          bounceable or not)
 *   raw            0:23fc34b8f0b9c1c2b7a3f9d1e6a4c8b2d5e7f1a3c6b9d2e4f7a1c3b5d8e2f4a6
 *
 * — and no SQL string comparison converts between them, so one account stored friendly and presented
 * raw returned 0 matches where 1 is correct. Being pre-existing did not make it closed.
 *
 * The fix, and why it is split in two
 * -----------------------------------
 * 1. STORE the identity. Migration 0062 adds `trust_wallet_<slot>_key`, holding
 *    `walletIdentityKeyForSlot(slot, value)`: for a checksum-valid address that is
 *    `id:<family>:<canonical bytes>`, one value per wallet regardless of spelling. Every code path that
 *    writes a raw wallet column writes its key in the same statement, so a key can never go stale
 *    relative to the text next to it (a stale key would be a false positive, which is worse than the
 *    bug being fixed).
 * 2. COVER legacy rows without a backfill. Rows written before 0062 have NULL keys, and SQL cannot
 *    compute a canonical TON identity, so the predicate ALSO matches the raw columns — with the TON
 *    column compared against EVERY spelling of the incoming identity (`tonIdentityForms`) instead of one
 *    exact string. NULL never equals a bound parameter, so no COALESCE is needed and the indexes added
 *    by 0062 stay usable.
 *
 * Both halves are fail-safe in the same direction: they can only ever equate spellings of ONE identity,
 * never two different wallets. An invalid or absent value yields no forms at all and the sentinel below
 * is bound instead, so an empty column can never satisfy the match.
 */
import {
  walletIdentityKeyForSlot,
  walletSlotMatchForms,
  type WalletSlot,
} from '../dex/chain-address-identity.js';

export const WALLET_SLOTS: readonly WalletSlot[] = ['evm', 'tron', 'solana', 'ton'];

/** Canonical identity columns added by migration 0062. */
export const WALLET_KEY_COLUMNS: Record<WalletSlot, string> = {
  evm: 'trust_wallet_evm_key',
  tron: 'trust_wallet_tron_key',
  solana: 'trust_wallet_solana_key',
  ton: 'trust_wallet_ton_key',
};

/** The raw text columns those keys are derived from (present since migrations 0001/0016/0023). */
export const WALLET_RAW_COLUMNS: Record<WalletSlot, string> = {
  evm: 'trust_wallet_address',
  tron: 'trust_wallet_tron',
  solana: 'trust_wallet_solana',
  ton: 'trust_wallet_ton',
};

/**
 * Bound in place of a value for a slot the caller did not supply. Without it, an absent slot would bind
 * `''`/NULL and could match rows whose column is empty — a false positive on every account that never
 * connected that chain.
 */
export const WALLET_MATCH_SENTINEL = '__no_wallet_slot__';

export interface WalletSlotValues {
  evm?: string | null;
  tron?: string | null;
  solana?: string | null;
  ton?: string | null;
}

const slotValue = (v: WalletSlotValues, slot: WalletSlot): string | null => {
  const raw = v[slot];
  if (typeof raw !== 'string') return null;
  const t = raw.trim();
  return t.length > 0 ? t : null;
};

/** Canonical identity key per slot; `null` when the slot was not supplied. */
export function computeWalletIdentityKeys(values: WalletSlotValues): Record<WalletSlot, string | null> {
  const out = {} as Record<WalletSlot, string | null>;
  for (const slot of WALLET_SLOTS) {
    const v = slotValue(values, slot);
    out[slot] = v === null ? null : walletIdentityKeyForSlot(slot, v);
  }
  return out;
}

/**
 * `SET` fragment that writes the four key columns next to the four raw columns, with COALESCE semantics
 * identical to the raw columns: a slot the caller did not supply keeps its existing key. Param order
 * matches the fragment order (evm, tron, solana, ton).
 */
export function walletKeyCoalesceSetClause(): { sql: string; paramsOrder: WalletSlot[] } {
  return {
    sql: WALLET_SLOTS.map((slot) => `${WALLET_KEY_COLUMNS[slot]} = COALESCE(?, ${WALLET_KEY_COLUMNS[slot]})`).join(
      ',\n      '
    ),
    paramsOrder: [...WALLET_SLOTS],
  };
}

/** `SET` fragment + params for writing ONE slot's key (the Telegram bot writes one slot at a time). */
export function walletKeyAssignClause(slot: WalletSlot, value: string | null): { sql: string; params: (string | null)[] } {
  return { sql: `${WALLET_KEY_COLUMNS[slot]} = ?`, params: [value === null ? null : walletIdentityKeyForSlot(slot, value)] };
}

/** `SET` fragment that clears every key (the disconnect paths clear the raw columns too). */
export function walletKeyClearClause(): string {
  return WALLET_SLOTS.map((slot) => `${WALLET_KEY_COLUMNS[slot]} = NULL`).join(', ');
}

/**
 * The shared-wallet fraud predicate: `true` when another account already holds the same wallet in the
 * same slot. Canonical keys first (exact, index-usable), then the legacy raw columns with TON expanded
 * to every spelling of the incoming identity. The caller supplies the `id != ?` term and binds its own
 * user id FIRST — the params returned here follow it.
 */
export function buildSharedWalletFraudMatch(values: WalletSlotValues): { sql: string; params: unknown[] } {
  const clauses: string[] = [];
  const params: unknown[] = [];

  // 1) canonical identity keys (rows written since migration 0062)
  for (const slot of WALLET_SLOTS) {
    const key = slotValue(values, slot) === null ? null : walletIdentityKeyForSlot(slot, slotValue(values, slot));
    clauses.push(`${WALLET_KEY_COLUMNS[slot]} = ?`);
    params.push(key ?? WALLET_MATCH_SENTINEL);
  }

  // 2) legacy raw columns (rows written before 0062 have NULL keys)
  const evm = slotValue(values, 'evm');
  clauses.push(`LOWER(${WALLET_RAW_COLUMNS.evm}) = ?`);
  params.push(evm === null ? WALLET_MATCH_SENTINEL : evm.toLowerCase());

  for (const slot of ['tron', 'solana', 'ton'] as const) {
    const v = slotValue(values, slot);
    const forms = v === null ? [] : walletSlotMatchForms(slot, v).legacyForms;
    const col = WALLET_RAW_COLUMNS[slot];
    if (forms.length === 0) {
      clauses.push(`${col} = ?`);
      params.push(WALLET_MATCH_SENTINEL);
    } else {
      clauses.push(`${col} IN (${forms.map(() => '?').join(', ')})`);
      params.push(...forms);
    }
  }

  return { sql: clauses.join('\n         OR '), params };
}

/**
 * Find the account that holds `value` in ANY wallet slot — the inverse direction of the fraud predicate.
 *
 * QA-010 sweep: `services/public-proof.ts` resolved "who owns this wallet?" for the public audit page with
 *
 *     LOWER(COALESCE(trust_wallet_address,'')) = LOWER(?)
 *     OR COALESCE(trust_wallet_solana,'') = ?
 *     OR COALESCE(trust_wallet_ton,'') = ?
 *     OR COALESCE(trust_wallet_tron,'') = ?
 *
 * which is the same defect class from the other side: the TON column was compared against ONE exact
 * string, so a user who stored the raw spelling was not found when the friendly spelling was pasted (and
 * vice versa), and the canonical key columns added by migration 0062 were ignored entirely. The failure
 * direction here is a false NEGATIVE (your own proof looks absent) rather than a false positive, but the
 * cause is identical: SQL cannot convert between address spellings, so the identity has to be stored and
 * the alternatives have to be enumerated.
 *
 * The chain of `value` is unknown at this call site, so every slot is tried with the key that slot's own
 * write path would have stored (`walletIdentityKeyForSlot` — the same function, so keys always agree),
 * plus the legacy text forms for pre-0062 rows. An unusable value fails closed with `1 = 0`.
 */
export function buildWalletLookupMatch(value: unknown): { sql: string; params: unknown[] } {
  const v = typeof value === 'string' ? value.trim() : '';
  if (!v) return { sql: '1 = 0', params: [] };

  const clauses: string[] = [];
  const params: unknown[] = [];
  for (const slot of WALLET_SLOTS) {
    const { key, legacyForms } = walletSlotMatchForms(slot, v);
    clauses.push(`${WALLET_KEY_COLUMNS[slot]} = ?`);
    params.push(key ?? WALLET_MATCH_SENTINEL);

    const col = WALLET_RAW_COLUMNS[slot];
    if (slot === 'evm') {
      // hex has no case identity: the legacy column keeps its LOWER() comparison
      clauses.push(`LOWER(${col}) = ?`);
      params.push(v.toLowerCase());
      continue;
    }
    const forms = legacyForms.length > 0 ? legacyForms : [v];
    clauses.push(`${col} IN (${forms.map(() => '?').join(', ')})`);
    params.push(...forms);
  }
  return { sql: clauses.join('\n             OR '), params };
}
