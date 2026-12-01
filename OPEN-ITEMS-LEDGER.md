# OPEN-ITEMS LEDGER — Dollarino (living document)
**Owner of this file:** development side. **Source QA ledger:** `Dollarino-Open-Items.md` (QA-007 / V11.7.3, handoff v1.8).
**Last updated:** 2026-11-30 (QA-008 round 3) · **Round:** QA008-R3 · **Version:** 11.7.4 · **Mode:** local account + PAPER only (`ALLOW_LIVE_TRADING=false`, no deploy, no real money).
**Source QA ledger for this round:** `Dollarino-QA-Handoff-3.md` **v1.9** (QA-008 = lines 13–167, §5 = PT-08 roots A/B/C) + `Dollarino-QA-008-Issues.csv` + `Dollarino-Open-Items-2.md`.

Namespaces are kept separate exactly as QA requires: **FTU, PT, VD, D and QA007-C are never merged, and no ledger is closed because another one closed.**
Status vocabulary used here:
- `CODE-COMPLETE / AWAITING QA` — fixed in code with per-ID evidence; only an independent QA re-observation can close it.
- `OPEN` — no fix claimed this round.
- `PARTIAL` — part of the acceptance criterion is met, the rest is explicitly listed.
- `OWNER-DEFERRED` — cannot be completed in this environment; the owner chose to defer it (see Decision log).

---

## A. QA-007 round 2 — what was delivered (all CODE-COMPLETE / AWAITING QA)

| ID | Priority | Status this round | Acceptance evidence |
|---|---|---|---|
| PT-08 | P1 | CODE-COMPLETE / AWAITING QA | `qa007-pt08-evidence-honesty.test.ts` 25/25; provenance earned, never stamped; smoke check "discovery rows carry provenance" (18 rows, 0 demo-lies) |
| PT-07 | P2 | CODE-COMPLETE / AWAITING QA | `pt07-strategy-validation-lifecycle.test.ts` 18/18; fingerprint = sha256 over `{code, language, timeframe, validatorVersion}`; migration `0061`; stale ⇒ DRAFT + report withheld + disarmed |
| PT-05 | P2 | CODE-COMPLETE / AWAITING QA | `qa007-pt05-sticky-off.test.ts` 9/9 + `pt05-myai-unified-readiness` 8/8; disarm-only invariant; smoke check "OFF survives GET/refresh" |
| QA007-C01 | P3 | CODE-COMPLETE / AWAITING QA | `qa007-c01-order-error-contract.test.ts` 9/9 (76-cell matrix); every refusal carries `code` + `schemaVersion 2.0.0-pt12` + `violations[]`; no pending/reserve rows |
| VD-06 (contrast half) | P1 | PARTIAL → CODE-COMPLETE / AWAITING QA | `AUDIT-CONTRAST-QA007.txt`: 605 usages resolved, **0 flags**; `.btn-lime`/`.btn-emerald` gradients now `#047857→#065f46` (white 5.5–7.7:1) |
| VD-13 (honesty half) | P1 | PARTIAL → CODE-COMPLETE / AWAITING QA | covered by the PT-08 provenance contract; percentages without verifiable samples can no longer present as "real" |
| Light-mode artwork | — | CODE-COMPLETE / AWAITING QA | 31 derived `-light` siblings, `themed-assets.ts` registry + `ThemedImg.tsx`, 24 call sites; originals byte-identical so dark mode is unchanged |
| D14 | — | **PARTIAL / OWNER-DEFERRED (push)** | see §B |
| D12 | — | **PARTIAL** (artifacts rebuilt only) | see §B |

Gate summary for the round: typecheck exit 0 · `npm run build` green ("✓ All surfaces on 11.7.3") · D1 local `.wrangler/state-pt113` **61/61** == 61 migration files · `npm test` **exit 0 — 52 worker files / 304 tests** (`TEST-QA007R2.txt`) · live local worker smoke **26/26** (`SMOKE-V1173-QA007R2.txt`) · contrast audit 0 flags · 3 extension ZIPs + Android bundle (115 web files) rebuilt.

**QA-008 verdict on this round:** PT-05, PT-07 and QA007-C01 **CLOSED**; the QA-007 PT-08 work confirmed (fabricated hashes rejected, empty history `INSUFFICIENT_HISTORY`, seeds hidden/labelled, 610/610 files unchanged, 342/342 tests, 26/26 smoke, 70/70 QA HTTP controls). PT-08 stayed **open** with three roots — see §A2.

---

## A2. QA-008 round 3 — what was delivered (version 11.7.4, tag `v11.7.4-qa008-r3`)

| ID / root | Priority | Status this round | Acceptance evidence |
|---|---|---|---|
| PT-08 root A — canonical network identity | P1 | CODE-COMPLETE / AWAITING QA | `canonicalChainId()` + three-way comparison (sample/trader/receipt) + new code `CHAIN_UNRESOLVED`; QA's A1/A2/A3 fixtures all `verified:false`; alias positive controls (`ethereum`↔`1`, `solana`↔`mainnet-beta`) still verify |
| PT-08 root B — strict fee/cost type contract | P1 | CODE-COMPLETE / AWAITING QA | `parseStrictNumber()` (10 named rejection reasons) + `inspectFeeUsd()` + `isStrictlyPositiveNumber()`; `null`/`''`/`false` ⇒ `COST_DATA_INCOMPLETE`; numeric `0` still verifies (positive control); same contract on the sample fee, fill legs, simulator costs **and** the HTTP backtest body |
| PT-08 root C — Solana signature format | P1 | CODE-COMPLETE / AWAITING QA | `base58Decode()` + `isValidSolanaSignature()` (64 B) / `isValidSolanaAddress()` (32 B) as separate types; real 88-char signature now accepted, 41/42-char address-shaped strings rejected; **the wrong fixtures in two suites were corrected**, old values kept as rejected inputs |
| PT-08 reachability | P1 | CODE-COMPLETE / AWAITING QA | `inspectCustomWalletInput()` allow-list + 35-field `EVIDENCE_SMUGGLING_FIELDS` ⇒ 400 `EVIDENCE_FIELDS_NOT_SETTABLE` naming the fields; **9/9 HTTP forgery attempts refused, nothing stored**; writer path + tx/wallet/token/fills/fees linkage documented in the report |
| UI/API/report agreement | P1 | CODE-COMPLETE / AWAITING QA | 13-case matrix asserting one verdict across per-sample code, `enrichSmartTraderRow` and the backtest report; UI now prints `verification.codeReasonsFa` (Persian reason per code) instead of bare enums |
| Policy version | — | bumped | `TX_EVIDENCE_POLICY_VERSION` `1.0.0-qa007-pt08` → **`1.1.0-qa008-pt08`**; simulator unchanged `2.1.0-qa007-pt08`; both probes assert the value **read from source** |
| D14 | — | **PARTIAL / OWNER-DEFERRED (push)** | local identity re-proven; owner executes `D14-PUSH-KIT-QA008R3.md` |
| D12 | — | **PARTIAL** (plan delivered, nothing executed) | `D12-ACCEPTANCE-PLAN-QA008R3.md` |
| FTU-01…09, VD-01…24 | — | **OPEN — untouched this round** | out of the agreed scope; no fix claimed |

Gate summary for the round: typecheck exit 0 · `version:guard` exit 0 ("✓ All surfaces on **11.7.4**", now including root `package.json`) · `npm test` **exit 0 — 384 tests / 57 files** (core 30/2, web 8/2, worker 346/53; `TEST-QA008R3.txt`) · new suite `qa008-pt08-evidence-roots` **40/40** · D1 **61/61** on a **fresh** state (`.wrangler/state-qa008r3`) · live PAPER smoke **26/26** (`SMOKE-QA008R3.txt`) · migrated QA-007 probe **23/23** (`REVERIFY-QA007R3.txt`) · new QA-008 probe **26/26** (`REVERIFY-QA008R3.txt`) ⇒ **75 live HTTP checks, 0 failures** · contrast **605/0** · extension ZIPs rebuilt at 11.7.4 (14 members) and Android bundle at v11.7.4 (115 web files) · all **18** frozen R2 artifacts `sha256 -c` **unchanged**.

**Two real defects found by this round's own new tests** (fixed at the cause, recorded for honesty): (1) separator-bearing chain aliases (`mainnet-beta`, `solana-mainnet`, `arbitrum-one`, `zksync-era`, `cosmos-hub`, …) were **dead** because `chainFamilyOf()` normalises its input before lookup — all alias sets are now built normalised, with an invariant test that every canonical alias also has a known family; (2) the root `package.json` was not a version-sync target while `build-android.mjs` reads the bundle version from it, so the Android bundle was stamped with the *previous* release — `sync-version.mjs` now patches it and `version-guard.mjs` guards it. Two probe scripts had the same hardcoded-version class of bug and were generalised to read from source.

**Still NOT tested (explicit):** no verification pipeline exists, so **no receipt was ever fetched from any chain** and the positive path "a real wallet with real history is correctly VERIFIED" remains untested end to end. No on-chain activity, no `git push`, no deploy, no device/keyboard/extension-install acceptance, no browser render check (no browser in this environment), no Gradle/APK build, TON hash format still deliberately loose.

---

## A3. QA-009 round 4 — what was delivered (version 11.7.5, tag `v11.7.5-qa009-r4`)

| ID / item | Priority | Status this round | Acceptance evidence |
|---|---|---|---|
| **QA009-D** — wallet identity was case-flattened (PT-08, evidence honesty) | P1 | **CODE-COMPLETE / AWAITING QA** | New module `apps/worker/src/dex/chain-address-identity.ts` (per-family alphabet, prefix, byte length, real checksum: Solana 32 B base58, EVM EIP-55, Tron base58check, TON CRC16/XMODEM + raw form, Cosmos bech32 polymod + network-specific HRP). `sameWallet()` deleted; the three ownership checks use `compareWalletIdentity(chain, …)`. QA's exact pair (`9CRP…` vs `9cRP…`) ⇒ `verified:false`, `WALLET_MISMATCH` on verifier + `OK_UNVERIFIED`/`DEMO_SYNTHETIC`/`UNVERIFIED_MODEL`/`verifiedTradeCount:0` on the report + `statsVerifiable:false`/`verified_tx_count:0` on the list; the same-address control still `VERIFIED`. New code `WALLET_MALFORMED` (14 codes, each with a Persian reason); no second code was added for an unresolvable network — that stays `CHAIN_UNRESOLVED` (an earlier draft code was found dead and removed). Policy `1.1.0-qa008-pt08` → **`1.2.0-qa009-d`**. Suites: `qa009-pt08-wallet-identity` **30/30**, migrated `qa008-pt08-evidence-roots` + `qa007-pt08-evidence-honesty` + `pt08-pt09-copy-simulation` **75/75** |
| QA009-D acceptance (b) — legitimate case variants + recorded matrix | P1 | **CODE-COMPLETE / AWAITING QA** | `WALLET_IDENTITY_RULES` (5 families) is published in code and the suite asserts the implementation behaves as the table records: EVM `0x`/`0X`/all-lower/all-upper/EIP-55 ⇒ one identity (and still `VERIFIED` end to end); TON friendly ≡ raw; Cosmos all-upper ≡ all-lower, mixed case `MIXED_CASE_INVALID`, wrong HRP `PREFIX_MISMATCH`; Solana flip ⇒ different identity; Tron flip ⇒ `CHECKSUM_INVALID` |
| QA009-D **same defect class elsewhere** (the sweep) | P1 | **CODE-COMPLETE / AWAITING QA** | Four sites fixed: TRON **subscription payment** match (`routes/subscriptions.ts`), TRON **treasury deposit** match (`services/treasury.ts`), the four-slot **referral-fraud** set (`services/server-fee.ts` → `walletIdentityKeyForSlot`), and its **SQL** twin (`routes/trustwallet.ts`: EVM keeps `LOWER()=LOWER()`, TRON/Solana/TON compared exactly). EVM-only lowercase sites left with justifying comments. Suite `qa009-wallet-identity-sweep` **21/21**, including the real SQL predicate against a real D1 `users` table after all 61 migrations + source guards that prevent a silent revert |
| **Two shipped demo seeds were not valid addresses** (found by this round's audit) | P2 | **DATA REPAIRED** | `0x5a52E96BACdabb…` failed EIP-55 ⇒ corrected to `0x5a52E96BAcdaBb82fd05763E25335261B270Efcb` (same account); `EQC8zQ7tP4M9R3nL2xH5V8bW6aJ1dK9fY0sG3uN4cM7pQ2z` (47 chars, not a TON address) ⇒ `EQDI9KHZK35QY/Go1MK55/OhXYwrTm8anTx7Xi+KTRybbquf` (valid CRC16). All 18 seeds now valid on their own chain and canonically distinct (asserted). Seed matching moved to one chain-scoped `findCuratedSmartSeed()`; the assertion that **pinned the defect** (`isCuratedSmartSeedWallet(seedWallet.toUpperCase()) === true` for a Solana seed) was migrated to `false` with an EVM positive control beside it |
| **§6** — custom-wallet HTTP contract precision | P2 | **CODE-COMPLETE / AWAITING QA** | Decision: **truly reject unknowns** (the stronger of QA's two options). `inspectCustomWalletInput` now refuses any key outside the three allowed ones; route returns **400 `UNKNOWN_FIELDS_NOT_ACCEPTED`** with `unknownFields` named + `allowedFields` echoed. QA's `nested:{sourceReceipt:{}}` body: **200 → 400**, nothing persisted. The seven known evidence fields keep `EVIDENCE_FIELDS_NOT_SETTABLE`. Suite `qa009-section6-custom-wallet-contract` **10/10** at two levels (validator + real worker over HTTP with a real D1 and JWT), plus a structural guard that validation precedes any write |
| QA acceptance (c) — no regression of A/B/C or the HTTP boundary | P1 | **PROVEN** | `reverify-qa007` **23/23** · `reverify-qa008` **26/26** · smoke **26/26** · new `reverify-qa009` **38/38** ⇒ **113 live HTTP checks, 0 failures**; root A/B/C also re-asserted inside the new suite with a deliberately valid wallet slot |
| QA acceptance (d) — positive/negative end-to-end with traceable read-only receipt provenance | P1 | **OPEN — not possible in this build** | No verification pipeline exists, so no receipt can be fetched. Recorded as **QA009-E2E** below: it is a *precondition for enabling the pipeline*, with the two checks already written down. The "shape is never read as chain reach" rule is pinned meanwhile (every synthesised sample stays `NO_SOURCE_TX`, `receiptRequired:true`) |
| D14 | — | **PARTIAL / OWNER-DEFERRED (push)** | Local identity re-proven (`--verify-tag v11.7.4-qa008-r3` → IDENTICAL, 620/620) after a **fifth** HEAD/tag regression was recovered from the post-freeze bundle; this round tagged `v11.7.5-qa009-r4`; owner commands refreshed in `D14-PUSH-KIT-QA009R4.md`. Public `main` still `e860ae41…` |
| D12 | — | **PARTIAL** (executable form delivered, nothing executed) | `D12-ACCEPTANCE-PLAN-QA009R4.md` — now a checkbox form with exact commands/observations, including two rows for this round's work (Persian `WALLET_MALFORMED`/`NO_SOURCE_TX` reason rendered in the DOM; the `nested` body returning 400 in a real browser) |
| FTU-01…09, VD-01…24 | — | **OPEN — untouched this round** | out of the agreed scope; no fix claimed; VD-06/VD-13 remain "held, not fully accepted" |

Gate summary for the round: typecheck exit 0 (core + worker + web) · `version:guard` "✓ All surfaces on **11.7.5**" · `npm test` **exit 0 — 445 tests / 60 files** (core 30/2, web 8/2, worker 407/56; `TEST-QA009R4.txt`, 232.8 s worker pass) · D1 **61/61** on a **fresh** state (`.wrangler/state-qa009r4`, `MIGRATIONS-QA009R4.txt`) · live PAPER worker on `0.0.0.0:8799` with `ALLOW_LIVE_TRADING=false` · contrast **605 usages / 0 flags** · web build ✓ · Android bundle **115** files at v11.7.5 · extension ZIPs rebuilt (chrome 423,669 B / edge 423,677 B / firefox 423,745 B) · `.dev.vars` sha256 `e0359a0e…fcb25d1` unchanged.

### New open items recorded by this round (not closed by it)

| ID | What | Why it is separate |
|---|---|---|
| **QA009-E2E** | Before the real receipt pipeline is enabled: one positive and one negative end-to-end check with traceable, read-only receipt provenance (RPC/block/slot/signature recorded and re-fetchable), and an unambiguous distinction between "not found on chain" and "chain unreachable" | Cannot be executed now — no pipeline exists. It is a gate on enabling one, not a defect in this build |
| **QA009-ASSET** | `LOWER(token_address) = LOWER(?)` in three copy-position/listing-sniper queries is the same class of case-flattening, applied to **asset** identity (a Solana mint is base58) | Outside QA009-D's wallet scope. Making it exact could break EVM lookups where a provider returned a different case, so it needs its own review + data audit |
| **QA009-TONSQL** | The SQL fraud predicate compares strings, so TON *friendly* and *raw* spellings of one account are not equated (`LOWER()` did not equate them before either) | Equating them requires the identity helper in code (read + compare), i.e. a different query shape; recorded rather than silently claimed |
| **QA009-DOC-CJK** | `DEPLOY-CLOUDFLARE-V11.7.4.md` contains one CJK closing-bracket glyph (`U+300D`) where a Persian guillemet belongs | That file is hash-published and frozen (inside the V11.7.4 tag/ZIP), so it was **not** edited; corrected in `DEPLOY-CLOUDFLARE-V11.7.5.md` and disclosed publicly here + in a Drive comment |

**Still NOT tested (explicit):** no verification pipeline ⇒ **no receipt was ever fetched from any chain**; no RPC/explorer/indexer call at all; no on-chain read or write; no `git push`; no production deploy (`deploy-production.sh` never executed); no Gradle/APK build; no extension install; no real device, keyboard, touch, safe-area or orientation test; no browser in this environment ⇒ UI claims rest on typecheck + build + the data contract, and the new Persian reason strings are proven present in the API payload and source table but **not visually rendered**; FTU/VD untouched; TON hash format still deliberately loose; discovery demo seeds still ship (labelled `DEMO_SEED`, never `statsVerifiable`).

---

## B. D — technical / delivery conditions

| ID | Status | Remaining work & acceptance |
|---|---|---|
| **D14** | **PARTIAL — OWNER-DEFERRED (push) + ENVIRONMENT INCIDENT RECOVERED** | Done: release tag `v11.7.3-qa007-r2`, **610 files**, and the complete ZIP is byte-identical to that tree (`--verify-tag` → IDENTICAL, 0 member diffs / 0 byte mismatches), every artifact sha256 in the manifest. **Incident 2026-11-30:** the sandbox restarted and workspace snapshots exclude `.git`, so the original commit object `9f6646a2e5a6f70fe668fdb614fe5ef4de900879` and the annotated tag object were lost. Recovery: the tree was rebuilt from the shipped ZIP (tree `515763320156ed6d58d2a51b54114b586900d3ed`, commit `d52e83f0bab3b3eae23086ece8a3db5093dd59f8`) and re-verified IDENTICAL; all 6 artifacts still matched the manifest (6/6 sha256). Not recoverable and stated explicitly: the original commit SHA (timestamps/message body were never recorded), the original tag object, and a fresh gate run (needs `npm ci` + Node 22; no product code changed). Prevention rule added: ship a `git bundle` with every release. Still not done: the push to `github.com/AvidKiya/Dollarino` — owner-deferred; remote main is still `e860ae41cea2cd8e1d91473182a9c02cc44fd914`. **QA-008 R3:** local identity re-proven again (`--verify-tag v11.7.3-qa007-r2` → IDENTICAL 610/610) after a second HEAD regression was recovered from the post-freeze bundle (`git fetch <bundle>` → `update-ref` → `reset`, proven with `git diff --stat HEAD` = NONE); the new release is tagged `v11.7.4-qa008-r3` and the owner's exact commands + a fresh bundle are in `D14-PUSH-KIT-QA008R3.md`. **The push is still unperformed and no claim is made that the public repo matches any release.** **QA-009 R4:** a **fifth** regression of the same kind was found at the start of the round (HEAD back at `c664065`, the `v11.7.4-qa008-r3` tag object gone, 110 dirty paths) and recovered the same proven way (`git bundle list-heads` → `git fetch <bundle>` → `update-ref refs/heads/main ab66a7f…` → `symbolic-ref` → `reset -q`, then `chmod 755` on the two mode-only diffs); identity re-proven with `--verify-tag v11.7.4-qa008-r3` → IDENTICAL 620/620. This round is tagged **`v11.7.5-qa009-r4`** and the owner's kit is refreshed as `D14-PUSH-KIT-QA009R4.md`. |
| **D12** | **PARTIAL — hardware required (plan delivered in R3)** | Artifacts rebuilt with correct hashes (Android Studio project ZIP, 3 extension ZIPs — now at **11.7.4**). Still unaccepted: installed Android build, real browser extensions, phone/keyboard/portrait/landscape/touch/safe-area behaviour, and the device report QA asks for. **R3 delivery:** `D12-ACCEPTANCE-PLAN-QA008R3.md`. **R4 delivery:** `D12-ACCEPTANCE-PLAN-QA009R4.md` — the same content turned into an **executable form** (per row: exact command or click, expected observation, result box, evidence field), plus two rows specific to this round (Persian verification reasons rendered in the DOM; the `nested` body returning `400 UNKNOWN_FIELDS_NOT_ACCEPTED` in a real browser). Artifacts rebuilt at **11.7.5**. **Nothing in it was executed in this environment** — no Gradle/APK, no extension install, no device, keyboard, touch, safe-area or orientation test. |
| 21 other D IDs accepted in QA-006 | carried as accepted | No new comprehensive re-test claimed. D19/D22 had focused regression passes this cycle; D19 is **not** re-classified because of PT-07. |

---

## C. PT — pro / engine & money

PT-01, PT-02, PT-03, PT-04, PT-06, PT-09, PT-10, PT-11, PT-12, PT-13: fixed within the recorded QA-007 scope (round 1, `PT-FIX-REPORT-V11.7.3.md`); CODE-COMPLETE / AWAITING QA. PT-05, PT-07, PT-08: re-fixed this round — see §A.

### PT-08 remainder — status changed in QA-008 R3
Discovery seeding in `apps/worker/src/dex/smart-copy.ts` still synthesises `sampleTrades` (`DEMO_SEED` / `SYNTHETIC_DEMO` / `USER_CUSTOM_UNVERIFIED`) — **the seeds themselves were not removed**, which remains a separate scope decision for the owner. What changed in R3: the narrow validation of `POST /api/copy-trade/smart-wallets/custom` is now an explicit **allow-list** (`walletAddress` / `chainId` / `displayName`) with a 35-field evidence-smuggling deny-list, so a caller cannot submit a receipt, a tx hash, a sample list or a performance stat at all (400 `EVIDENCE_FIELDS_NOT_SETTABLE`, fields named). Both synthesising paths are annotated in code with the invariant that they can never produce a verified track record.

**QA-009 R4 changed two more things here.** (1) The allow-list is now **literal**: any key outside `walletAddress`/`chainId`/`displayName` is refused with `400 UNKNOWN_FIELDS_NOT_ACCEPTED` and named, instead of being silently ignored (QA's `nested:{sourceReceipt:{}}` body used to return 200). The output object is still rebuilt from the allowed fields only, never spread from the request. (2) Discovery-seed matching is **chain-aware**: `findCuratedSmartSeed(chainId, wallet)` indexes `${canonical network}|${identity}`, so a case-flipped Solana/Tron/TON address can no longer be labelled `DEMO_SEED` (or escape that label) by letter case, and a chain-scoped lookup can never match a seed from another network. Two shipped seeds turned out not to be valid addresses on their own chain and were **repaired** (see §A3). The seeds themselves are still not removed — that remains an owner scope decision.

---

## D. FTU — first-time-user journey (ALL OPEN)

QA states all nine still need an independent re-acceptance: the QA-007 round was a pro-trader round, and fixing PT or D items is not UX acceptance for these. Reference: `Dollarino-First-Time-User-Report.md` §4. These are carried forward as previously-found unclosed items, not as fresh QA-007 observations.

| ID | Subject & remaining work (QA wording) |
|---|---|
| FTU-01 | آکادمی پیش از اولین تمرین، هشت مرحله و تعداد زیادی اصطلاح/موتور دارد. پذیرش پیشنهادی اولیه: ابتدا یک مسیر سه‌قدم دمو؛ بقیه آموزش‌ها در زمان استفاده از هر بخش. |
| FTU-02 | «همه‌چیز آماده است» با۰موتور و خطای شروع همراه شد. پذیرش پیشنهادی اولیه: آمادگی را ازوضعیت واقعی بسنجید؛ CTA دراین‌حالت «انتخاب موتور» باشد. |
| FTU-03 | پس از فعال‌سازی موتور و سپس انتخابpreset، شمار موتور۰دیده شد. پذیرش پیشنهادی اولیه: بررسی پایداری انتخاب؛ هر تغییر خودکار را توضیح دهید. علت فنی دراین‌دور تعیین نشد. |
| FTU-04 | ربات روشن شد ولی تمرین فوری نبود؛ پاسخ سؤال دقیق تازه‌کار، معرفی عمومی امکانات بود. پذیرش پیشنهادی اولیه: وضعیت انتظار با علت/قدم بعد؛ دکمه «یک تمرین آموزشی انجام بده»؛ پاسخ کمک متناسب باصفحه. |
| FTU-05 | گوی دستیار بخشی بیرون لبه چپ بود. پذیرش پیشنهادی اولیه: جای ثابت قابل‌مشاهده، بدون خروج ازviewport وحرکت مزاحم. |
| FTU-06 | preset۸۰۰،کارت۸×،review۵۰۰/۵×؛ همه دریک مسیر. پذیرش پیشنهادی اولیه: مقادیر نهایی و دلیل override را صریح توضیح دهید؛ امکان ویرایش همان‌جا. |
| FTU-07 | دکمه نمودارِ پوزیشن به فرم سفارش تازه و بدون نمودار رسید. پذیرش پیشنهادی اولیه: همان معامله و نمودار آن را باز کنید؛ حالت ساده نباید مقصد وعده‌داده‌شده را پنهان کند. |
| FTU-08 | بستن بدون تأیید دوم؛ کارمزد درگزارش قابل پیدا کردن بود، نه کنار اولین کاهش موجودی. پذیرش پیشنهادی اولیه: نمایش خلاصه بستن وکارمزد؛ توضیح آزاد/درگیر/کل وnet/gross کناراولین معامله. |
| FTU-09 | تاریخچه وگزارش بعد ازبخش‌های مشاور/یادداشت پایین صفحه‌اند؛ ورود بهPortfolio ابتداوسط صفحه بود. پذیرش پیشنهادی اولیه: تاریخچه وگزارش را نزدیک بالای صفحه وپایدار نگه دارید؛ مقصد ناوبری روشن باشد. |

---

## E. VD — visual design / interaction (ALL OPEN as design decisions)

QA states all 24 still need a design decision/fix plus independent acceptance; PT success does not close them. VD-13 was re-observed in QA-007, the rest are carried forward. Reference: `Dollarino-Visual-Design-Report.md` §5 (VD-06 = lines 185–205).

| ID | UX priority | Subject (QA wording) | This round |
|---|---|---|---|
| VD-01 | P1 | بریده شدن هدر با منوی باز در عرض ۱۲۸۰ | OPEN |
| VD-02 | P2 | رقابت چند CTA پررنگ و تکراری | OPEN |
| VD-03 | P1 | نبود وضعیت سراسری واضح دمو/واقعی کنار شروع | OPEN |
| VD-04 | P1 | دکمه لوگویی شروع/توقف وسط dock موبایل | OPEN |
| VD-05 | P2 | متن‌ها و برچسب‌های عملیاتی ۹ تا ۱۱ پیکسل | OPEN |
| VD-06 | P1 | کنتراست پایین سبز دکمه و زرد presetهای روشن | contrast half CODE-COMPLETE / AWAITING QA (§A) |
| VD-07 | P2 | فرم بلند و متراکم قوانین کپی | OPEN |
| VD-08 | P2 | Escape دو پنجره بررسی‌شده را نمی‌بندد | OPEN |
| VD-09 | P2 | semantics و نام کنترل‌های modal یکدست نیست | OPEN |
| VD-10 | P2 | ورود به صفحه/چت در موقعیت اسکرول نامناسب | OPEN |
| VD-11 | P2 | نام‌گذاری و معماری ناوبری هم‌پوشان | OPEN |
| VD-12 | P2 | دو مسیر فرم آدرس مشابه در صفحه ولت | OPEN |
| VD-13 | P1 | درصدهای ثابت عملکرد و برچسب «واقعی» بی‌منبع کافی | honesty half CODE-COMPLETE / AWAITING QA via PT-08 (§A) |
| VD-14 | P2 | MyAI خام، ولی نمایش «حافظه استخراج‌شده» با قواعد پیش‌فرض | OPEN |
| VD-15 | P2 | گردکردن و قالب عددها، به‌خصوص Risk $0 | OPEN |
| VD-16 | P2 | نمودار حساب به توضیح مقیاس/دوره بیشتری نیاز دارد | OPEN |
| VD-17 | P2 | گیج اجماع بدون N/بازه و معنای دقیق | OPEN |
| VD-18 | P3 | بنرها و تصویرسازی‌های شلوغ و تکرارشونده | OPEN |
| VD-19 | P2 | سهم زیاد header/dock و تراکم کنترل در موبایل | OPEN |
| VD-20 | P3 | ویجت دستیار نیمه‌پنهان در لبه صفحه | OPEN |
| VD-21 | P2 | معنای رنگ و وضعیت انتخاب/خاموش/غیرفعال یکنواخت نیست | OPEN |
| VD-22 | P2 | کاهش حرکت و توقف carousel نیازمند تکمیل | OPEN |
| VD-23 | P3 | فارسی/انگلیسی، واژه‌ها و راهنمای کنترل‌ها ناهماهنگ | OPEN |
| VD-24 | P2 | پیام «آماده» با پیش‌نیازهای انجام‌نشده سازگار نیست | OPEN |

---

## F. Decision log

| Date | Decision | By | Effect |
|---|---|---|---|
| 2026-11-30 | Leave the GitHub push unperformed; the Drive ZIP + manifest + tag are the delivery for QA-007 R2. | owner | D14 stays **PARTIAL / OWNER-DEFERRED**; remote main remains `e860ae41…`. Nothing was force-pushed, no remote branch was touched. |
| 2026-11-30 | Do not start the FTU round yet — wait for QA to re-verify PT-05 / PT-07 / PT-08 / QA007-C01 / light mode / contrast on the R2 build. | owner | Work paused after handoff; FTU-01…09 and VD/D12 remain open and untouched. |
| 2026-11-30 | Rebuild release ZIPs from the git tag rather than the working tree. | dev | Artifacts are byte-identical to `v11.7.3-qa007-r2`; post-release bookkeeping commits stay out of the ZIPs. |
| 2026-11-30 | Formalise the Google Drive handoff as a written procedure + executable preparer. | owner request | `DRIVE-HANDOFF-PROCEDURE.md` + `scripts/prepare-drive-handoff.py` (plan JSON, hash inventory, secret sweep, hard gates). |
| 2026-11-30 | Recover the release identity after the sandbox restart destroyed `.git`. | dev | Tag re-created from the shipped ZIP and re-proven IDENTICAL; original SHA kept as a historical record; git bundle added to the delivery from now on. |
| 2026-11-30 (R3) | Version for the QA-008 round: **"خودت تصمیم بگیر"** → dev chose **11.7.4**, tag `v11.7.4-qa008-r3`. | owner delegated | All version surfaces moved together, including the root `package.json` (newly guarded). |
| 2026-11-30 (R3) | Scope: **"هرطور خودت صلاح میدونی"** → PT-08 roots A/B/C + reachability enforcement + D14 push kit + Cloudflare procedure update + D12 plan; **no FTU/VD work**. | owner delegated | FTU-01…09 and VD-01…24 stay OPEN and untouched. |
| 2026-11-30 (R3) | **"بساز رفع کن بزار رو گوگل درایو؛ خودم میزارم رو گیت هاب؛ تا رویه کلادفلرم اپدیت بشه"** | owner | Dev builds/fixes and uploads to Drive; **the owner performs the GitHub push** with the delivered kit; `DRIVE-HANDOFF-PROCEDURE.md` updated with the current Cloudflare/release procedure. |
| 2026-11-30 (R3) | Enforce the evidence-writer boundary in code instead of only documenting it. | dev | `POST /smart-wallets/custom` refuses evidence/statistics fields by name; 9 HTTP forgery attempts refused in `reverify-qa008.py`. |
| 2026-11-30 (R3) | Migrate legacy test/probe expectations that encoded pre-fix behaviour; never revert a fix to keep an old assertion green. | dev | `qa007-pt08-evidence-honesty.test.ts` (fee diagnosis + policy version) and `reverify-qa007.py` (fabricated `sampleTrades` now 400) migrated with comments; probe version pins replaced by values read from source. |

---

## G. Evidence index (QA-007 R2)

Local (repository root, also inside the evidence ZIP): `QA007-RESPONSE-V11.7.3-R2.md`, `TEST-QA007R2.txt`, `SMOKE-V1173-QA007R2.txt`, `VERIFY-QA007R2.txt`, `AUDIT-CONTRAST-QA007.txt`, `scripts/make-light-assets.py`, `scripts/audit-text-contrast.py`, `scripts/package-release.py`.
Authoritative manifest: `RELEASE-MANIFEST-V1173.json` (sections `artifacts`, `gitIdentity`, `packaging`, `driveUploads`).

| Artifact | Bytes | sha256 | Drive file ID |
|---|---|---|---|
| `dollarino-complete-project-v11.7.3.zip` | 14,683,096 | `e615ed8ce4c3f1caeef9a4f09a38ece96a1ec243760c91a9c4c012fcdcea08e3` | `1gFJ0fLYN4FVPVvXiT_jv437j0U6P5l7H` |
| `dollarino-android-studio-project-v11.7.3.zip` | 5,141,339 | `c3ad701af3a308e9fb6ad30c37536119b9f208c05d90ded49264f5d8a0a7e273` | `12JmhM9ePCv1WmRcwyMn93UZGbflx-ddx` |
| `dollarino-qa007-r2-evidence-v11.7.3.zip` | 35,743 | `0e9eb715a60d72f03663085124757bbbc981f51c58e1b176c0b7bb2172f1aab8` | `1Fu4wf9Khh7dcQN7H-mnug8XTK9-2QG3f` |
| `dollarino-extension-chrome-v11.7.3.zip` | 423,668 | `b312e30400079fda4a39eca08ab7ee001e8f1160a65449bcf9830dfdebfc903f` | `1dJ7LdLL_qOhmsb_U18I-1jS1RTII61IC` |
| `dollarino-extension-edge-v11.7.3.zip` | 423,676 | `8779ba9fefab719a51975a25adc76c48f349f6d8c64873c3f04bec49c5838fd1` | `1__PBNcoMsh0XRDbG47GzKW2GXMNIGA-L` |
| `dollarino-extension-firefox-v11.7.3.zip` | 423,745 | `f949a28c71303f809a20f03cc4196a105aaa2c161cb54de1ddeb40ba3f0f75cc` | `1PiWLaTuhhrrOTPs0t2zHaL__zfgbDzhg` |
| `QA007-RESPONSE-V11.7.3-R2.md` | text | — | `1Jzfa7lO7G596f-13TmHr_CaxvpL-NvQs` |
| `RELEASE-MANIFEST-V1173-QA007R2.json` | text | — | `self (this file: RELEASE-MANIFEST-V1173-QA007R2.json in the docs folder)` |
| `HANDOFF-QA007-R2.md` | text | — | `19d2IKtSs4r13lHmuOfMlXACYWZV02DT5` |
| `DEV-WORKLOG-V11.7.3-QA007R2.md` | text | — | Drive docs folder (current copy linked in the comment on `HANDOFF-QA007-R2.md`) |
| `OPEN-ITEMS-LEDGER-QA007R2.md` (this file) | text | — | Drive docs folder |
| `DRIVE-HANDOFF-PROCEDURE.md` + `drive-handoff-plan.json` | text | — | Drive docs folder |
| `D14-RECONSTRUCTION-QA007R2.md` | text | — | Drive docs folder |
| `dollarino-git-bundle-v11.7.3-qa007-r2.bundle` | see manifest | see manifest | Drive source folder |

git identity: tag **`v11.7.3-qa007-r2`** → commit **`9f6646a2e5a6f70fe668fdb614fe5ef4de900879`**, 610 files.

---

## H. Rules carried forward (unchanged)

1. Independent verification of a new delivery starts **only** after the user explicitly says «آپدیت شد/بررسی کن».
2. Per-ID evidence is mandatory: files changed, before → after, acceptance test, run result.
3. No ledger is closed merely because another ledger closed.
4. Local account + PAPER only; no upload/push/deploy to production, no real money. Drive and GitHub are touched only for the sanctioned handoff uploads.
5. `.dev.vars` holds real secrets — never zipped, never uploaded (only `.dev.vars.example` ships).
6. After each round the reports and this ledger persist; source/temp/DB/env/tool scratch is cleaned.
7. §5 delivery order for the next rounds: ~~PT-08, PT-07, PT-05 + D14~~ (done, awaiting QA) → **FTU error-contract/flow** → **VD / D12 as separate ledgers**.
