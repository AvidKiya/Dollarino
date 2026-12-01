# Dollarino V11.7.5 — QA-009 Round 4 Response (QA009-D chain-aware wallet identity, §6 strict allowlist, D14 kit refresh, D12 executable acceptance form)

**Date:** 2026-12-01 · **Version:** 11.7.5 · **Tag:** `v11.7.5-qa009-r4`
**Reviewed inputs:** `Dollarino-QA-Handoff-4.md` (v1.10, §1–§8), `Dollarino-QA-009-Issues.csv`, `Dollarino-QA-009-Verification.json`, `Dollarino-Open-Items-3.md`, `START-HERE-3.md`. QA's `sourceSha256` (`b5115555…7b91841`) is the complete-project ZIP we shipped for V11.7.4, i.e. QA reviewed the delivered artifact, not a partial tree.
**Scope decided with the owner:** QA009-D (chain-aware wallet identity, including real per-chain checksum validation) + the §6 HTTP contract precision item + a refreshed D14 push kit + an executable D12 acceptance form. **No FTU or VD work in this round.**
**Environment:** local + PAPER only. `ALLOW_LIVE_TRADING=false` for every live run (`.dev.vars` sha256 `e0359a0e…fcb25d1`, verified unchanged before and after). No LIVE authorization, no production deploy, no real funds, and **no on-chain transaction was created, submitted, read or fetched** — no RPC, no explorer, no chain call of any kind.
**Ledger discipline:** FTU-01…09 and VD-01…24 keep their own independent offices and are **not** closed by anything in this round. No previously QA-accepted ID is re-claimed.

---

## 0) The one-paragraph summary, with the honesty boundary stated up front

QA009-D was real and is fixed: wallet ownership inside the evidence verifier was compared by lowercasing both sides, so two **different valid Solana addresses** that differed only in letter case were treated as one wallet. Ownership is now resolved through a new chain-aware identity module that knows each supported family's alphabet, prefix, byte length and checksum, and the pair QA used is rejected as `WALLET_MISMATCH` on all three surfaces (verifier, list, report) while the same-address control still verifies.

**What this is not.** There is still **no verification pipeline** in this product: nothing fetches a receipt from any chain, so no receipt can reach the verifier from the outside, and no public HTTP path can supply one (§6 proves that refusal again, now with a literal allowlist). QA said this explicitly and we repeat it rather than soften it: QA009-D was **not** a demonstrated theft, **not** an injection through a public endpoint, **not** a change to any asset and **not** access to anybody's wallet. It was an **internal trust boundary that was wrong**, and it is a **precondition** for the future pipeline: had that pipeline been switched on with the old comparison, a receipt belonging to a different wallet could have been accepted as proof. QA-009 is not a LIVE authorization and nothing in this round treats it as one.

---

## 1) QA009-D — cause

`apps/worker/src/dex/tx-evidence.ts` contained:

```ts
function sameWallet(a: unknown, b: unknown): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  return a.trim().toLowerCase() === b.trim().toLowerCase();   // ← the defect
}
```

and called it at three ownership checks — sample ↔ receipt wallet, trader row ↔ receipt wallet, caller/trader wallet ↔ receipt wallet — **without a chain**. Case folding is correct for EVM hex (where case carries no identity, and EIP-55 is only a display/checksum convention) and **destroys identity** for base58 (Solana, Tron), base64 (TON user-friendly) and bech32 (Cosmos), where letters are positional digits or checksum inputs.

QA's pair, both valid, both 32 bytes, differing in the case of one letter:

| side | value |
|---|---|
| trader row / sample wallet | `9CRPcFFuj8L8GqE796TE7vE8685Th8q2Rxf8dCXtDPV2` |
| receipt wallet | `9cRPcFFuj8L8GqE796TE7vE8685Th8q2Rxf8dCXtDPV2` |

Observed before the fix (QA's measurement, reproduced against the same functions):

| surface | value before |
|---|---|
| verifier | `verified: true`, `code: "VERIFIED"` |
| report | `status: "OK_VERIFIED"`, `isHistoricalPerformance: true`, `dataProvenance: "HISTORICAL_VERIFIED"`, `historySource: "ONCHAIN_VERIFIED"`, `verifiedTradeCount: 1` |
| list | `statsVerifiable: true`, `verified_tx_count: 1` |

## 2) QA009-D — what changed

**New module:** `apps/worker/src/dex/chain-address-identity.ts` (37,115 B). One place that knows how an address is written on each supported network, so identity is never decided by a string trick again:

* `base58Decode` / `base58Encode` (non-throwing), `bech32Decode`, `crc16Xmodem`, `toHex`, `isEvmShapedAddress`, `isEip55ChecksumValid`.
* `canonicalWalletIdentity(chainId, address)` → `{ ok, canonical, family, form }` or `{ ok:false, reason }` with `reason ∈ { EMPTY, NOT_A_STRING, CHAIN_UNRESOLVED, CHAIN_UNSUPPORTED_FOR_IDENTITY, FORMAT_INVALID, LENGTH_INVALID, CHECKSUM_INVALID, MIXED_CASE_INVALID, PREFIX_MISMATCH }`.
* `compareWalletIdentity(chainId, a, b)` → `SAME | DIFFERENT | MALFORMED | CHAIN_UNRESOLVED` (and which side was malformed), plus `sameWalletOnChain()`.
* Real checksums, not length checks: Solana 32 decoded bytes; EVM EIP-55 (`keccak_256` of the lowercase body) **enforced only for mixed-case input**, so all-lower/all-upper keep meaning "no checksum supplied"; Tron base58check (double SHA-256, 25 bytes, `0x41` prefix); TON base64 with a CRC16/XMODEM trailer (36 bytes) **and** the raw `wc:hash` form; Cosmos bech32 with the BIP-173 polymod, all-uppercase allowed, mixed case rejected, and the human-readable part required to belong to the resolved network (`osmo1…` on `cosmos-hub` is `PREFIX_MISMATCH`).
* Canonical forms are **family-prefixed**, so a cross-family collision is structurally impossible: `solana:<base58 32B>`, `evm:0x<40 lower hex>`, `tron:<base58 25B>`, `ton:<wc>:<64 lower hex>`, `cosmos:<hrp>:<hex>`.
* Chain-unknown keys for the legacy fraud/dedupe sets: `walletIdentityKey()` (EVM hex folds case, everything else is compared exactly), `walletIdentityKeyForSlot()` (the four stored wallet slots, each with its own network), `assetKey()` (token/pair cache keys).
* `WALLET_IDENTITY_RULES` — the published case/prefix/format matrix (§4 below), and `knownChainFamilyAliases()`.

**`tx-evidence.ts`:** `sameWallet()` is gone; the three ownership checks call `compareWalletIdentity(chain, …)` with the chain they already had. Outcomes:

* both sides valid and equal ⇒ ownership holds;
* both sides valid and different ⇒ `WALLET_MISMATCH` (QA's case-flipped pair lands here);
* either side not a valid address for that chain ⇒ **new code `WALLET_MALFORMED`** — a different failure from "somebody else's wallet", and now named as such;
* chain unresolvable ⇒ `CHAIN_UNRESOLVED` (the code QA-008 root A already added). We deliberately did **not** add a second code for that case: one root cause, one code. An earlier draft of this fix did add one (`WALLET_IDENTITY_UNRESOLVED`) and our own reachability review showed it was dead — the chain checks fire first — so it was removed instead of shipped.

**Contract version:** `TX_EVIDENCE_POLICY_VERSION` `1.1.0-qa008-pt08` → **`1.2.0-qa009-d`**. The union is now **14 codes** and `TX_VERIFICATION_REASON_FA` has a Persian sentence for each, including the new one:

> `WALLET_MALFORMED`: «آدرس کیف‌پول در یکی از طرفین برای شبکهٔ اعلام‌شده معتبر نیست (قالب، طول یا checksum)؛ بدون آدرس معتبر، مالکیت سند اثبات نمی‌شود.»

The simulator version is unchanged (`2.1.0-qa007-pt08`): no backtest maths moved this round.

## 3) QA acceptance (a) — the exact pair is rejected, the control still passes

New suite: `apps/worker/src/__tests__/qa009-pt08-wallet-identity.test.ts` (**30 tests**). The rejection is asserted through **all three surfaces in one harness**, so no surface can disagree:

| assertion | result |
|---|---|
| verifier | `verified:false`, `code:"WALLET_MISMATCH"`, `codes` contains **no** `CHAIN_MISMATCH`, `CHAIN_UNRESOLVED`, `WALLET_MALFORMED`, `NO_RECEIPT`, `RECEIPT_INCOMPLETE`, `TX_HASH_FORMAT_INVALID` or `COST_DATA_INCOMPLETE` — i.e. the fixture is otherwise perfect, so ownership is the *only* reason |
| report | `status:"OK_UNVERIFIED"`, `isHistoricalPerformance:false`, `dataProvenance:"DEMO_SYNTHETIC"`, `historySource:"UNVERIFIED_MODEL"`, `verifiedTradeCount:0`, `unverifiedTradeCount:1`, `walletStatsVerifiable:false`, `samples[0].verificationCode:"WALLET_MISMATCH"` |
| list | `statsVerifiable:false`, `verified_tx_count:0`, `stats_provenance ≠ HISTORICAL_VERIFIED`, `hasSyntheticSamples:true` |
| control (`WALLET-CASE-CONTROL`) | identical spelling ⇒ `VERIFIED` / `OK_VERIFIED` / `HISTORICAL_VERIFIED` / `ONCHAIN_VERIFIED` / `statsVerifiable:true` / `verified_tx_count:1` |
| QA's byte-level control | both addresses decode to exactly 32 bytes and the byte strings differ; `QA_WALLET.toLowerCase() === QA_RECEIPT_WALLET.toLowerCase()` while the addresses themselves are unequal |
| pairwise slots | sample↔receipt and caller↔receipt mismatches are each caught on their own |
| `WALLET_MALFORMED` vs `WALLET_MISMATCH` | a non-base58 string (`AnotherWallet111…`, the fixture the old suite used) reports `WALLET_MALFORMED` and **not** `WALLET_MISMATCH` |

Legacy fixtures were migrated, never the verifier weakened: the three existing PT-08 suites used invented strings that are not addresses on any chain (`QA008WalletAddress111…`, `QA007WalletAddress111…`, `PT08WalletAddress111…`), which could only ever prove "two identical strings are equal". They now use real, checksum-valid addresses per chain (`qa008-pt08-evidence-roots.test.ts`, `qa007-pt08-evidence-honesty.test.ts`, `pt08-pt09-copy-simulation.test.ts` — **75 tests**, all passing), and their helpers derive the wallet from the chain a test names, so overriding `chainId` can no longer silently paste an EVM-shaped string onto a Solana receipt.

## 4) QA acceptance (b) — legitimate case variants are not rejected, and the matrix is recorded

`WALLET_IDENTITY_RULES` is published in code and the suite asserts the **implementation behaves the way the table says**, so the table cannot drift into decoration:

| family | alphabet | prefix | address bytes | checksum | canonical form | effect of a case flip |
|---|---|---|---|---|---|---|
| solana | base58 (no `0OIl`) | none | 32 | none in the address (Ed25519 key bytes) | `solana:<base58>` | **DIFFERENT identity** (the QA009-D case) |
| evm | hexadecimal | `0x` (`0X` accepted) | 20 | EIP-55, enforced only for mixed case | `evm:0x<40 lower hex>` | `CHECKSUM_INVALID` |
| tron | base58check | `T` (byte `0x41`) | 25 | double SHA-256 trailer | `tron:<base58>` | `CHECKSUM_INVALID` |
| ton | base64 (URL-safe and standard) / raw | `EQ…`/`UQ…` or `wc:hash` | 36 (friendly) | CRC16/XMODEM | `ton:<wc>:<64 lower hex>` | `CHECKSUM_INVALID` |
| cosmos | bech32 | `cosmos1…`, `osmo1…`, `inj1…`, … | 20 or 32 (converted) | BIP-173 polymod | `cosmos:<hrp>:<hex>` | `MIXED_CASE_INVALID` |

Positive controls that must **keep** working (all asserted, all passing):

* EVM: `0x…`, `0X…`, all-lower, all-upper and correct EIP-55 are **one identity** on `ethereum` and on `base`, and a receipt written in lowercase against an uppercase sample wallet still returns `VERIFIED`.
* TON: the user-friendly and the raw spelling of one account (`EQAj/DS48…` ≡ `0:23fc34b8…`) are one identity.
* Cosmos: the all-uppercase BIP-173 spelling is the same identity; mixed case is `MIXED_CASE_INVALID`; a same-case one-letter change is `CHECKSUM_INVALID`; `osmo1…` presented on `cosmos-hub` is `PREFIX_MISMATCH`.
* Cross-family: an address is never accepted on a chain whose alphabet it cannot belong to, and the five canonical forms are pairwise distinct.

Negative controls (each with its reason): Solana case flip ⇒ valid but different; Tron case flip ⇒ `CHECKSUM_INVALID`; broken EIP-55 mixed case ⇒ `CHECKSUM_INVALID`.

## 5) QA acceptance (c) — A/B/C and the HTTP boundary did not regress

| gate | result |
|---|---|
| `scripts/reverify-qa007.py` (independent HTTP) | **23/23** |
| `scripts/reverify-qa008.py` (independent HTTP, roots A/B/C + reachability) | **26/26** |
| `scripts/smoke-v1173-pt.py` (PAPER smoke) | **26/26** |
| `scripts/reverify-qa009.py` (new, this round) | **38/38** |
| unit + integration suites | **445 tests / 60 files** (core 30/2, web 8/2, worker 407/56) |

The QA-008 root assertions were re-run inside the new suite as well (root A chain mismatch and fail-closed on an unresolvable network, root B `COST_DATA_INCOMPLETE` for a bad fee with a *correct* wallet, root C 64-byte hash requirement), each with the wallet slot deliberately valid so the code under test is the only reason for the verdict.

## 6) QA acceptance (d) — the end-to-end receipt-provenance check: **not possible yet, and here is the plan**

QA requires, *before the real pipeline is enabled*, one positive and one negative end-to-end check with traceable read-only receipt provenance, and requires that the shape/syntax of a receipt is never interpreted as actual chain reach.

We cannot run that check in this round and we are not pretending otherwise: **the pipeline does not exist.** No code in this repository fetches, normalises or stores a receipt from a chain. What we delivered instead:

1. **The precondition is now correct.** Ownership, network identity, hash shape and cost typing are chain-aware, so a future pipeline cannot inherit a wrong identity rule.
2. **The "shape is not reach" rule is pinned by tests, not prose.** A well-formed receipt with no pipeline behind it produces `NO_SOURCE_TX` for every synthesised sample (asserted in the new suite and by `reverify-qa008/qa009` over HTTP), and `verification.receiptRequired` stays `true` in every report.
3. **A written, executable plan** for the day the pipeline is switched on: `D12-ACCEPTANCE-PLAN-QA009R4.md` carries the same discipline in checklist form, and the pipeline acceptance itself is recorded as an open item in `OPEN-ITEMS-LEDGER.md` (§QA009-E2E) with the exact two checks QA asked for: one positive (a real read-only receipt whose provenance — RPC endpoint, block, slot, signature — is recorded and re-fetchable) and one negative (a syntactically perfect receipt for a transaction that does not exist must not verify, and must not be reported as "chain unreachable" vs "not found" ambiguously).

## 7) The same defect class elsewhere — the sweep QA's finding implied

QA proved the defect in the verifier. The same `.toLowerCase()` on case-sensitive alphabets existed in four more places, **two of which move money**. All four are chain-aware now:

| # | file / path | what it did | what it does now |
|---|---|---|---|
| 1 | `routes/subscriptions.ts` — TRON TRC20 **subscription payment** match | `(t.to_address).toLowerCase() === expectedWallet.toLowerCase()` | `sameWalletOnChain('tron', …)` for both the recipient and the USDT contract; a value that is not a valid TRON address simply does not match, so the payment falls back to manual review instead of being auto-credited |
| 2 | `services/treasury.ts` — TRON **treasury deposit** match | `(tx.from).toLowerCase() !== tronSender.toLowerCase()` / same for `tx.to` | `sameWalletOnChain('tron', …)` |
| 3 | `services/server-fee.ts` — the four-slot **referral-fraud** overlap set | one `normAddr()` lowercasing EVM, TRON, Solana and TON into a single set | `walletIdentityKeyForSlot(slot, value)` per slot; malformed stored values degrade to exact match instead of being dropped, so no real fraud match is lost |
| 4 | `routes/trustwallet.ts` — the **SQL** version of that fraud check | `LOWER(COALESCE(trust_wallet_tron,'')) = ?` (and solana, ton) | the EVM column keeps `LOWER() = LOWER()` (hex case is not identity); TRON/Solana/TON are compared exactly (SQLite TEXT `=` is BINARY). The columns are written raw a few lines above, so exact matching cannot miss a stored value |

Deliberately **left** case-folding, each with a justifying comment in the source: EVM ABI topic padding and EVM log topics (`services/trustwallet-universe.ts`, `services/treasury.ts` EVM branch), EVM-only provider queries (`dex/smart-copy.ts` Moralis/Bitquery), EVM signature-recovery addresses (`auth.ts`, `routes/trustwallet.ts`), `dex/evm-tx.ts` (EVM by construction), and `LOWER(tx_hash)` dedupe on TRON/EVM (a TRON transaction id is 64 **hex** characters, so case carries no identity there).

**Documented limitation, not a regression:** the SQL fraud predicate compares strings, so the TON *friendly* and *raw* spellings of one account are not equated by SQL. `LOWER()` did not equate them before either. Equating them needs the identity helper (read + compare in code); it is recorded in the ledger rather than silently claimed. The same is true of `LOWER(token_address)` in three copy-position/sniper queries: those are **asset** identities, outside QA009-D's wallet scope, and are recorded as a separate ledger item (§QA009-ASSET) with the reasoning (making them exact could break EVM lookups where a provider returned a different case, so the change needs its own review).

New suite for the sweep: `apps/worker/src/__tests__/qa009-wallet-identity-sweep.test.ts` (**21 tests**), including the real SQL predicate executed against a real D1 (Miniflare) `users` table after all 61 migrations: an EVM address in a different case **is** still flagged as a duplicate, a case-flipped TRON or Solana address is **not**, the identical spelling **is**, and `__none__` sentinels never match. It also carries a source guard over all four swept files plus `dex/smart-copy.ts` and `dex/tx-evidence.ts`, so the old comparisons cannot come back silently (comments quoting the old line are excluded from the guard on purpose).

## 8) Two shipped demo seeds were not valid addresses (found by this round's audit, reported not hidden)

Making seed matching chain-aware exposed a data problem: `CURATED_SMART_SEEDS` (18 entries, `apps/worker/src/dex/smart-copy.ts`) contained two addresses that fail their **own** chain's rules. With a case-aware matcher they would have silently stopped being recognised as seeds, so the data was repaired rather than the matcher loosened:

| chain | before | verdict | after |
|---|---|---|---|
| `ethereum` | `0x5a52E96BACdabb82fd05763E25335261B270Efcb` | mixed case ⇒ claims EIP-55 ⇒ `CHECKSUM_INVALID` | `0x5a52E96BAcdaBb82fd05763E25335261B270Efcb` — **the same account**, only the checksum case corrected |
| `ton` | `EQC8zQ7tP4M9R3nL2xH5V8bW6aJ1dK9fY0sG3uN4cM7pQ2z` (47 chars) | not a TON user-friendly address at all (48 chars of base64 + CRC16 required) ⇒ `FORMAT_INVALID` | `EQDI9KHZK35QY/Go1MK55/OhXYwrTm8anTx7Xi+KTRybbquf` — workchain 0, bounceable, CRC16/XMODEM verified |

The remaining 16 were verified valid on their own chain. The new suite asserts all 18 are valid, resolve through `findCuratedSmartSeed(chainId, wallet)`, and canonicalise to 18 **distinct** identities.

Seed matching itself moved to one chain-scoped place: `findCuratedSmartSeed(chainId, wallet)` indexes `${canonical network}|${identity key}`, so with a chain given only seeds **on that network** can match, and without one every network the list uses is tried with its own rules. `isCuratedSmartSeedWallet(wallet)` now delegates to it.

**A test had pinned the defect.** `qa007-pt08-evidence-honesty.test.ts` asserted `isCuratedSmartSeedWallet(seedWallet.toUpperCase()) === true` for a **Solana** seed. That assertion was migrated to `false`, with an EVM positive control added beside it (`0x71C765…` matches in EIP-55, lowercase, uppercase and `0X` spellings). The fix was not reverted to satisfy the old assertion.

## 9) §6 — the custom-wallet HTTP contract is now literally the allowlist it claimed to be

**QA's finding.** Seven known evidence/statistics fields injected one at a time were each refused with `400 EVIDENCE_FIELDS_NOT_SETTABLE`, naming the field — that part held. But the docs and the error text advertised a **three-field allowlist** while `inspectCustomWalletInput` only rejected the *known* evidence fields and silently ignored everything else, so a body carrying `nested: { sourceReceipt: {} }` was answered **200**. QA's follow-up (8/8) proved `nested` was never persisted, all samples stayed receipt-less and `USER_CUSTOM_UNVERIFIED`, and therefore recorded this as a **reject-unknown vs ignore-unknown contract-precision** defect, not a bypass. QA's ask: truly reject unknowns, or correct the claim and add a documented-behaviour test.

**Decision: reject unknowns** (the stronger of the two options), because the shipped text already promised an allowlist and a promise the code does not keep is the defect.

| body | before | after |
|---|---|---|
| `{walletAddress, chainId, displayName}` | 200 | 200 (unchanged) |
| `{…, sourceReceipt}` (and the other six known fields) | 400 `EVIDENCE_FIELDS_NOT_SETTABLE`, field named | unchanged |
| `{…, nested: {sourceReceipt: {}}}` | **200**, silently ignored | **400 `UNKNOWN_FIELDS_NOT_ACCEPTED`**, `unknownFields: ["nested"]`, `allowedFields` echoed |
| `{…, zebra: 1, deep: {…}}` | 200 | 400 `UNKNOWN_FIELDS_NOT_ACCEPTED`, `unknownFields: ["deep","zebra"]` (sorted, all named) |

Changed files: `apps/worker/src/dex/smart-copy.ts` (`CustomWalletInputResult` gains `unknownFields`, the validator refuses any key outside `CUSTOM_WALLET_ALLOWED_FIELDS`, the docstring now states both refusals explicitly) and `apps/worker/src/routes/copy-trade.ts` (the new code + `unknownFields` in the response). The output object is still **rebuilt** from the three allowed fields only — it never spreads the request body — and an allowed field of the wrong type is dropped, never coerced (`chainId: 5` does not become `"5"`).

Real clients are unaffected: the web app (and therefore the Android bundle, which ships the same build) sends exactly `walletAddress`, `chainId`, `displayName`.

**Documented-behaviour tests** — `apps/worker/src/__tests__/qa009-section6-custom-wallet-contract.test.ts` (**10 tests**), at two levels:

* validator level: the three fields accepted and the result carrying no trace of the request object; QA's `nested` body refused by name; multiple unknowns sorted and named; the seven known fields still getting their own refusal (and winning over the unknown-field one, in every casing); wrong-typed allowed fields never coerced; `{}`/`null`/`[]` refused.
* **real HTTP level**: the actual worker (`worker.fetch`) against a real D1 (Miniflare, all 61 migrations applied), with a real registered user and JWT. QA's `nested` body ⇒ 400 `UNKNOWN_FIELDS_NOT_ACCEPTED` **and zero rows in `smart_wallet_traders`**; each of the seven fields ⇒ 400 `EVIDENCE_FIELDS_NOT_SETTABLE` and zero rows; unauthenticated ⇒ 401/403 and zero rows; the accepted path ⇒ 200 with `performanceStatsVerified:false`, `statsProvenance:"USER_CUSTOM_UNVERIFIED"`, a stored row with `source_type:"USER_CUSTOM"`, `verified_tx_count:0` and five synthesised samples **none** of which carries `sourceReceipt` or `verified`. Every outbound `fetch` is intercepted; the suite would fail loudly rather than perform a real network read.
* a structural guard that validation happens **before** any write in the handler (so "nothing persisted" is a property of the code, not of the fixtures).

`scripts/reverify-qa009.py` re-proves the same contract independently against the running PAPER worker: **38/38** checks (identity source invariants + the §6 HTTP matrix + "no reachable path produces a verified track record").

## 10) Gates (all green, logs in the repository root)

| gate | command | result | log |
|---|---|---|---|
| typecheck | `npm run typecheck` (core + worker + web) | 0 errors | `TYPECHECK-QA009R4.txt` |
| tests | core + web + worker `--maxWorkers=1` | **445 / 60 files** | `TEST-QA009R4.txt` |
| D1 migrations | `wrangler d1 migrations apply DB --local` on a **fresh** state dir | **61/61** | `MIGRATIONS-QA009R4.txt` |
| PAPER worker | `wrangler dev --ip 0.0.0.0 --port 8799`, `.dev.vars` `ALLOW_LIVE_TRADING=false` | `/api/health` reports `11.7.5` | probe logs below |
| QA-009 probe | `scripts/reverify-qa009.py` | **38/38** | `REVERIFY-QA009R4.txt` |
| QA-008 probe | `scripts/reverify-qa008.py` | **26/26** | `REVERIFY-QA008R4.txt` |
| QA-007 probe | `scripts/reverify-qa007.py` | **23/23** | `REVERIFY-QA007R4.txt` |
| smoke | `scripts/smoke-v1173-pt.py` | **26/26** | `SMOKE-QA009R4.txt` |
| contrast audit | `scripts/audit-text-contrast.py` | **605 usages / 0 flags** | `AUDIT-CONTRAST-QA009R4.txt` |
| version guard | `scripts/version-guard.mjs` | ✓ all surfaces on 11.7.5 | `VERIFY-QA009R4.txt` |
| web build | `npm run build` | ✓ | `VERIFY-QA009R4.txt` |
| Android assets | `npm run build:android` | 115 files, v11.7.5 | `VERIFY-QA009R4.txt` |
| extensions | `node scripts/build-extensions.mjs` | chrome 423,669 B · edge 423,677 B · firefox 423,745 B | `VERIFY-QA009R4.txt` |

## 11) NOT done / NOT tested (explicit)

* **No verification pipeline exists**, so no receipt was ever fetched from any chain; nothing was read from or written to any blockchain; no RPC, explorer or indexer was called. Every fixture in every suite is local.
* **No public exploit was demonstrated or fixed**, because none was reachable: QA009-D was an internal trust boundary. No asset changed, no wallet was accessed, no user data was touched.
* **QA acceptance (d) was not executed** (positive + negative end-to-end with traceable read-only provenance). It cannot be: see §6. It stays open as a precondition for enabling the pipeline.
* **No `git push`.** This environment has no remote credential; the owner executes the push with `D14-PUSH-KIT-QA009R4.md`. Public GitHub `main` is still `e860ae41cea2cd8e1d91473182a9c02cc44fd914` and the V11.7.4 tag is still absent there.
* **No production deploy.** `scripts/deploy-production.sh` was not executed. `DEPLOY-CLOUDFLARE-V11.7.5.md` is a procedure, not a record of a deploy.
* **D12 was not executed.** No Gradle/APK build, no Chrome/Edge/Firefox extension install, no real device, keyboard, touch, safe-area or orientation test. What is delivered is an **executable acceptance form** (checkbox script + exact commands + expected observations) for the owner to run.
* **No browser in this sandbox.** UI claims rest on typecheck + build + the data contract, never on a rendered DOM. QA's own note stands: this round did not open a DOM-verified copy-report either, so the new Persian reason strings are proven present in the API payload and in the source table, not visually rendered.
* **FTU-01…09 and VD-01…24 untouched.** VD-06/VD-13 remain "held, not fully accepted" exactly as QA recorded them.
* **TON hash-format checking remains deliberately loose** (both the friendly and the raw spelling are accepted); `apps/worker/src/dex/trustwallet.ts:isValidSolana` legitimately keeps its 32–44 character range (that is the *address* range; a signature is 87–88 characters and root C judges signatures by **byte length**, 64 B).
* **Discovery demo seeds still ship.** They are labelled `DEMO_SEED` and never `statsVerifiable`; removing them is a product decision, not a QA item.
* **Rate-limit artifact, disclosed:** an immediate second run of `reverify-qa009.py` against the same worker returns `429` from `/api/auth/register`. The published log is a single clean run against a freshly migrated PAPER instance (38/38).

## 12) D14 — release identity (PARTIAL, owner action required)

Local/tag identity is confirmed and reproducible: the shipped ZIP is byte-identical to the tag (`scripts/package-release.py --verify-tag v11.7.4-qa008-r3` → `IDENTICAL`, 620 members, 0 differences — re-run this round after the workspace recovered its `.git`), and this round is packaged the same way under `v11.7.5-qa009-r4`. **Public GitHub is still behind**: `main` at `e860ae41…`, no V11.7.4 tag, and QA measured 86 differing files / 141 missing paths against the shipped ZIP. `D14-PUSH-KIT-QA009R4.md` is refreshed for this tag: exact commands, the `--force-with-lease` expectation, the `archive/pre-qa009r4-public` safety tag, and the post-push verification list. Until the owner runs it, D14 stays open.

## 13) D12 — real-device acceptance (PARTIAL, executable form delivered)

`D12-ACCEPTANCE-PLAN-QA009R4.md` replaces "plan" with "form": numbered steps, the exact command or click, the expected observation, a pass/fail box, and a place to record the device/browser/OS. It covers the APK/Gradle build, the three extension installs, keyboard navigation, touch targets, safe-area insets and portrait/landscape, and it states per step what we did **not** execute. Hashes and the plan remain the only artifacts we can produce from this environment.

## 14) Files changed in this round

**New**
* `apps/worker/src/dex/chain-address-identity.ts` — the chain-aware identity module (37,115 B).
* `apps/worker/src/__tests__/qa009-pt08-wallet-identity.test.ts` — 30 tests (QA009-D acceptance a/b/c + seed data invariant).
* `apps/worker/src/__tests__/qa009-wallet-identity-sweep.test.ts` — 21 tests (the four swept paths + real D1 SQL predicate + source guards).
* `apps/worker/src/__tests__/qa009-section6-custom-wallet-contract.test.ts` — 10 tests (validator + real HTTP + no-persist + provenance).
* `scripts/reverify-qa009.py` — independent HTTP + source re-verification for this round (38 checks).
* `QA009-RESPONSE-V11.7.5-R4.md`, `HANDOFF-QA009-R4.md`, `D14-PUSH-KIT-QA009R4.md`, `D12-ACCEPTANCE-PLAN-QA009R4.md`, `DEPLOY-CLOUDFLARE-V11.7.5.md`, gate logs `TEST-QA009R4.txt`, `TYPECHECK-QA009R4.txt`, `VERIFY-QA009R4.txt`, `MIGRATIONS-QA009R4.txt`, `AUDIT-CONTRAST-QA009R4.txt`, `REVERIFY-QA009R4.txt`, `REVERIFY-QA008R4.txt`, `REVERIFY-QA007R4.txt`, `SMOKE-QA009R4.txt`.

**Changed**
* `apps/worker/src/dex/tx-evidence.ts` — `sameWallet()` removed; ownership via `compareWalletIdentity`; new code `WALLET_MALFORMED` + its Persian reason; policy `1.2.0-qa009-d`; the dead `WALLET_IDENTITY_UNRESOLVED` draft removed.
* `apps/worker/src/dex/smart-copy.ts` — chain-scoped `findCuratedSmartSeed()`; `isCuratedSmartSeedWallet()` delegates; two invalid seeds repaired; §6 strict allowlist (`unknownFields`).
* `apps/worker/src/routes/copy-trade.ts` — `UNKNOWN_FIELDS_NOT_ACCEPTED` + `unknownFields` in the 400 body; comment corrected to match the code.
* `apps/worker/src/routes/subscriptions.ts`, `apps/worker/src/services/treasury.ts` — TRON comparisons chain-aware.
* `apps/worker/src/services/server-fee.ts` — slot-aware fraud keys.
* `apps/worker/src/routes/trustwallet.ts` — SQL fraud predicate case-sensitive where the alphabet is.
* `apps/worker/src/__tests__/{qa008-pt08-evidence-roots,qa007-pt08-evidence-honesty,pt08-pt09-copy-simulation}.test.ts` — fixtures migrated to real per-chain addresses; the assertion that pinned the seed defect migrated; pinned code count 13 → 14; policy pin bumped.
* version surfaces via `scripts/sync-version.mjs 11.7.5` (`apps/worker/src/version.ts`, root `package.json`, `apps/web/src/lib/version.ts`, `apps/web/public/sw.js`, three extension manifests, `apps/android/app/build.gradle.kts`), rebuilt web/android/extension artifacts.
* `DEV-WORKLOG.md` (§13), `OPEN-ITEMS-LEDGER.md` (QA009-D closed; §QA009-E2E, §QA009-ASSET, TON friendly/raw SQL note opened).

## 15) Independence statement

Nothing in this round closes FTU-01…09 or VD-01…24, and no ID that QA accepted in an earlier round is re-claimed or re-opened here. QA009-D and §6 are the only defects this response says are fixed; everything else is listed in §11 as not done or not tested.
