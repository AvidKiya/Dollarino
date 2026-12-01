# Dollarino V11.7.3 — QA-007 Round 2 Response (PT-05, PT-07, PT-08, QA007-C01, light mode, readability, D14, D12)

**Date:** 2026-11-30 · **Version:** 11.7.3 (kept, per decision `keep_1173` — artifacts repackaged, never bumped)
**Release identity (D14):** git tag `v11.7.3-qa007-r2` (exact commit SHA recorded in the standalone `RELEASE-MANIFEST-V1173.json` under `gitIdentity`), 610 tracked files.
The complete project ZIP is **the git tree verbatim** (membership = `git ls-files`), so commit + tag + manifest sha256 are one correspondence proof.
**Environment:** local + PAPER only. `ALLOW_LIVE_TRADING=false` in every run. No LIVE authorization, no production deploy, no real funds. FTU-01…09 and VD-01…24 ledgers were **not** touched by these fixes and remain open for independent acceptance.

---

## 1) PT-05 — explicit MyAI OFF must survive every read

**Cause.** `syncMyAiActiveFlagToReadiness()` derived the stored switch from eligibility (`shouldBeActive = readyForTrading ? 1 : 0`). Becoming eligible therefore *switched the agent on*, and because `GET /api/my-ai` read `agent` before the sync and `readiness` after it, one response contradicted itself (`is_active_for_trading: 0` next to `isActiveForTrading: true`); the second GET then showed `1`. A READ could arm the bot.

**Changed files.** `apps/worker/src/engine/my-ai-readiness.ts`, `apps/worker/src/routes/my-ai.ts`, `apps/worker/src/engine/exclusive-engine.ts`, `apps/worker/src/engine/bot-do.ts`; tests `apps/worker/src/__tests__/qa007-pt05-sticky-off.test.ts` (new, 9 tests) + existing `pt05-myai-unified-readiness.test.ts` (8 tests, passing).

**Contract before → after.**
- before: `GET /api/my-ai` could write `is_active_for_trading=1`; `readiness.isActiveForTrading` ≠ `agent.is_active_for_trading`.
- after: three separate axes — `readyForTrading` (eligibility), `my_ai_requested` (intent), `is_active_for_trading` (armed switch); `effectiveActive = armed && readyForTrading` is the only value executors act on (`bot-do.ts` arms `MY_AI` only on it). Repair is **disarm-only** (`enforceMyAiArmedInvariant` writes 0 when armed-but-ineligible, never 1), so a read can remove risk but never add it. `GET /api/my-ai`, `GET /api/trading/dashboard` and `POST /api/trading/engines` all echo `armedByUser` / `effectiveActive` and agree.

**Tests added / result.** QA's exact repro as a test: train → `activate {active:false}` → two GETs → refresh → dashboard, all still OFF (flag 0, `effectiveActive:false`, `activeEngines` without `MY_AI`, `readyForTrading:true`); re-arming requires an explicit action; armed-but-untrained row is disarmed by a read; armed agent that becomes contradictory is disarmed; reset clears intent; engine selector arm/disarm consistent; unit proof the invariant never writes 1 (incl. missing row). **9/9 + 8/8 pass**; smoke `QA007-PT05 explicit OFF survives two GETs + dashboard` PASS over HTTP.

---

## 2) PT-07 — validation verdict must bind language + effective timeframe + validator version

**Cause.** The verdict was bound to a hash of the code text only. Saving the same text with `language:'visual'` kept the Pine verdict (`invalidated:false`, activate → 200 `custom_visual`) although `/strategies/evaluate` on that text as visual returned `valid:false`.

**Changed files.** `apps/worker/src/engine/strategy-validation.ts`, `apps/worker/src/routes/trading.ts`, `migrations/0061_qa007_strategy_verdict_identity.sql` (adds `user_strategies.validated_language`, `.validated_timeframe` + `idx_user_strategies_verdict_identity`; now applied locally: **61/61**); tests extended in `apps/worker/src/__tests__/pt07-strategy-validation-lifecycle.test.ts` (9 → 18 tests).

**Contract before → after.**
- before: `validated_code_hash` = sha256(code); language/timeframe switches invisible to the gate.
- after: `STRATEGY_FINGERPRINT_SCHEMA='pt07-fp-2'`; `computeStrategyFingerprint({code, language, timeframe, validatorVersion})` = sha256 of normalized JSON (language/timeframe lower-cased, code **not** trimmed — the evaluator sees the exact text); `validated_code_hash` stores that fingerprint (bare `codeHash` still reported for diagnostics); the verdict's language/timeframe persist in the 0061 columns. `resolveStrategyStaleReason()` precedence: `REPORT_MISSING → NONE/REPORT_INCONSISTENT → VALIDATOR_VERSION → LANGUAGE → TIMEFRAME → CODE`, consulting the persisted columns **before** the (deliberately nulled) report; gate codes `STRATEGY_LANGUAGE_CHANGED`, `STRATEGY_TIMEFRAME_CHANGED`, `STRATEGY_VALIDATOR_UPGRADED`, `STRATEGY_VERDICT_STALE`, `STRATEGY_CODE_CHANGED`; stale ⇒ status DRAFT, report withheld, disarmed. Name/description-only edits do **not** invalidate. `GET /strategies` rows echo `code_fingerprint`, `validation_fingerprint_matches`, `validation_stale_reason`, `validation_stale_code`, `validated_language`, `validated_timeframe`.

**Tests added / result.** QA repro (pine → visual invalidates + disarms + 409 on re-activate + list echoes LANGUAGE), reverse flip and python identity, timeframe 15m→1h invalidates as TIMEFRAME (not CODE) and re-validates cleanly, validator upgrade invalidates (modelled as what an upgrade leaves behind: older fingerprint + older report + older engine version), name-only edit keeps ACTIVE and armed, whitespace-only code change invalidates, fingerprint unit tests (4 inputs bind, case/whitespace noise ignored, deterministic, ≠ bare code hash), stale-reason precedence unit tests, `invalidateStrategyOnSemanticChange` no-op proofs. **18/18 pass**; smoke PT-07 rows PASS (create DRAFT → validate VALIDATED → activate 200 → edit stale → 409 STRATEGY_CODE_CHANGED).

---

## 3) PT-08 — "verified/real" must come from evidence, DEMO_SEED never renders as واقعی

**Cause.** `verified` was inferred from hash-string shape/length; curated seed wallets (e.g. `5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1`, "Solana Alpha Whale #1", roi 214.4 / win 74.2 / PnL 184,200) wore the green «واقعی» badge, and a stored `stats_provenance='HISTORICAL_VERIFIED'` stamp was echoed back without proof — a seed could launder itself into the verified ranking by writing one column.

**Changed files.** `apps/worker/src/dex/tx-evidence.ts` (new shared contract), `apps/worker/src/dex/smart-copy.ts` (`resolveWalletStatsProvenance` hardened this round: the `HISTORICAL_VERIFIED` claim is now *earned* — ≥1 sample, every sample receipt-verified, wallet not a curated seed — otherwise downgraded to `ONCHAIN_UNVERIFIED`; a curated seed stamping HISTORICAL_VERIFIED is forced back to `DEMO_SEED`), `apps/web/src/components/SmartCopyProHub.tsx` + `apps/web/src/lib/types.ts` (badges/rank/dimming), tests `apps/worker/src/__tests__/qa007-pt08-evidence-honesty.test.ts` (new, 25 tests) + migrated `pt08-pt09-copy-simulation.test.ts`, `smart-copy-v2.test.ts`.

**Contract before → after.**
- before: sample `verified` ≈ hash looked long/hex; no receipts; demo seeds ranked as real.
- after: `TX_EVIDENCE_POLICY_VERSION='1.0.0-qa007-pt08'`, `receiptRequired:true`. A sample is verified only when chain family resolves **and** hash format matches that family **and** a `sourceReceipt` carries `chainId/wallet/blockRef/status∈{CONFIRMED,FINALIZED}`/finite non-future `timestamp`/finite `feeUsd`/`fills[]` with ≥1 BUY and ≥1 SELL (finite positive amounts), receipt family == sample family, receipt+sample wallet == trader wallet. 12 `TxVerificationCode`s (`NO_RECEIPT`, `TX_HASH_FORMAT_INVALID`, `WALLET_MISMATCH`, `CHAIN_MISMATCH`, `RECEIPT_NOT_CONFIRMED`, `RECEIPT_INCOMPLETE`, `TIMESTAMP_INVALID`, `FILL_EVIDENCE_MISSING`, `COST_DATA_INCOMPLETE`, `NO_SOURCE_TX`, `CHAIN_UNSUPPORTED_FOR_VERIFICATION`, `VERIFIED`). `isHistoricalPerformance = (all samples verified, non-empty) && walletStatsProvenance==='HISTORICAL_VERIFIED'`; `statsVerifiable` additionally requires `!isDemoSeed`; `isDemoSeed = statsProvenance==='DEMO_SEED' || wallet ∈ CURATED_SMART_SEEDS`. Report adds `verification:{policyVersion,receiptRequired,codes,reasonFa}` + per-sample codes. UI: `is_bot_filtered===1` no longer yields «واقعی» (neutral bot-filtered pill); badges `trader-badge-verified|demo|unverified`; demo rows hidden unless `toggle-demo-traders` and always sorted last (evidence rank precedes every `sortBy`); unverified numbers dimmed with a provenance note; `copy-backtest-verification` panel shows policy/codes/reason.

**Tests added / result.** 12 evidence rejections (fake hashes, missing receipt, wallet mismatch, PENDING/FAILED, incomplete receipt, BUY-only fills, non-finite/negative fee, future/garbage timestamp, chain mismatch, unsupported chain, missing hash), EVM cross-check, FINALIZED accepted, the 9-case acceptance matrix (`isHistoricalPerformance===false` everywhere), single OK_VERIFIED path, DEMO_SEED override, curated-seed laundering attempt (seed stamping HISTORICAL_VERIFIED → still `DEMO_SEED`, `statsVerifiable:false`, simulator warns), unearned stamp on a normal wallet downgraded, `verified_tx_count` honesty, leaderboard/discovery shape. **25/25 + 8/8 + 4/4 pass**; smoke `QA007-PT08 discovery rows carry honest provenance` PASS with **18 real rows, 0 demo-lies, 0 missing provenance**.

---

## 4) QA007-C01 — one error contract for every manual-order refusal

**Cause.** `marginMode:"INVALID"` answered `400 {"error":"حالت مارجین باید ISOLATED یا CROSS باشد."}` — no `code`, no `schemaVersion`, no `violations[]` — while sibling refusals carried the full PT-12 contract.

**Changed files.** `apps/worker/src/engine/order-schema.ts`, `apps/worker/src/routes/trading.ts` (`manualOrderSchemaRefusal()` now backs *every* early refusal of `validateAndPrepareManualOrder`, and both `/orders/preview` and `/orders/manual` spread it); tests `apps/worker/src/__tests__/qa007-c01-order-error-contract.test.ts` (new, 9 tests incl. a 76-cell matrix).

**Contract before → after.**
- before: bare `{error}` for field-level refusals.
- after: every refusal = `{ok:false, status, code, error, schemaVersion:'2.0.0-pt12', violations:[{field,code,messageFa,detail?}], detail?}` with `error === violations[0].messageFa`; new codes `MARKET_TYPE_INVALID`, `ORDER_TYPE_INVALID`, `MARGIN_MODE_INVALID`, `MARGIN_PCT_OUT_OF_RANGE`, `SYMBOL_OR_DIRECTION_INVALID`, `LEVERAGE_NOT_ALLOWED_SPOT`, `LEVERAGE_OUT_OF_RANGE` (+ existing `SPOT_SHORT_FORBIDDEN`); documented check order `marketType > orderType > marginMode > symbol/direction > marginPct`; one refusal per request; nothing ever reaches `pending_orders`. Valid values still accepted: `marginMode` is normalized (case/whitespace), omitted/blank falls back to the user default, a valid `CROSS` order persists `bot_configs.margin_mode='CROSS'`.

**Tests added / result.** matrix = preview + manual × MARKET + LIMIT × 19 bad payloads (the QA repro included) each asserting status 400 + full contract + zero pending rows; byte-identical refusal body across both endpoints; check-order pinning; normalization/fallback positives; CROSS honoured + persisted; Persian sentence present on every refusal; always JSON 4xx, never 500/HTML. **9/9 pass (76 matrix assertions)**; smoke `QA007-C01 marginMode=INVALID` PASS over HTTP.

---

## 5) Light mode — separate light variants for dark artwork, dark mode untouched

**Cause.** All in-app artwork was drawn for the cosmic look (near-black canvases, neon strokes). On the paper surface those canvases read as black holes and neon strokes lose contrast.

**Changed files / artifacts.**
- `scripts/make-light-assets.py` (new, reproducible): derives 31 light siblings by inverting the luminance axis in HLS (hue + alpha preserved, saturation ×0.90): dark canvas L≈0.10 → L≈0.90, neon stroke L≈0.80 → deep stroke L≈0.20. Originals are never modified, so **dark mode stays byte-identical**.
- 31 new files `apps/web/public/images/**-light.webp|.jpg` (incl. all 11 `images/transparent/*-3d-light.webp`).
- `apps/web/src/lib/themed-assets.ts` (new): registry + `getLook/useLook/subscribeLook` (same state `App.tsx` persists, broadcast as `dollarino:look`), `lightVariantOf`, `resolveThemedAsset(url, look)` — dark look always returns the untouched original.
- `apps/web/src/components/ThemedImg.tsx` (new): drop-in `<img>`; 24 call sites converted across AdminPage, FaqPage, OverviewPage, OnboardingAcademyModal, PromoBannerCarousel, DexTrustPage, TrustWalletConnectInline, MyAiPage, SubscriptionPage (incl. the share-image download handler), SupportModal, LandingLiveProofHub, LandingPage, TradingViewAlertsHub.
- `apps/web/src/App.tsx`: dispatches `dollarino:look` on every theme apply.

**Decision recorded:** the two CSS card surfaces `.ios-wallet-card` / `.ios-vault-card` remain dark in both looks on purpose — they are premium "physical card" surfaces with white text (high contrast in either theme); swapping their artwork under a 0.88 dark gradient would muddy them. Brand marks (`logo.png`, `icons/*`, og/social images) are identity, not surface decoration, and were left untouched. Everything else dark that surfaces on themed pages now swaps.

**Result:** light look renders light artwork everywhere artwork is content; dark look file-for-file identical to before (registry returns originals). Android bundle now carries the variants (115 bundled web files).

---

## 6) Readability audit — every page, both looks; targeted fixes only

**Method (no browser exists in this environment, so the audit is computed the way QA computed VD-06 — from source colors):** `scripts/audit-text-contrast.py` resolves, for all **605** literal text-color usages in `apps/web/src`, the surface each one sits on (same-className `bg-*` first, else nearest ancestor surface via a JSX tag stack; themed surfaces evaluated in **both** looks, fixed surfaces in their own look; `dark:text-*` pairs and existing per-theme CSS overrides respected) and measures WCAG contrast against `--bg/--panel` of each look. Result saved to `AUDIT-CONTRAST-QA007.txt`.

**Before:** 40 (class, look) pairs below 4.5:1 without an override — e.g. `text-amber-400` 1.50:1, `text-white` on light panels 1.00:1, `text-[#34D399]` 1.73:1, `text-sky-400` 1.92:1, plus the QA-measured VD-06 pairs (white on the emerald button gradient 2.54–3.77:1, amber presets ~1.5:1) and the Pine editor gutter digits 3.36:1.

**Fixes (targeted, no theme-token refactor):**
- `index.css` QA007-CONTRAST-OVERRIDES block: light-look-only overrides, each guarded so elements painting their own opaque background (tiles/chips/gradients/`.btn-*`) keep designed colors: `:not([class*='bg-'])` plus explicit translucent-tint selectors; `text-white`→ink, `text-white/α`→ink α, `bg-white/α` strips→light tint with ink text, 11 same-hue families remapped to ≥4.5:1 shades (amber→#92400e/#b45309, emerald→#047857, blue→#1d4ed8, sky→#0369a1, violet→#6d28d9, …).
- VD-06 buttons: `.btn-lime` / `.btn-emerald` gradient deepened `#10b981→#059669` ⇒ `#047857→#065f46` (white text 5.5–7.7:1), exactly the direction QA proposed.
- `PineEditorDock.tsx`: gutter digits `#4b6491` → `#728bb6` (5.6:1 on the editor surface).

**After:** scanner reports **0 flagged pairs** in either look (`AUDIT-CONTRAST-QA007.txt`). Dark look untouched by construction (every override is `html.theme-light`-prefixed; the single dark-side gutter literal was fixed in place for both looks because that editor surface is intentionally dark in both).

---

## 7) D14 — release identity

**State:** the project is now a git repository: annotated tag `v11.7.3-qa007-r2` on `main` (commit SHA in the standalone manifest), 610 tracked files (`.dev.vars` excluded by `.gitignore`; only `.dev.vars.example` is tracked). The complete ZIP is built from `git ls-files` verbatim, so ZIP ⇔ commit ⇔ tag is one proof chain; manifest carries commit + tag + every artifact sha256.

**Not done (stated explicitly):** the commit/tag are **local**. Pushing to `github.com/AvidKiya/Dollarino` requires credentials this environment does not hold (no GitHub connector, no token, no `~/.git-credentials`). The old public `main` (`e860ae41…`) therefore still predates QA-007; QA's 69-differ/52-missing list is answered by *this* tree, and the push is one authenticated command away (`git push origin main v11.7.3-qa007-r2`). Awaiting your decision on how to authenticate (see final question).

---

## 8) D12 — mobile / native acceptance

**Done here:** Android asset bundle rebuilt from the new web build (`scripts/build-android.mjs --skip-web-build`, 115 bundled files incl. light variants); extension ZIPs rebuilt for chrome/edge/firefox from the same tree; responsive/safe-area CSS untouched by this round (no layout regressions introduced — typecheck/build/tests green).

**Not done (stated explicitly):** installed-APK runs on a physical device, real-extension sessions, and the device/keyboard/portrait/landscape/touch/safe-area acceptance matrix require hardware and a human; they remain **open** in the D12 ledger with this round's rebuilds as the artifacts to accept against. No claim of device acceptance is made.

---

## 9) Execution results (this round, local + PAPER)

| gate | result |
|---|---|
| `npm run typecheck` (core, worker, web) | exit 0, no diagnostics |
| `npm test` (core + web + worker) | exit 0 — worker **52 files / 304 tests**, all green (`TEST-QA007R2.txt`) |
| new suites | pt05-sticky-off 9/9 · pt07 lifecycle 18/18 · c01 contract 9/9 (76 matrix asserts) · pt08 evidence 25/25 · pt08-pt09 8/8 · smart-copy-v2 4/4 · pt05-unified 8/8 |
| `npm run build` (version-guard + core + web) | green, "✓ All surfaces on 11.7.3" |
| extensions (chrome/edge/firefox) | rebuilt, hashes in manifest |
| android bundle | 115 files synced |
| D1 local | 61/61 migrations applied (`.wrangler/state-pt113`, demo data preserved) |
| live smoke (`scripts/smoke-v1173-pt.py`, local worker, PAPER) | **26/26** incl. 3 new QA-007 HTTP checks (`SMOKE-V1173-QA007R2.txt`) |
| contrast audit | 605 usages → 0 flags (`AUDIT-CONTRAST-QA007.txt`) |
| gates summary | `VERIFY-QA007R2.txt` |

## 10) Ledgers kept separate

FTU-01…09 and VD-01…24 were **not** auto-closed. VD-06's measured contrast pairs are fixed (section 6) but VD-06 as a design item stays open for QA's independent acceptance; VD-13's honesty half is covered by PT-08 and likewise stays open until QA re-observes. Prior reports unchanged.

## 11) Delivery

Artifacts (sha256 in `RELEASE-MANIFEST-V1173.json`, section `artifacts` + `gitIdentity`): complete project ZIP (git-tree verbatim), Android Studio project ZIP, 3 extension ZIPs, QA-007 R2 evidence ZIP, this report, manifest, test/smoke/verify/audit logs — uploaded to the same Google Drive folders as V11.7.3; previous R1 copies renamed `[SUPERSEDED-QA007-R1] …`. `.dev.vars` never zipped or uploaded (sweep: only `.dev.vars.example` tracked/packed).
