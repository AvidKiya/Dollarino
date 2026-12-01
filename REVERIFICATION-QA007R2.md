# Dollarino V11.7.3 — Independent Re-Verification of QA-007 Round 2

**Date:** 2026-11-30 · **Subject:** re-verification pass `verify_r2` / scope `full`
**Verified identity:** tag `v11.7.3-qa007-r2` → commit `d52e83f0bab3b3eae23086ece8a3db5093dd59f8` (tree `515763320156ed6d58d2a51b54114b586900d3ed`, 610 tracked files); `main` HEAD at the time of the gates = `c664065` (docs/scripts only, working tree clean).
**Environment:** local + PAPER only. `ALLOW_LIVE_TRADING=false` throughout. No production deploy, no push, no real funds, no LIVE authorization.

This is **our own independent pass**, not an R3 code round. No product source file was edited. The only new file is the read-only probe `scripts/reverify-qa007.py`. All frozen release artifacts and their recorded hashes are byte-identical to `RELEASE-MANIFEST-V1173.json`.

---

## 0) Why a re-verification was needed at all

The sandbox restarted between the original R2 gate run and this one. A restart silently destroys `.git`, `node_modules` and `/home/user/.nodedl`, and reverts system Node to v20. Gate results taken before such a restart are therefore **not trustworthy by themselves**. Everything below was produced from a clean state:

```
node v22.23.5 restored to /home/user/.nodedl
npm ci                      -> 295 packages, clean install
```

---

## 1) Gate results

| Gate | Result | Log |
|---|---|---|
| `tsc --noEmit` (typecheck) | **EXIT=0** | `exports/VERIFY-QA007R2-RV.txt` |
| `version:guard` | **EXIT=0** (all surfaces `11.7.3` / `V11.7.3` / asset `1173`) | same |
| build (worker + web + android assets) | **EXIT=0**, 2.92 s | same |
| text-contrast audit | **605 usages resolved / 0 flagged** | `exports/AUDIT-CONTRAST-QA007-RV.txt` |
| D1 migration state | **61/61 applied**, last = `0061_qa007_strategy_verdict_identity.sql` | `VERIFY-QA007R2-RV.txt` |
| full test suite (isolated) | **52 files / 304 tests passed**, 222.72 s, **EXIT=0** | `exports/TEST-QA007R2-RV.txt` |
| live PAPER smoke (`wrangler dev` :8787) | **26/26 checks, EXIT=0** | `exports/SMOKE-QA007R2-RV.txt` |
| independent HTTP probe (new) | **22/22 checks, EXIT=0** | `exports/REVERIFY-QA007R2.txt` |

`/api/health` answered `{"ok":true,"version":"11.7.3","release":"V11.7.3","assetVersion":"1173","buildSurface":"worker"}`.

The test-suite result reproduces the original R2 run **exactly** (52/304), which is the point of running it in isolation: `src/__tests__/v11-upgrade.test.ts` times out at 20 000 ms under concurrent CPU starvation and produces a false 51/52 failure. Recipe used: `timeout 1400`, `NODE_OPTIONS=--max-old-space-size=768`, no other process competing.

### Artifact checks (read-only — builders deliberately NOT re-run)

* 6 ZIPs re-hashed: all match `RELEASE-MANIFEST-V1173.json` (6/6).
* Extension ZIPs: `manifest_version 11.7.3`, 14 members each, byte-identical to their tracked sources, 0 secret hits.
* Android ZIP: 156 members / 115 web assets. Complete ZIP: every version surface `11.7.3`.
* 31 `-light` artwork variants present; originals byte-identical.
* `scripts/build-extensions.mjs` and `scripts/build-android.mjs` were **not** executed: the first hardcodes `/home/user/exports` and would overwrite the frozen hash-recorded ZIPs, the second rewrites the tracked `apps/android/app/src/main/assets/public` and would dirty the tree, breaking the D14 tag correspondence.

The full "re-run / not re-run / not changed" inventory, with reasons, is appended to `exports/VERIFY-QA007R2-RV.txt`.

---

## 2) Per-ID re-verification

### PT-05 — explicit MyAI OFF survives every read · **CONFIRMED**

*Untrained agent (cannot be armed by any surface):*

| Surface | Status | Result |
|---|---|---|
| `POST /api/my-ai/activate {active:true}` | 400 | `code=MY_AI_UNTRAINED`, `ok=false`, Persian reason; readback `armedByUser=false, effectiveActive=false, is_active_for_trading=0` |
| `POST /api/trading/engines/toggle {MY_AI,true}` | 400 | `code=MY_AI_UNTRAINED`; readback identical (all false/0) |
| `POST /api/trading/engines {MY_AI,active:true}` | 200 | `activeEngine:"NONE"`, `activeEngines:[]`, `myAiArmedByUser=false`; readback identical — **selection intent recorded, agent not armed** |

`GET /api/trading/engines` is **404 — that read surface does not exist**. Sticky-OFF evidence therefore rests on `GET /api/my-ai` + `GET /api/trading/dashboard`, which is what the assertions below use. (An earlier draft of the probe treated that 404 as a check; it is recorded here as a correction so no one reads it as evidence.)

*Trained agent — QA's headline scenario, reproduced end-to-end over HTTP:*

Teaching is `POST /api/my-ai/chat` (not `POST /api/my-ai`, which is 404). One concrete Persian strategy message produced `isTrained=true`, 7 learned highlights, `readyForTrading=true`.

```
baseline          armed=false  eff=false  ready=true   active=0  dashArmed=false  dashActive=false  bot=STOPPED
ARM   200 ok      armed=true   eff=true   ready=true   active=1  dashArmed=true   dashActive=true   bot=STOPPED
OFF   200 ok      armed=false  eff=false  ready=true   active=0  dashArmed=false  dashActive=false  bot=STOPPED
5× repeated reads armed=false  eff=false  ready=true   active=0  dashArmed=false  dashActive=false  bot=STOPPED   (identical ×5)
cron sweep        armed=false  eff=false  ready=true   active=0  dashArmed=false  dashActive=false
```

**Verdict:** arming genuinely took effect (so the OFF result is not vacuous), the explicit OFF was honoured, it stayed OFF across 5 repeated reads on both surfaces **and across a scheduled-handler sweep** (`/cdn-cgi/local/scheduled`), and `readyForTrading=true` was preserved while disarmed — disarm does not destroy eligibility, and no read re-arms the bot. `POST /api/my-ai/activate` returns `{ok, isActiveForTrading, readiness{isTrained, readyForTrading, blockedCode, blockedReasonFa, selectedButNotReady, activeEngines}}`; note the response body itself does **not** carry `armedByUser`/`effectiveActive`, so the axis check must be done by readback (as above) — the earlier probe compared those fields in the response and therefore reported `armed_ok=false` incorrectly; the readback columns are authoritative.

Unit coverage remains: `qa007-pt05-sticky-off` 9/9, `pt05-myai-unified-readiness` 8/8.

### QA007-C01 — manual-order refusal contract · **CONFIRMED**

Checked on **`POST /api/orders/manual`** (the round's own smoke only hits `/api/orders/preview`), plus preview↔manual contract equality:

* Refusal envelope on every bad input: `{ok:false, status, code, error, schemaVersion:"2.0.0-pt12", violations:[{field, code, messageFa, detail?}]}`, with `error === violations[0].messageFa` and **no `orderId`** in any refusal.
* 6 additional refusals across 5 distinct codes, each carrying code + schemaVersion + field + Persian `messageFa`.
* `marginMode:"  cRoSs "` **normalises** (whitespace/case-insensitive) — no spurious `MARGIN_MODE_INVALID`.
* Refusals leave the dashboard order/reserve snapshot **unchanged** (no partial write, no reserve leak).
* Order of validation observed as specified: marketType → orderType → marginMode → symbol/direction → marginPct → SPOT-SHORT → tradability → leverage → limitPrice.

Unit coverage: `qa007-c01-order-contract` 9/9 (76-cell matrix).

### PT-07 — strategy verdict identity · **CONFIRMED**

`validatorVersion = 1.1.0-qa007-pt07`, fingerprint schema `pt07-fp-2`.

| Edit | Verdict / code | Consequences |
|---|---|---|
| language only | `STRATEGY_LANGUAGE_CHANGED` | activate → **409**, validation report **withheld**, status → DRAFT, `tradeable=false` |
| timeframe only | `STRATEGY_TIMEFRAME_CHANGED` | same invalidation path |
| **name/description only (negative test)** | stays **VALIDATED** | activate → **200**; cosmetic edits do not invalidate |

Stale precedence and the disarm-only behaviour are exercised by `qa007-pt07-strategy-lifecycle` 18/18.

### PT-08 — on-chain evidence honesty · **CONFIRMED**

Fabricated but well-formed 64-hex tx hashes (no real chain access here):

* provenance `DEMO_SYNTHETIC`, `isHistoricalPerformance=false`, verdict **`OK_UNVERIFIED`** — nothing synthetic is ever presented as verified.
* simulator `2.1.0-qa007-pt08`, policy `TX_EVIDENCE_POLICY_VERSION = 1.0.0-qa007-pt08`, `receiptRequired:true`.
* discovery `GET /api/copy-trade/smart-wallets`: **18 rows, 0 missing provenance, 0 rows where a demo wallet claims verified history**; demo wallet `swt_top_1_solana` stays demo inside its own backtest.

Unit coverage: `qa007-pt08-tx-evidence` 25/25, `pt08-pt09-smart-copy` 8/8, `smart-copy-v2` 4/4.

### VD-06 / light mode · **CONFIRMED**

Contrast audit re-run: **605 text-colour usages resolved, 0 flagged** across all 11 hue families, including the `.btn-lime`/`.btn-emerald` gradient (`#047857→#065f46`, white 5.5–7.7:1) and the `PineEditorDock` gutter (`#728bb6`). 31 `-light` siblings exist and the dark originals are byte-identical.

### D14 — release identity · **PARTIAL (unchanged)**

`--verify-tag` against the tag: **IDENTICAL, 610/610 members, 0 byte mismatches** (also reproduced from a bundle clone). Push remains **OWNER-DEFERRED**; remote `main` is still `e860ae41cea2cd8e1d91473182a9c02cc44fd914`. To close: `git remote add origin https://github.com/AvidKiya/Dollarino.git && git push origin main v11.7.3-qa007-r2`.

### D12 · **PARTIAL (unchanged)** — artifacts rebuilt and verified read-only; device and real-browser acceptance need hardware this sandbox does not have.

---

## 3) Observations recorded during the pass

**OBS-1 — price-family codes on missing SL/TP1 are correct, not a contract regression.** Investigated because a MARKET order returned `PRICE_NOT_FINITE`:

| Input | Code |
|---|---|
| missing / non-numeric `stopLoss` or `tp1` | `PRICE_NOT_FINITE` |
| `stopLoss = 0` or `-5` | `PRICE_NOT_POSITIVE` |
| `stopLoss = 999999` with `tp1` | `SL_CROSSES_TP1` |
| valid SL above live entry (60034) | `SL_ON_WRONG_SIDE` |

All with `schemaVersion 2.0.0-pt12`, `ok:false`, no `orderId`, `pendingOrders=[]`, field-specific Persian `messageFa`. Geometry codes intact, no leaks. Full transcript appended to `exports/REVERIFY-QA007R2.txt`.

**OBS-2 — no read endpoint for engines.** `GET /api/trading/engines` is 404. Harmless for PT-05 (both existing read surfaces agree) but worth noting for QA: engine state must be read from `/api/my-ai` or `/api/trading/dashboard`.

**OBS-3 — teaching endpoint is `/api/my-ai/chat`.** `POST /api/my-ai` is 404. A *vague* follow-up message after a concrete one flips the agent to `MY_AI_NEEDS_CLARIFICATION` and drops `isTrained` to false; this is the extractor being conservative about unrecognised instructions, and it is the reason the first two HTTP attempts could not reach `readyForTrading`.

**OBS-4 — rate limits encountered.** `POST /api/auth/register` is limited (429, ~96 s window) and `POST /api/orders/manual` has its own 30/60 s limit; probes that register several users back-to-back silently lose `token` and fail downstream with 401. One registration per probe run (or a ~100 s sleep) is required.

---

## 4) Not re-run / not changed (explicit)

**Not re-run, with reasons:** `build-extensions.mjs` (would overwrite frozen exports ZIPs), `build-android.mjs` (would dirty tracked assets), production deploy (PAPER-only constraint), device/browser acceptance D12 (no hardware), `git push` (owner-deferred, no credential here).

**Not changed:** all 6 released ZIPs and their sha256 values; the frozen git bundle `dollarino-git-bundle-v11.7.3-qa007-r2.bundle` (9 082 014 B, `c4bbdf0186cb9578d864a61e717a9ed846d8f75b2fc60347494a9144439f6b4f`); the tag and its commit; `.dev.vars` (gitignored, never zipped or uploaded); every product source file.

**Ledger discipline:** nothing closed because something else closed. FTU-01…09 and VD-01…24 remain OPEN; PT-05/PT-07/PT-08 + QA007-C01 + light mode + VD-06 contrast half + VD-13 honesty half remain **CODE-COMPLETE / AWAITING QA** — this pass is our evidence, not QA's acceptance. PT-08's documented remainder is unchanged: `apps/worker/src/dex/smart-copy.ts:~1408–1500` still synthesises `sampleTrades`, and `POST /api/copy-trade/smart-wallets/custom` validation is narrow.

---

## 5) Log inventory (all in `/home/user/exports/`)

```
VERIFY-QA007R2-RV.txt        typecheck / version:guard / build / D1 / artifact + scope statement
AUDIT-CONTRAST-QA007-RV.txt  contrast audit re-run, 605/0
TEST-QA007R2-RV.txt          52 files / 304 tests, EXIT=0
SMOKE-QA007R2-RV.txt         live PAPER smoke, 26/26, EXIT=0
REVERIFY-QA007R2.txt         independent probe 22/22 + OBS-1/OBS-2 transcripts
```

Probe source: `scripts/reverify-qa007.py` (22 HTTP-level checks derived from the QA acceptance criteria, deliberately attacking different angles than the round's own smoke).
