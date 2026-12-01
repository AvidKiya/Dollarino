-- QA007 / PT-07 — verdict identity: remember WHAT a stored verdict was about.
--
-- Before this migration a verdict was bound only to `validated_code_hash` (the code text). QA-007
-- proved that saving the identical text with `language: 'visual'` after a Pine validation kept the
-- Pine verdict (`invalidated: false`, still VALIDATED, activate -> 200 `custom_visual`), so one
-- interpreter's proof was consumed by another.
--
-- `validated_code_hash` now stores a semantic FINGERPRINT (code + language + effective timeframe +
-- validator version, see engine/strategy-validation.ts). These two columns keep the interpreter and
-- timeframe the verdict was produced for, which lets the gate answer precisely
-- (STRATEGY_LANGUAGE_CHANGED / STRATEGY_TIMEFRAME_CHANGED / STRATEGY_VALIDATOR_UPGRADED /
-- STRATEGY_CODE_CHANGED) even after the stale report itself has been cleared from
-- `validation_report_json` — the old report is never shown as current, but the reason survives.

ALTER TABLE user_strategies ADD COLUMN validated_language TEXT;
ALTER TABLE user_strategies ADD COLUMN validated_timeframe TEXT;

CREATE INDEX IF NOT EXISTS idx_user_strategies_verdict_identity
  ON user_strategies(user_id, validation_status, validated_language);
