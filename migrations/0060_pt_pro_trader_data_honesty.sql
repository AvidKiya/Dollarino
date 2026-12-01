-- Migration 0060: Pro-Trader Report (PT-2026-11-29) data-honesty & validation-gate schema
-- Resolves PT-07 (custom strategy validation lifecycle) and PT-08 (copy-trade stats provenance).
-- No destructive change: every column is additive with a safe default, existing rows keep working.

-- ─────────────────────────────────────────────────────────────────────────────
-- PT-07 — Custom strategy validation lifecycle (DRAFT / INVALID / VALIDATED / ACTIVE)
-- A stored strategy is only activatable when its CURRENT code hash matches a passing validation.
-- Editing the code invalidates the previous validation instead of silently inheriting it.
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE user_strategies ADD COLUMN validation_status TEXT NOT NULL DEFAULT 'DRAFT';
ALTER TABLE user_strategies ADD COLUMN validated_code_hash TEXT;
ALTER TABLE user_strategies ADD COLUMN validation_report_json TEXT;
ALTER TABLE user_strategies ADD COLUMN validated_at TEXT;
ALTER TABLE user_strategies ADD COLUMN validation_engine_version TEXT;

CREATE INDEX IF NOT EXISTS idx_user_strategies_validation
  ON user_strategies(user_id, validation_status, updated_at DESC);

-- ─────────────────────────────────────────────────────────────────────────────
-- PT-05 — one MY_AI readiness invariant for every activation door
-- `my_ai_requested` records the user's intent separately from the tradable engine list, so an
-- untrained agent can be reported as "selected but NOT ready" without ever being armed:
-- active_engines_json / user_ai_agents.is_active_for_trading / strategy_key stay clean.
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE bot_configs ADD COLUMN my_ai_requested INTEGER NOT NULL DEFAULT 0;

UPDATE bot_configs
   SET my_ai_requested = 1
 WHERE my_ai_requested = 0
   AND (active_engines_json LIKE '%MY_AI%' OR strategy_key = 'my_custom_ai');

-- An untrained (or still ambiguous) agent must never keep the trading flag: realign existing rows
-- with the invariant that `is_active_for_trading` is a pure function of readiness.
UPDATE user_ai_agents
   SET is_active_for_trading = 0
 WHERE is_active_for_trading = 1
   AND (
        (COALESCE(last_trained_at, '') = '' AND TRIM(COALESCE(training_notes, '')) = '')
     OR system_rules_json LIKE '%"needsClarification":true%'
   );

-- ─────────────────────────────────────────────────────────────────────────────
-- PT-08 — Copy-trade wallet stats provenance
-- 'UNVERIFIED' (legacy default) is resolved at read time by resolveWalletStatsProvenance()
-- into DEMO_SEED / SYNTHETIC_DEMO / USER_CUSTOM_UNVERIFIED. Only HISTORICAL_VERIFIED rows may
-- be presented as a real track record or ranked on a real leaderboard.
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE smart_wallet_traders ADD COLUMN stats_provenance TEXT NOT NULL DEFAULT 'UNVERIFIED';
ALTER TABLE smart_wallet_traders ADD COLUMN verified_tx_count INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_smart_wallet_provenance
  ON smart_wallet_traders(source_type, stats_provenance, is_active);

-- Backfill: brand every pre-existing AUTO_TOP10 row that still carries synthesized samples as
-- synthetic, so no legacy demo seed can be read back as verified performance.
UPDATE smart_wallet_traders
   SET stats_provenance = CASE
         WHEN source_type = 'USER_CUSTOM' THEN 'USER_CUSTOM_UNVERIFIED'
         WHEN stats_provenance = 'UNVERIFIED' THEN 'SYNTHETIC_DEMO'
         ELSE stats_provenance
       END
 WHERE stats_provenance = 'UNVERIFIED';

-- Backfill: existing saved strategies were never validated under the new contract.
UPDATE user_strategies
   SET validation_status = 'DRAFT',
       validated_code_hash = NULL,
       validation_report_json = NULL,
       validated_at = NULL
 WHERE validation_status = 'DRAFT' AND validated_code_hash IS NOT NULL;

-- ─────────────────────────────────────────────────────────────────────────────
-- PT-12 — Unified order schema for MARKET/LIMIT + queue→fill revalidation
-- `schema_version` records which order schema accepted the row, and
-- `validation_report_json` keeps the evidence (reference price, live price at queue time and the
-- symbol-tradability evidence) so a pending order can be re-checked with the SAME rules when it
-- activates. Legacy rows keep schema_version NULL and are revalidated anyway.
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE pending_orders ADD COLUMN schema_version TEXT;
ALTER TABLE pending_orders ADD COLUMN validation_report_json TEXT;

CREATE INDEX IF NOT EXISTS idx_pending_schema_version
  ON pending_orders(status, schema_version);
