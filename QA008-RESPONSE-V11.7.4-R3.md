# Dollarino V11.7.4 — QA-008 Round 3 Response (PT-08 roots A/B/C, evidence reachability, D14 push kit, D12 acceptance plan)

**Date:** 2026-11-30 · **Version:** 11.7.4 · **Tag:** `v11.7.4-qa008-r3`
**Scope decided with the owner:** PT-08 roots A/B/C + the pipeline-reach statement + D14 push kit + Cloudflare/release procedure update + D12 acceptance plan. **No FTU or VD work in this round.**
**Environment:** local + PAPER only. `ALLOW_LIVE_TRADING=false` for every live run (temporarily set in `.dev.vars`, then restored byte-for-byte — sha256 `e0359a0e…fcb25d1` verified identical before and after). No LIVE authorization, no production deploy, no real funds, and **no real on-chain transaction was created, submitted or fetched**.
**Ledger discipline:** FTU-01…09 and VD-01…24 keep their own independent offices and are **not** closed by anything in this round. No QA-accepted historical ID is re-claimed.

QA-008 closed PT-05, PT-07 and QA007-C01 and confirmed the QA-007 PT-08 work (fabricated hashes no longer verify, empty history stays `INSUFFICIENT_HISTORY`, seed rows stay hidden/labelled). PT-08 remained open with three roots. All three are addressed below, each with cause → changed files → before/after → new test → run result, followed by an explicit list of what is still **not** done and **not** tested.

---

## 1) PT-08 root A — canonical NETWORK identity, not chain family

**Cause.** `apps/worker/src/dex/tx-evidence.ts` compared chains with `chainFamilyOf()`. `EVM_IDS` contains both `ethereum`/`1` and `base`/`8453`, so both sides resolved to the family `'evm'` and the guard
`family !== 'unknown' && receiptFamily !== 'unknown' && receiptFamily !== family`
never fired for two *different* EVM networks. Worse, when either side was unresolvable (`chainId: "not-a-real-chain"` → `'unknown'`) the comparison was **skipped entirely**, i.e. unknown chains were treated as compatible with everything. And `const chainId = trade?.chainId ?? opts.chainId ?? ''` used the trader row only as a *fallback* for a sample that carried no chain, so a trader row and a sample naming different networks were never compared at all.

**Changed files.** `apps/worker/src/dex/tx-evidence.ts` (new `CANONICAL_CHAIN_BY_ALIAS`, `canonicalChainId()`, `knownCanonicalChainIds()`, new code `CHAIN_UNRESOLVED`, extended `EVM_IDS`, alias sets normalised, steps 3b + 7 of `verifySourceTradeEvidence`), tests `apps/worker/src/__tests__/qa008-pt08-evidence-roots.test.ts` (new).

**Contract before → after.**
- before: family equality, unresolvable ⇒ check skipped, `opts.chainId` only a fallback.
- after: a **three-way canonical comparison** — sample ↔ trader row (step 3b, evaluated *before* the receipt so the report names the real problem first) and sample/trader ↔ receipt (step 7). `canonicalChainId()` returns `null` for anything unresolvable and `null` on **any** side ⇒ `CHAIN_UNRESOLVED` ⇒ **fail closed**. Aliases of one network still collapse (`ethereum` ↔ `eth` ↔ `mainnet` ↔ `1` ↔ `" 1 "`; `solana` ↔ `mainnet-beta` ↔ `solana_mainnet` ↔ `101`). Distinct networks never collapse, even inside one family: `ethereum` ≠ `base`, `1` ≠ `8453`, `bsc` ≠ `ethereum`, `solana-mainnet` ≠ `solana-devnet`, and each Cosmos-ecosystem chain (`cosmos`, `osmosis`, `injective`, `sei`, `celestia`) is its own network. Bare `devnet`/`testnet` are deliberately **not** aliases of anything (ambiguous across ecosystems). The legacy `900` alias keeps its *family* (so hash-format checking still works) but has **no canonical entry**, so it fails closed instead of silently matching mainnet.

**QA's exact fixtures, before → after.**

| fixture (sample / trader / receipt) | before | after |
|---|---|---|
| `ethereum` / `ethereum` / **`base`** (same wallet, valid EVM hash) | `verified:true, codes:[]` | `verified:false, codes:[CHAIN_MISMATCH]` |
| `ethereum` / **`base`** / `ethereum` | `verified:true` | `verified:false, codes:[CHAIN_MISMATCH]` |
| `1` / **`8453`** / `1` | `verified:true` | `verified:false, codes:[CHAIN_MISMATCH]` |
| `ethereum` / `ethereum` / **`not-a-real-chain`** | `verified:true` | `verified:false, codes:[CHAIN_UNRESOLVED]` |
| trader chain absent / `''` / `900` | `verified:true` | `verified:false, codes:[CHAIN_UNRESOLVED]` |
| **positive control** `ethereum` / `eth` / `1` | `verified:true` | `verified:true` (unchanged) |
| **positive control** `solana` / `101` / `mainnet-beta` | rejected (see §6) | `verified:true` |

Fed through `simulateWalletCopyBacktest` (non-seed row, `stats_provenance='HISTORICAL_VERIFIED'`), QA's A1 case previously returned
`{"status":"OK_VERIFIED","historySource":"ONCHAIN_VERIFIED","dataProvenance":"HISTORICAL_VERIFIED","isHistoricalPerformance":true,"walletStatsVerifiable":true,"verifiedTradeCount":1}`.
It now returns `status:"OK_UNVERIFIED"`, `historySource:"UNVERIFIED_MODEL"`, `dataProvenance:"DEMO_SYNTHETIC"`, `isHistoricalPerformance:false`, `walletStatsVerifiable:false`, `verifiedTradeCount:0`, and `enrichSmartTraderRow()` downgrades the unearned `HISTORICAL_VERIFIED` stamp instead of echoing it back.

**Tests added / result.** `qa008-pt08-evidence-roots.test.ts` → alias collapse table, distinctness table, unresolvable table, the `900` fail-closed case, QA fixtures A1/A2/A3, trader-chain-absent cases, the alias positive controls, the backtest-level A1 case, and a 13-case "one verdict on all three surfaces" matrix (§5). **40/40 pass.**

---

## 2) PT-08 root B — an explicit fee type contract (and the same contract for net/gross)

**Cause.** `isNonNegativeFinite()` / `isPositiveFinite()` did a bare `Number(value)`. `Number(null)`, `Number('')` and `Number(false)` are all `0`, so a fee that was **never supplied** was indistinguishable from a genuine zero fee — and the sample was promoted to `OK_VERIFIED` / `HISTORICAL_VERIFIED` / `isHistoricalPerformance:true`. In addition, `trade?.sourceFeeUsd !== undefined && trade?.sourceFeeUsd !== null` made an explicit `null` on the *sample* mean "no opinion", so the sample fee and the receipt fee were interpreted by **different** rules. The same coercion bug existed in the simulator's cost settings (`clampFinitePct` → `Number(value)`) and in the HTTP route (`Number(body.x ?? 25)`), where `''`/`false` produced a **zero gas fee** and a **zero take-profit** — a free, instantly-profitable simulation.

**Changed files.** `apps/worker/src/dex/tx-evidence.ts` (new `STRICT_NUMERIC_RE`, `parseStrictNumber()`, `inspectFeeUsd()`, `isStrictlyPositiveNumber()`, `StrictNumberRejection` with 10 reasons; `isPositiveFinite` / `isNonNegativeFinite` **deleted**, not deprecated, so no other path can reach them; steps 6, 9, 10 rewritten), `apps/worker/src/dex/smart-copy.ts` (`clampStrictSetting()` replacing `clampFinitePct()`, new exported `parseCopyBacktestSettings()`), `apps/worker/src/routes/copy-trade.ts` (backtest body now goes through the parser; the body is deliberately typed `unknown`), tests as above.

**Contract before → after.**
- before: `Number(v)` then `Number.isFinite(v)`; `null`/`''`/`false` ⇒ `0` ⇒ accepted.
- after: type is inspected **before any coercion**. Rejected with a named reason: `ABSENT` (only `undefined`), `NULL`, `BOOLEAN`, `BIGINT`, `SYMBOL_OR_FUNCTION`, `ARRAY`, `OBJECT`, `EMPTY_STRING`, `NON_NUMERIC_STRING` (`'abc'`, `'0x10'`, `'1,5'`, `'12px'`, `'Infinity'`, `'NaN'`), `NOT_FINITE`; fees additionally `NEGATIVE`. A **genuine numeric `0` is accepted** — that is the positive control QA asked for, and it still verifies end to end with complete evidence. Numeric strings matching `STRICT_NUMERIC_RE` are accepted (documented and bounded: D1/JSON transports carry decimals as text), so `'0.25'` and `'0'` work while `'free'` does not.
- diagnosis is now precise: a fee that is **present but not a number** ⇒ `COST_DATA_INCOMPLETE` only (the report names the real problem); a fee that is **entirely absent** ⇒ `RECEIPT_INCOMPLETE` + `COST_DATA_INCOMPLETE`. Incomplete data can never become `historical verified`.
- sample fee, receipt fee and the net/gross cost inputs are now interpreted **identically** — one contract, one helper.

**QA's exact fixtures, before → after.**

| receipt `feeUsd` | before | after |
|---|---|---|
| `null` | `verified:true` → `OK_VERIFIED` / `HISTORICAL_VERIFIED` | `verified:false`, `code:"COST_DATA_INCOMPLETE"` → `OK_UNVERIFIED` / `DEMO_SYNTHETIC` |
| `''` | `verified:true` | `verified:false`, `COST_DATA_INCOMPLETE` |
| `false` | `verified:true` | `verified:false`, `COST_DATA_INCOMPLETE` |
| deleted (`undefined`) | `verified:false` (already correct) | `verified:false`, `RECEIPT_INCOMPLETE` + `COST_DATA_INCOMPLETE` |
| **positive control** `0` | `verified:true` | `verified:true` (unchanged — a real zero is real) |
| `true` / `{}` / `[]` / `NaN` / `-1` / `'free'` / `'0x0'` | mixed | all `verified:false`, `COST_DATA_INCOMPLETE` |

Fill legs obey the same rule: `priceUsd:true` or `amountUsd:null`/`false`/`{}` ⇒ `FILL_EVIDENCE_MISSING` (a boolean is not a price). Over HTTP, `POST /api/copy-trade/smart-wallets/:id/backtest` with `{"gasFeeUsd":"","slippagePct":null,"swapFeePct":false,"orderSizeUsd":"abc","tp1Pct":""}` now returns exactly the documented defaults (`gasFeeUsd:0.25`, `slippagePct:1.0`, `swapFeePct:0.3`, `roundTripCostPct:2.6`), while `{"gasFeeUsd":0,"slippagePct":0,"swapFeePct":0}` is honoured as a deliberate zero (`roundTripCostPct:0`). Net vs gross stays visible either way (`netPct = grossPct − roundTripCostPct`, `pnlUsd = orderSize·netPct/100 − gasFeeUsd`), and the assumption line the user reads states the real cost.

**Tests added / result.** 26-row coercion table for `parseStrictNumber`, `inspectFeeUsd` matrix, QA fixture B (all three named coercions plus 7 more), the `feeUsd:0` positive control, explicit-`null` sample fee, fill-leg strictness, backtest-level B case, cost-fallback vs deliberate-zero, `parseCopyBacktestSettings` junk/valid/clamp/zero matrices, and net-vs-gross visibility. **40/40 pass** in the new suite; HTTP-level: 3 checks in `reverify-qa008.py`.

---

## 3) PT-08 root C — a Solana signature is 64 bytes, an account address is 32

**Cause.** `BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/` is the character range of a **32-byte public key / account address**, not of a transaction id. A Solana transaction id is the transaction's first signature — an Ed25519 signature of exactly **64 bytes**, i.e. 87–88 base58 characters. Consequence: QA's real 64-byte signature (88 chars) was **rejected**, and a 41-character address-shaped string was **accepted** as a transaction.

**Changed files.** `apps/worker/src/dex/tx-evidence.ts` (`BASE58_ALPHABET`, `BASE58_STRING_RE`, non-throwing `base58Decode()`, `SOLANA_SIGNATURE_BYTE_LENGTH = 64`, `SOLANA_ADDRESS_BYTE_LENGTH = 32`, `isValidSolanaSignature()`, `isValidSolanaAddress()`, `isValidTxHashFormat()` now checks decoded **byte length** for Solana), tests `qa008-pt08-evidence-roots.test.ts` (new) + **the developer's wrong fixtures corrected** in `qa007-pt08-evidence-honesty.test.ts` and `pt08-pt09-copy-simulation.test.ts`.

**The wrong fixture, fixed (QA asked for this explicitly, not just a wider regex).**
- before: `const SOL_TX = '3Jf5Qv8mZqLmKqR6mR3vYqPzQxQzYqPzQxQzYqPzQ'` — 41 base58 chars, decodes to **30 bytes**; and `'5AbcDefGhJkmNopQrStUvWxYz123456789ABCDEFGH'` — 42 chars, **31 bytes**. Both were accepted as transaction ids in two suites.
- after: `SOL_TX = '2GUwupKVab3jcuEso9JdQd9TgKCGzKABi4ZDgPBEjHF85BQM5hd9qFtj5v9xAet5T9csuJycQom7Gc5kdBDuPKzw'` — `sha512('qa008-fixture-signature-1')`, exactly **64 bytes / 88 chars**, base58 round-trip proven in-suite; plus `SOL_TX_2` (a second 64-byte signature) and `SOL_ADDR = '2ZddFsZ6b7bQwWZy81svR5WsAZtCJd1wzSksiWXXQDtK'` (`sha256`, **32 bytes / 44 chars**) as the negative control. Both old values are kept in the suite **as rejected inputs** with their decoded byte lengths, so the mistake cannot silently return.
- These are deterministic local **format** fixtures. **No on-chain existence is claimed for any of them**, and none was submitted to or fetched from any network.

**Byte length, not character length.** An 87-character prefix of a valid signature still decodes to 64 bytes and is therefore still valid — while the 63-byte and 65-byte fixtures are 86 and 89 characters. Any `{n,m}` character range is the wrong test, which is precisely how the old range came to accept an address as a transaction. Asserted in-suite: 63 B ⇒ rejected, 65 B ⇒ rejected, 129 B (two concatenated signatures) ⇒ rejected, `'0OIl'` / `''` / `null` / `42` / `{}` / `0x…` ⇒ `base58Decode` returns `null`.

**Address and signature are separate types.** `isValidSolanaSignature(SOL_ADDR) === false`, `isValidSolanaAddress(SOL_TX) === false`. (Sibling note: `apps/worker/src/routes/trustwallet.ts:94` `isValidSolana` legitimately uses the 32–44 range — it validates an **address**, which is the correct contract for that call site, so it was left alone rather than widened.)

**Format success alone never yields VERIFIED.** A well-formed signature with no receipt ⇒ `NO_RECEIPT`; with a receipt naming another wallet ⇒ `WALLET_MISMATCH`; with a Solana receipt for an Ethereum row ⇒ `CHAIN_MISMATCH`. Format is one of seven independent rules.

**Tests added / result.** base58 decode/round-trip table, signature-vs-address separation, 63/65/129-byte rejections, the 87-char-still-64-bytes case, invalid alphabet/length/type, `NO_RECEIPT` for a perfect hash, and the backtest-level pair (address-shaped ⇒ `TX_HASH_FORMAT_INVALID` and not historical; real 64-byte signature ⇒ `OK_VERIFIED` / `ONCHAIN_VERIFIED` / `isHistoricalPerformance:true`). **40/40 pass.**

---

## 4) Reachability — who is allowed to write evidence (QA's open observation, answered with enforcement)

QA observed, correctly, that the three defects were proven with real fixtures against the real module but that **no public HTTP path was shown to accept a fabricated receipt** — `POST /api/copy-trade/smart-wallets/custom` took only `walletAddress` / `chainId` / `displayName`. Rather than leave that as an argument, the boundary is now **enforced in code and tested over HTTP**.

**The writer path, stated explicitly.**
1. `sourceReceipt` / `sourceTxHash` / `sourceFeeUsd` live on a *sample* inside `smart_wallet_traders.recent_trades_json`.
2. The **only** intended writer of a receipt is the verification pipeline (a fetch-and-prove job that reads a real transaction, its wallet, token, fills and fees from a chain/RPC source and stores the document next to the sample). **That pipeline does not exist yet.** Its absence is recorded in `tx-evidence.ts` as a reachability note next to `TX_EVIDENCE_POLICY_VERSION`.
3. What exists today writes samples **without** evidence: `discoverTop10SmartTraders` (auto top-10 / site picks) and `inspectAndAddCustomWallet` (`apps/worker/src/dex/smart-copy.ts`) both *synthesise* `sampleTrades` from `fetchDexTrendingOverview()` market data — no hash, no receipt. Those rows are stored with `stats_provenance = 'USER_CUSTOM_UNVERIFIED'` (custom) or `DEMO_SEED` (curated), `roi/win/pnl = 0`, and `performanceStatsVerified: false`. Every one of their samples is judged `NO_SOURCE_TX`.
4. Therefore, on every reachable path: **tx hash → absent; wallet → the user's own input, never proven against a chain; token → trending-market symbol/address, not a fill; fills → none; fees → the simulator's documented defaults, not a paid fee.** Any path without real verification stays `unverified`, and the report says so in Persian on the same line as the numbers.

**The linkage a real receipt must satisfy** (all seven, unchanged in intent, tightened in mechanism): same **tx hash format for the claimed network** → same **canonical network** on sample, trader row and receipt → same **wallet** on receipt, trader row and sample → a **block/slot reference** → a **confirmed/finalized status** → a **finite, non-future timestamp** → **both fill legs** (≥1 BUY and ≥1 SELL with real positive prices/amounts) → a **strictly-typed fee**. Token identity is carried by the sample's `tokenAddress`/`symbol` and must match the fills the pipeline records; until a pipeline exists, no token linkage can be proven and nothing is claimed as proven.

**Enforcement added.** `inspectCustomWalletInput()` with `CUSTOM_WALLET_ALLOWED_FIELDS = ['walletAddress','chainId','displayName']` and a 35-entry `EVIDENCE_SMUGGLING_FIELDS` list (`sourceReceipt`, `source_receipt`, `sourceTxHash`, `source_tx_hash`, `sourceFeeUsd`, `sourceWallet`, `fills`, `receipt(s)`, `sampleTrades`, `sample_trades`, `txHash`, `tx_hash`, `sourceTx`, `trades`, `recent_trades_json` + camel/snake variants, `stats_provenance`, `verified_tx_count`, `performanceStatsVerified`, `walletStatsProvenance`, `isHistoricalPerformance`, `roi_7d_pct`, `roi_30d_pct`, `realized_pnl_usd`, `win_rate`, `trades_30d`, `is_bot_filtered`, `safety_discipline_score` + camel variants). Any attempt ⇒ **400 `EVIDENCE_FIELDS_NOT_SETTABLE`** with `rejectedFields` **naming** the offending keys (case-insensitively) and `allowedFields` listing what is accepted — a silently ignored `sourceReceipt` would leave a caller believing evidence can be supplied.

**Proven over HTTP (`scripts/reverify-qa008.py`, 26/26):** nine distinct forgery attempts (a complete well-formed receipt; a real-shaped 64-byte Solana signature as `sourceTxHash`; a receipt-carrying `recent_trades_json`; a `HISTORICAL_VERIFIED` stamp; `roi_30d_pct:214.4` + `win_rate:74.2`; `verified_tx_count`; camelCase `verifiedTxCount`; mixed-case `SourceReceipt`; bare `fills`) — **all 400**, all fields named, **nothing stored** (`customWallets=0` afterwards). A clean 3-field add still returns 200 with `performanceStatsVerified:false`, is stored as `USER_CUSTOM_UNVERIFIED` with `verified_tx_count:0`, and its **4 synthesised samples carry 0 tx hashes and 0 receipts**.

---

## 5) UI / API / report agreement on `verified`

All three surfaces go through **one** function, `verifySourceTradeEvidence`, so they cannot disagree by construction — and that is now pinned by a 13-case matrix (3 positive controls + 10 failures) asserting, per case, that:

| surface | fields asserted |
|---|---|
| per-sample verdict | `verified`, `code` |
| API list row (`enrichSmartTraderRow`) | `verified_tx_count`, `statsVerifiable`, `stats_provenance ≠ HISTORICAL_VERIFIED` when unverified |
| backtest report (what the UI prints verbatim) | `samples[0].verified`, `samples[0].verificationCode`, `verifiedTradeCount`, `unverifiedTradeCount`, `walletStatsVerifiable`, `isHistoricalPerformance`, `historySource`, `dataProvenance`, `status`, `verification.reasonFa` |

Cases: verified EVM / verified Solana-64-byte / verified zero-fee; Ethereum-sample-with-Base-receipt; sample-vs-trader contradiction; unresolvable receipt chain; fee `null` / `''` / `false`; account address as tx id; 63-byte signature; no receipt; no tx hash. **13/13 pass.**

**UI change.** `apps/web/src/components/SmartCopyProHub.tsx` printed the raw enums (`CHAIN_MISMATCH:2`). The report now carries `verification.codeReasonsFa` (`verificationCodeReasonsFa()` in `tx-evidence.ts`) — a Persian reason for **every** code, not just the first failure — and the UI lists each failing code with its explanation. Unknown codes are passed through rather than dropped, so a new failure can never be silently hidden. No colour classes were added: the contrast audit is unchanged at **605 usages / 0 flags**.

---

## 6) Two real defects our own new tests found (reported, not hidden)

1. **Dead chain aliases.** `chainFamilyOf()` normalises its input (`normalizeChainId()` strips separators), so every separator-bearing entry in the alias sets could never match. `mainnet-beta`, `solana-mainnet`, `solana_mainnet`, `arbitrum-one`, `zksync-era` and `cosmos-hub` were **dead**: they resolved to family `unknown` and therefore to `CHAIN_UNSUPPORTED_FOR_VERIFICATION`. All sets are now built through `toAliasSet()` in normalised form, and an invariant test asserts that every resolvable canonical alias also has a known family (53 aliases checked) — so the two tables cannot drift apart again.
2. **Root package.json was not a version-sync target.** `scripts/sync-version.mjs` never patched `package.json`, and `scripts/build-android.mjs` reads the Android bundle version from it. After the 11.7.4 bump the bundle was stamped **11.7.3** while every other surface said 11.7.4 — caught only by `section10-security-and-surfaces.test.ts`. Fixed at the cause: `sync-version.mjs` now patches `package.json`, and `version-guard.mjs` guards it (`Root package.json version`). Two probe scripts had the same class of bug and were fixed: `smoke-v1173-pt.py` had `RELEASE_VERSION = "11.7.3"` hardcoded (a false FAIL on every bump) and `reverify-qa007.py` pinned `"1.0.0-qa007-pt08"` — both now read the value from the shipped source, which also makes the check stronger (the report must expose the version the *code* declares).

**Legacy expectations migrated, never reverted.** `qa007-pt08-evidence-honesty.test.ts`: `{feeUsd: NaN}` asserted `RECEIPT_INCOMPLETE`, which encoded the imprecise pre-fix diagnosis — it is now a separate case asserting `COST_DATA_INCOMPLETE` for a present-but-invalid fee and both codes for an absent one; and the policy-version assertion moved to `1.1.0-qa008-pt08`. `reverify-qa007.py`: its PT-08 request body carried a fabricated `sampleTrades` array and expected 200 (the field was silently ignored) — it now expects **400 with the field named**, then re-adds the same wallet cleanly and asserts it stays unverified. QA-007's intent ("fabricated hashes must not buy verification") is satisfied more strongly: they cannot even be submitted.

---

## 7) Where we went beyond the reviewer's suggestions

QA framed its proposals as "my suggestion — please improve/complete them". Completed as follows:

- **A:** QA suggested comparing canonical network ids. We added a *three-way* comparison (sample/trader/receipt) rather than the two-way one implied, put the trader↔sample check **before** the receipt check so the primary code names the real problem, and made unresolvable fail closed on **all three** sides (QA's example only covered the receipt).
- **B:** QA suggested rejecting `null`/`''`/`false` before coercion. We replaced the two coercion helpers outright (deleted, not deprecated), gave every rejection a **named reason** for reports, applied the same contract to fill prices/amounts, to the *sample* fee, and to the simulator's cost settings **and the HTTP request body** (QA's note covered sample fee, receipt fee and net/gross interpretation — the route-level `Number(body.x ?? 25)` coercion was the same bug in a fourth place and is now gone).
- **C:** QA suggested decoding base58 and requiring 64 bytes. We separated address (32 B) from signature (64 B) as distinct exported predicates, proved in tests that **character length is not the criterion** (87 chars ⇒ still 64 B; 86 and 89 chars ⇒ 63 and 65 B), corrected **both** wrong fixtures in **two** suites while keeping the old values as rejected inputs, and left `trustwallet.ts`'s address-range check alone because it validates an address, not a tx.
- **Reachability:** QA asked the report to state the writer path. We additionally **enforced** it (allow-list + named rejection + 9 HTTP forgery attempts refused) so the statement is testable rather than descriptive.
- **Explanation:** not requested — added `codeReasonsFa` so no user ever sees a bare enum as the only explanation of why a history stayed unverified.

---

## 8) Gates (all green)

| gate | result |
|---|---|
| `npm run typecheck` (core, worker, web) | **exit 0**, no diagnostics |
| `npm run version:guard` | **exit 0**, "✓ All surfaces on **11.7.4**" (now including root `package.json`) |
| `npm test` (isolated, `--maxWorkers=1`) | **exit 0** — core **30/2**, web **8/2**, worker **346/53** ⇒ **384 tests / 57 files** (QA-007 R2: 342/56) — `exports/TEST-QA008R3.txt` |
| new / updated suites | `qa008-pt08-evidence-roots` **40/40** (new) · `qa007-pt08-evidence-honesty` **26/26** (fixtures corrected, 1 case migrated, +1 case) · `pt08-pt09-copy-simulation` · `smart-copy-v2` — all green |
| `npm run build:android` | **exit 0**, 115 web/UI files, `android-bundle-meta.json` = **v11.7.4**, 45 assets |
| `node scripts/build-extensions.mjs` | **exit 0**, chrome/edge/firefox manifests **11.7.4**, 14 members each; written as **new** `-v11.7.4.zip` names |
| frozen-artifact protection | `sha256 -c` over all **18** R2 artifacts (ZIPs, bundles, manifest): **0 changed** |
| contrast audit | **605 usages / 0 flags** |
| D1 migrations | **61/61** applied to a **fresh** local state (`.wrangler/state-qa008r3`), `0001_init.sql` → `0061_qa007_strategy_verdict_identity.sql`, read back from `d1_migrations` — `exports/MIGRATIONS-QA008R3.txt` |
| live PAPER smoke (`smoke-v1173-pt.py`, `wrangler dev --local` :8799) | **26/26**, exit 0 — `exports/SMOKE-QA008R3.txt` |
| independent probe, QA-007 (migrated) | **23/23**, exit 0 — `exports/REVERIFY-QA007R3.txt` |
| independent probe, **QA-008 (new)** | **26/26**, exit 0 — `exports/REVERIFY-QA008R3.txt` |
| live HTTP checks total | **75 checks, 0 failures** |
| `/api/health` | `{"ok":true,"version":"11.7.4","release":"V11.7.4","assetVersion":"1174","buildSurface":"worker"}` |

`TX_EVIDENCE_POLICY_VERSION` = **`1.1.0-qa008-pt08`** (was `1.0.0-qa007-pt08`); `COPY_BACKTEST_SIMULATOR_VERSION` = `2.1.0-qa007-pt08` (unchanged — the simulator's *contract* did not change, only its input parsing). Both are exposed on every report and both probes assert the value **read from source**, not a hardcoded string.

---

## 9) NOT done / NOT tested (explicit)

1. **No real verification pipeline exists.** No receipt was ever fetched from Solana, an EVM chain, Tron, TON or Cosmos. Consequently **"a real wallet with real history is correctly VERIFIED" is still untested end to end** — what is tested is the accept/reject contract against valid- and invalid-shaped fixtures. The first real pipeline run must re-prove the positive path with live data.
2. **No on-chain activity of any kind:** no transaction created, signed, submitted, or read; no RPC/node calls; no real funds; PAPER only.
3. **`git push` was not performed** (owner-executed by decision). The public remote is still at `e860ae41…` and the new tag is absent from it until the owner runs the kit in `D14-PUSH-KIT-QA008R3.md`.
4. **No production deploy**, no Cloudflare Pages/Workers publish, no D1 remote migration (`--remote` never used).
5. **D12 device acceptance not performed** — no real device, keyboard, or extension install in this environment. The concrete plan is `D12-ACCEPTANCE-PLAN-QA008R3.md`.
6. **No browser exists in this sandbox**, so the UI change (`codeReasonsFa` rendering) is verified by typecheck + the data contract + tests, **not** by a rendered DOM/visual pass.
7. **No Gradle/APK build** — only the Android asset bundle was synced.
8. **FTU-01…09 and VD-01…24 untouched** (out of the agreed scope), including VD-06/VD-13 which remain partial-verified from earlier rounds.
9. `TON` hash format remains deliberately loose (base64-ish) and is **never** sufficient on its own; it was not tightened this round and is not claimed as verified behaviour.
10. The `'900'` legacy Solana alias is intentionally left without a canonical identity: it fails closed. If a real source ever emits `900` for mainnet, that source must be mapped explicitly rather than the alias being widened.

---

## 10) D14 — release identity (PARTIAL, owner action required)

Local identity is proven and reproducible: bundle → tag → tree, byte-for-byte. What remains open is **only** the public remote. The owner executes:

- `D14-PUSH-KIT-QA008R3.md` — exact commands, the fresh bundle for this round, and the verification steps to run after the push.
- `DRIVE-HANDOFF-PROCEDURE.md` — updated Cloudflare/release procedure (build → gates → tag → package → verify → Drive → push), including the new rule that the root `package.json` is a version surface and that frozen artifacts are never repacked.

Until the push lands, D14 stays **PARTIAL** and no claim is made that the public repository matches this release.

## 11) D12 — real-device acceptance (PARTIAL, plan delivered)

`D12-ACCEPTANCE-PLAN-QA008R3.md` contains a concrete, checkable acceptance plan: keyboard/navigation passes, extension install on Chrome/Edge/Firefox from the shipped ZIPs, Android asset bundle behaviour, and the exact evidence to capture for each item. Nothing in it was executed here.

---

## 12) Files changed in this round

**Source (5):** `apps/worker/src/dex/tx-evidence.ts` · `apps/worker/src/dex/smart-copy.ts` · `apps/worker/src/routes/copy-trade.ts` · `apps/web/src/components/SmartCopyProHub.tsx` · version surfaces (`apps/worker/src/version.ts`, `apps/web/src/lib/version.ts`, `apps/web/public/sw.js`, `package.json`, 3 extension manifests, `apps/android/app/build.gradle.kts`).
**Tests (3):** `apps/worker/src/__tests__/qa008-pt08-evidence-roots.test.ts` (new, 40) · `qa007-pt08-evidence-honesty.test.ts` (fixtures corrected, +1 migrated case) · `pt08-pt09-copy-simulation.test.ts` (fixture corrected).
**Scripts (4):** `scripts/reverify-qa008.py` (new) · `scripts/reverify-qa007.py` (migrated + source-derived versions) · `scripts/smoke-v1173-pt.py` (version pin removed) · `scripts/sync-version.mjs` + `scripts/version-guard.mjs` (root `package.json`).
**Rebuilt artifacts (tracked):** `apps/web/public/downloads/dollarino-extension{,-chrome,-edge,-firefox}.zip` (11.7.4) · `apps/android/app/src/main/assets/public/**` (v11.7.4 bundle).
**Docs:** `DEV-WORKLOG.md` (DEV-012) · this report · `D14-PUSH-KIT-QA008R3.md` · `D12-ACCEPTANCE-PLAN-QA008R3.md` · `DRIVE-HANDOFF-PROCEDURE.md` · `OPEN-ITEMS-LEDGER.md`.
**Migrations:** none added — this round changed no schema (still **61**).
