# QA-009 Round 4 — Drive Handoff Note

Round **QA009-R4** · version **11.7.5** · tag **`v11.7.5-qa009-r4`** · local + PAPER only
(`ALLOW_LIVE_TRADING=false`, no deploy, no `git push`, no real money, **no on-chain or RPC call of any kind**).
Report: `QA009-RESPONSE-V11.7.5-R4.md` · Authoritative manifest: `RELEASE-MANIFEST-V1175-QA009R4.json`
(uploaded **last**, because a file never contains its own id).
Superseded QA008-R3 copies in the same folders are renamed `[SUPERSEDED-QA008-R3] …` — renamed, never deleted,
sharing untouched. The folder, its public link and every document name are the same as in all previous rounds.

---

## 1. What this round answers

QA-009 kept **PT-08** open through one item, **QA009-D**, plus a documentation-precision item, **§6**.

* **QA009-D — wallet identity was case-flattened.** `sameWallet()` lowercased both sides and was called from three
  ownership checks with no chain, so two distinct valid Solana base58 addresses that differ only in case collapsed
  into one identity and a receipt from the second address produced `VERIFIED` / `OK_VERIFIED` / `statsVerifiable:true`.
  Fixed at the cause with a new chain-aware identity module and real per-chain checksums, then **swept** through four
  more sites of the same class — two of them payment paths (TRON subscription payment, TRON treasury deposit) — plus
  the referral-fraud set and its SQL twin.
* **§6 — the custom-wallet HTTP contract.** The docs claimed a 3-field allow-list while the code silently dropped
  everything else, so `nested:{sourceReceipt:{}}` returned 200, persisted nothing and produced no verified samples.
  QA's stronger option was implemented: unknown keys are now refused with **400 `UNKNOWN_FIELDS_NOT_ACCEPTED`**,
  named, with the allowed fields echoed; the seven known evidence fields keep `EVIDENCE_FIELDS_NOT_SETTABLE`.
* **Two shipped demo seeds were not valid addresses** on their own chain. The **data** was repaired; the matcher was
  not loosened. One existing test had *pinned the defect* (upper-cased Solana seed still matching) and was migrated.
* **D14** push kit refreshed for this round; **D12** turned from a plan into an **executable acceptance form**.
* Out of scope and untouched: **FTU-01…09**, **VD-01…24**. No QA-accepted historical ID is re-claimed.

**Honesty boundary (both directions).** QA009-D is an **internal trust-boundary** fix. QA proved that the real
function accepted wrong ownership and that two real downstream surfaces reported it, with controlled fixtures. What
was **not** proven — and is not claimed here — is injection through public HTTP, an asset change, access to another
wallet, or any theft: no receipt pipeline exists yet, so no receipt has ever been fetched. This is a precondition for
the future pipeline, not a proven public exploit.

---

## 2. Release identity (D14 — local half proven, public half still open)

| Item | Value |
|---|---|
| Tag | `v11.7.5-qa009-r4` (annotated) |
| Commit | `a068a3d9f24ad9b28774d8d55d41c73414f9640f` |
| Tree | `5fd1e92ef6444d514199bd6046650f9113971229` |
| Tracked files in the tag | **638** |
| ZIP ↔ tag proof | `package-release.py --verify-tag v11.7.5-qa009-r4` → **IDENTICAL** (638 == 638, 0/0/0) |
| Previous tags shipped in the same bundle | `v11.7.4-qa008-r3` → `63d77613…` (620 files) · `v11.7.3-qa007-r2` → `d52e83f0…` (610 files) |
| Public GitHub `main` | still `e860ae41cea2cd8e1d91473182a9c02cc44fd914`; **no release tag is public** |
| Owner kit | `D14-PUSH-KIT-QA009R4.md` (paths A/B/C, `--force-with-lease`, safety tag `archive/pre-qa009r4-public`, post-push verification) |

The post-freeze documentation commit (gate logs, kits, worklog) is deliberately **outside** the complete ZIP: the ZIP
is the tagged tree verbatim. Everything — including that commit and all three tags — is inside
`dollarino-postfreeze-qa009r4.bundle` (`git bundle create --all`), which is the restart-proof recovery source.

**Environment incident, disclosed.** At the start of this round the local git state had regressed for the **fifth**
time (HEAD rewound to `c664065`, the `v11.7.4-qa008-r3` tag object gone, 110 dirty paths). It was recovered from the
R3 post-freeze bundle by the documented procedure and re-proved (`--verify-tag v11.7.4-qa008-r3` → IDENTICAL 620/620)
**before** any R4 work started. Two further incidents are recorded in `incidentNotes` of the manifest: an accidental
regeneration of the frozen R3 manifest (restored byte-exact from Drive, and the builder is now version/git-derived
with an off-round refusal), and a first test-gate run that was polluted by a concurrently running worker (deleted and
re-run alone).

---

## 3. Gates — all green, all actually executed

| Gate | Result | Log |
|---|---|---|
| `npm run typecheck` (core + worker + web) | exit 0 | `TYPECHECK-QA009R4.txt` |
| `npm test -- --maxWorkers=1` (alone) | exit 0 — **445 tests / 60 files** (core 30/2, web 8/2, worker 407/56) | `TEST-QA009R4.txt` |
| New suites | identity **30/30** · sweep **21/21** · §6 contract **10/10** | in the test log |
| Migrated PT-08 suites | **75/75** (real per-chain fixtures, code count 13→14, policy pin) | in the test log |
| D1 migrations on a **fresh** state | **61/61** | `MIGRATIONS-QA009R4.txt` |
| Version guard | ✓ all surfaces on **11.7.5** | `VERIFY-QA009R4.txt` |
| Text-contrast audit | **605 usages / 0 flags** | `AUDIT-CONTRAST-QA009R4.txt` |
| Web build · Android bundle · extensions | ✓ · 115 files at v11.7.5 · chrome 423,669 B / edge 423,677 B / firefox 423,745 B | `VERIFY-QA009R4.txt` |
| Live PAPER worker (`0.0.0.0:8799`, `ALLOW_LIVE_TRADING=false`) | `/api/health` reports 11.7.5 | probe logs |
| Independent HTTP probes | `reverify-qa009` **38/38** · `reverify-qa008` **26/26** · `reverify-qa007` **23/23** · smoke **26/26** ⇒ **113 checks, 0 failures** | `REVERIFY-QA009R4.txt`, `REVERIFY-QA008R4.txt`, `REVERIFY-QA007R4.txt`, `SMOKE-QA009R4.txt` |

---

## 4. Artifacts (names; hashes and byte counts live in the manifest, never in prose)

* `Dollarino-V11.7.5-QA009R4-Complete.zip` — the tagged tree verbatim (638 members).
* `Dollarino-Android-App-Source-v11.7.5-QA009R4.zip` — everything under `apps/android/` from the tag.
* `dollarino-git-bundle-v11.7.5-qa009-r4.bundle` — tag-exact, for the owner push.
* `dollarino-postfreeze-qa009r4.bundle` — `--all`: main HEAD incl. post-freeze docs + all three tags.
* `dollarino-extension-{chrome,edge,firefox}-v11.7.5-qa009r4.zip` — 14 members each.
* `dollarino-qa009-r4-evidence-v11.7.5.zip` — this round's report, the ten gate logs and the five probe/build scripts,
  plus the pass-A manifest snapshot (a file never contains its own ZIP's hash).
* `RELEASE-MANIFEST-V1175-QA009R4.json` — authoritative: every sha256, byte count, gate result, the identity table,
  the incident notes and the complete Drive id table.

Previous rounds' artifacts were **not** touched: every name is version-suffixed and derived from
`apps/worker/src/version.ts`, so a bump cannot overwrite a frozen, hash-recorded file.

---

## 5. NOT done / NOT tested (explicit)

1. **No verification pipeline exists** ⇒ no receipt was ever fetched from any chain; the positive path "a real wallet
   with real history is correctly VERIFIED" remains untested end to end.
2. **QA acceptance (d) was not executed** — impossible in this build. Recorded as open ledger item **QA009-E2E** with
   the written plan (one positive + one negative check, traceable read-only provenance, "not found" ≠ "unreachable").
3. **No on-chain activity of any kind**: no RPC, explorer or indexer call; nothing created, submitted or fetched.
4. **No `git push`**; public `main` and the absence of public tags are unchanged. D14 stays `PARTIAL`.
5. **No production deploy**: `deploy-production.sh` never ran with `--yes-deploy`; no `--remote` D1 command was used.
6. **No D12 execution**: no Gradle/APK build, no extension install, no real device, keyboard, touch, safe-area or
   orientation test. An executable form was delivered instead.
7. **No browser in this environment** ⇒ no DOM was opened. The new Persian reason strings (including
   `WALLET_MALFORMED`) are proven present in the source table and in API payloads, **not** visually rendered.
8. **FTU-01…09 and VD-01…24 untouched**; VD-06/VD-13 remain "held, not fully accepted".
9. **TON** hash format is still deliberately loose; friendly vs raw spellings are not equated inside SQL (equally true
   before this round) — ledger **QA009-TONSQL**.
10. **`LOWER(token_address)`** in three copy-position/listing-sniper queries is the same class of case-flattening
    applied to *asset* identity and was deliberately left for its own review — ledger **QA009-ASSET**.
11. **Discovery demo seeds still ship** (labelled `DEMO_SEED`, never `statsVerifiable`); removing them is an owner
    scope decision.
12. **Probe artifact disclosed:** running two probe passes back-to-back against one worker makes
    `/api/auth/register` return 429, which cascades into misleading failures. Every published probe log is a single
    clean pass on a freshly migrated instance.

---

## 6. Uploads — where the IDs are, and why they are not in this note

All uploads go to the **same folders** as every previous round, under the **same public link**
(`anyoneWithLink reader`, owner `avidkiya@gmail.com`):

| Folder | Drive id |
|---|---|
| parent (round root) | `1aXloDXwO4E8l0qLN5Bk4LqNIQSvQyRC6` |
| source (ZIPs + bundles) | `1jjNtxA5vT4-IWULhjKT84dM9FAAdia2f` |
| extensions | `1fbhbgJ2eU-0ug7Y3cTYO0Nvx10HN2M1_` |
| docs | `1Dgo3Wr_lPQC_ax1mpZHQnbjhD8cCT4hq` |

**Per-file Drive ids are recorded in `driveUploads` of `RELEASE-MANIFEST-V1175-QA009R4.json` and in
`drive-handoff-plan-QA009R4.json` — not in this note.** That is a deliberate rule learned in R3: this note, the
worklog and the post-freeze bundle all describe the handoff they are part of, so writing an id (or a byte count of a
still-moving artifact) into prose makes the prose stale the moment the document itself is committed. Referencing the
volatile values through the manifest closes the chain without a second round of trashing intermediates. Every id in
the manifest came from a `list_files` / `upload_file` result of this session — none was guessed.

Rules applied during the upload, unchanged from previous rounds:

* previous-round copies are **renamed** `[SUPERSEDED-QA008-R3] …`, never deleted, sharing untouched;
* a superseded copy **within this round** is moved to the trash with `trash_file` (never `delete_file`) and its id is
  recorded in the manifest;
* large markdown is never updated in place (`update_file_content` truncates and needs base64): the old copy is renamed
  and the new one uploaded as a new file with the same name;
* a secret sweep runs over every artifact **including all ZIP members** before upload
  (`scripts/prepare-drive-handoff.py`); `.dev.vars` is gitignored, never zipped, never uploaded.

---

## 7. Next round

A new re-test round starts **only** on a fresh explicit announcement from the owner ("updated / please check").
Relaying a QA package counts as the go-ahead for that round only. The priority order carried into it:
**QA009-E2E** (before any real pipeline is enabled) → **D14 push** (owner) → **D12 device acceptance** (owner) →
**FTU-01…09 / VD-01…24** as separate offices. **QA-009 is not a LIVE authorization**, and nothing in this delivery
changes `ALLOW_LIVE_TRADING`.
