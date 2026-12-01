-- QA-010 / QA009-TONSQL (P2, anti-fraud) — store the CANONICAL wallet identity next to the raw text.
--
-- What QA-010 reproduced in real SQL: the referral anti-sybil predicate in routes/trustwallet.ts
-- compared the four wallet columns as text. After QA-009 (R4) that comparison was chain-aware for case
-- (TRON/Solana/TON exact, EVM folded), which closed the false POSITIVE — a case-flipped Solana address
-- no longer flags an innocent account. The false NEGATIVE stayed open and QA reproduced it:
--
--   stored  trust_wallet_ton = 'EQAj/DS48LnBwrej+dHmpMiy1efxo8a50uT3ocO12OL0prpL'   (user-friendly)
--   incoming                   '0:23fc34b8f0b9c1c2b7a3f9d1e6a4c8b2d5e7f1a3c6b9d2e4f7a1c3b5d8e2f4a6' (raw)
--   -> 0 matches, expected 1: the SAME TON account walked through the duplicate-wallet check.
--
-- No SQL string comparison can convert between TON's spellings (friendly base64 / base64url,
-- bounceable / non-bounceable, raw workchain:hex), so the identity has to be computed in code and
-- STORED. These four columns hold `walletIdentityKeyForSlot(slot, value)` — for a checksum-valid
-- address that is `id:<family>:<canonical bytes>`, i.e. one value per wallet no matter how it was
-- spelled — and the fraud predicate now matches on them.
--
-- Legacy coverage without a backfill: rows written before this migration have NULL keys, so the
-- predicate ALSO keeps matching the raw columns, with the TON column compared against every spelling of
-- the incoming identity (`tonIdentityForms`) instead of one exact string. NULL never equals a bound
-- parameter, so no COALESCE is needed and the indexes below stay usable.

ALTER TABLE users ADD COLUMN trust_wallet_evm_key TEXT;
ALTER TABLE users ADD COLUMN trust_wallet_tron_key TEXT;
ALTER TABLE users ADD COLUMN trust_wallet_solana_key TEXT;
ALTER TABLE users ADD COLUMN trust_wallet_ton_key TEXT;

CREATE INDEX IF NOT EXISTS idx_users_wallet_evm_key ON users(trust_wallet_evm_key);
CREATE INDEX IF NOT EXISTS idx_users_wallet_tron_key ON users(trust_wallet_tron_key);
CREATE INDEX IF NOT EXISTS idx_users_wallet_solana_key ON users(trust_wallet_solana_key);
CREATE INDEX IF NOT EXISTS idx_users_wallet_ton_key ON users(trust_wallet_ton_key);
