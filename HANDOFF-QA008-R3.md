# QA-008 Round 3 — Drive Handoff Note

Round **QA008-R3** · version **11.7.4** · tag **`v11.7.4-qa008-r3`** · local + PAPER only
(`ALLOW_LIVE_TRADING=false`, no deploy, no real money, no on-chain activity).
Report: `QA008-RESPONSE-V11.7.4-R3.md` · Authoritative manifest: `RELEASE-MANIFEST-V1174-QA008R3.json`.
Superseded QA007-R2 copies in the same folders are renamed `[SUPERSEDED-QA007-R2] …` (renamed, never deleted).

---

## 1. What this round answers

QA-008 kept **PT-08** open with three roots. All three were reproduced against source, fixed, and
covered by new tests. Nothing else was in scope: **FTU-01…09 and VD-01…24 are untouched** and keep
their own independent offices; QA-accepted historical IDs are not re-claimed.

| Root | Before | After |
|---|---|---|
| **A** canonical network | sample `ethereum` + receipt `base` (or `not-a-real-chain`) → `verified:true`, `HISTORICAL_VERIFIED` | canonical network id on all three sides (sample/trader/receipt); real aliases accepted, different networks rejected, unresolvable → **fail closed** (`CHAIN_UNRESOLVED`) |
| **B** fee/cost types | `feeUsd: null` / `""` / `false` → treated as `0` → verified & historical | strict type contract checked **before** coercion; genuine numeric `0` still verifies (positive control); incomplete data can never become `historical verified` |
| **C** Solana format | real 64-byte signature (88 chars) **rejected**; 41-char address-shaped string **accepted** | base58 **decoded** and byte length required: signature = 64 B, address = 32 B, as separate predicates; format success alone never yields VERIFIED |

Plus the reachability question QA raised: the HTTP injection path for receipts is now **enforced**,
not just documented — `POST /api/copy-trade/smart-wallets/custom` answers **400
`EVIDENCE_FIELDS_NOT_SETTABLE`** and names the refused fields. 9/9 forgery attempts refused, 0 stored.

---

## 2. Release identity (D14 — local half proven, public half still open)

- Tag **`v11.7.4-qa008-r3`** → commit **`63d77613e36b6150687f352b24511812fa532937`**, tree
  **`eec04766324621d01eaf45c96511c123556c3f09`**, **620** files in the tagged tree.
- Packaging: `scripts/package-release.py --from-tag v11.7.4-qa008-r3 --round QA008-R3`; membership
  `git ls-tree -r --name-only <tag>`, every member read with `git show <tag>:<path>`, deterministic ZipInfo.
- Proof: `--verify-tag v11.7.4-qa008-r3` → **IDENTICAL** (620 == 620, 0 only-in-zip, 0 only-in-tag,
  0 byte mismatches), run **twice** (after the build and after the final evidence rebuild).
- `main` HEAD additionally carries post-release documentation commits (`58f9e74…`: push kit, device
  acceptance plan, Cloudflare procedure refresh, gate logs). They are **deliberately not** in the ZIPs.
- Previous tag `v11.7.3-qa007-r2` → `d52e83f0bab3b3eae23086ece8a3db5093dd59f8` (610 files) is
  re-proven IDENTICAL this round and is included in both bundles.

**Open D14 condition:** the public remote `github.com/AvidKiya/Dollarino` is still at
`e860ae41cea2cd8e1d91473182a9c02cc44fd914` and neither tag is public. There is no GitHub token,
connector or credential in this environment, so **the owner executes the push**.
Exact commands, three paths (including non-fast-forward), pre-push proofs, post-push verification from
a fresh bare clone, and rollback: **`D14-PUSH-KIT-QA008R3.md`**.

---

## 3. Gates — all green

| Gate | Result | Log |
|---|---|---|
| `npm run typecheck` (core+worker+web) | exit 0 | `VERIFY-QA008R3.txt` |
| `node scripts/version-guard.mjs` | exit 0 — “All surfaces on 11.7.4” (root `package.json` now guarded) | `VERIFY-QA008R3.txt` |
| `npm test -- --maxWorkers=1` (isolated) | exit 0 — core 30/2 · web 8/2 · worker 346/53 → **384 tests / 57 files** | `TEST-QA008R3.txt` |
| new suite `qa008-pt08-evidence-roots` | **40/40** | in the test log |
| `qa007-pt08-evidence-honesty` (fixtures corrected) | **26/26** | in the test log |
| `python3 scripts/audit-text-contrast.py` | 605 usages resolved / **0 flags** | `AUDIT-CONTRAST-QA008R3.txt` |
| D1 migrations on a **fresh** local state | **61/61** (`0001_init.sql` → `0061_qa007_strategy_verdict_identity.sql`, readback COUNT=61) | `MIGRATIONS-QA008R3.txt` |
| `node scripts/build-extensions.mjs` | chrome 423,668 · edge 423,676 · firefox 423,746 B, 14 members, v11.7.4 | — |
| `npm run build:android` | 115 web/UI files + 45 assets, `android-bundle-meta.json` = **v11.7.4** | — |
| live PAPER worker (`wrangler dev` `0.0.0.0:8799`) | `/api/health` → 11.7.4 / V11.7.4 / 1174 / worker; smoke **26/26** | `SMOKE-QA008R3.txt` |
| independent probe `reverify-qa007.py` (migrated) | **23/23** | `REVERIFY-QA007R3.txt` |
| independent probe `reverify-qa008.py` (**new**) | **26/26** | `REVERIFY-QA008R3.txt` |
| live HTTP checks total | **75 passed / 0 failed** | the three logs above |
| frozen-artifact protection | `sha256 -c` over all 18 V11.7.3 artifacts before and after every builder run: **0 changed** | — |
| secret sweep | **0 hard hits over 16 artifacts**, all ZIP members scanned; `.dev.vars` gitignored, never zipped/uploaded | `drive-handoff-plan-QA008R3.json` |

**No schema change this round** — still 61 migrations, so a production deploy must report
“No migrations to apply”.

---

## 4. Artifacts

| Artifact | Bytes | sha256 |
|---|---|---|
| `dollarino-complete-project-v11.7.4.zip` | 14,782,899 | `b511555506fd122a4d8d82634d143aedfafee33f36557c7c67d3e70ce7b91841` |
| `dollarino-android-studio-project-v11.7.4.zip` | 5,141,377 | `df75d570dc46640c8005db93535f9224f23fbe87be9ce269564aa78d6b4d1ff0` |
| `dollarino-qa008-r3-evidence-v11.7.4.zip` | 64,542 | `37c75f8c0dee2b9d77473732508125d9b131dc03f39437a655445fc9082cafde` |
| `dollarino-extension-chrome-v11.7.4.zip` | 423,668 | `80e3c64c1e66e560426315da0ff243eb07b167cb25e274cef080d6fdd514663a` |
| `dollarino-extension-edge-v11.7.4.zip` | 423,676 | `590c97d3ebfe231b4f0c520f7b75b812d2a3ba3095ed83825ff67c0efe4d7c12` |
| `dollarino-extension-firefox-v11.7.4.zip` | 423,746 | `de9f558a7d4a5c9f22bbf82421f6f299f9d12880e169cf1e25a7b387be06d20a` |
| `dollarino-git-bundle-v11.7.4-qa008-r3.bundle` (tag-exact) | see manifest | in `RELEASE-MANIFEST-V1174-QA008R3.json` |
| `dollarino-postfreeze-qa008r3.bundle` (`--all`, incl. the docs commits) | final bytes + sha256 in `RELEASE-MANIFEST-V1174-QA008R3.json` | — |

Drive file IDs are recorded in `driveUploads` of the manifest and in §6 below. The manifest is
uploaded **last** and never contains its own hash; the copy embedded in the evidence ZIP is the
pass-A snapshot (documented inside the manifest itself).

---

## 5. NOT done / NOT tested (explicit — unchanged policy)

1. **No verification pipeline exists**, so no receipt was ever fetched from any chain: “a real wallet
   with real history is correctly VERIFIED” remains **untested end to end**. Every reachable path stays
   `unverified` (`NO_SOURCE_TX`, `USER_CUSTOM_UNVERIFIED`/`DEMO_SEED`, `DEMO_SYNTHETIC`,
   `isHistoricalPerformance:false`).
2. **No on-chain activity** of any kind — nothing created, submitted or fetched. No real funds.
3. **No `git push`** — owner-executed (see §2). Public main still `e860ae41…`.
4. **No production deploy** — `deploy-production.sh` was never run with `--yes-deploy`; no `--remote`
   D1 command was used. The script is now gates-only by default.
5. **D12** device / real-keyboard / extension-install acceptance **not executed** — no device, no
   browser and no Gradle exist in this environment. An executable checklist with pass criteria,
   evidence requirements and a device-report template is delivered instead:
   `D12-ACCEPTANCE-PLAN-QA008R3.md`.
6. **No APK build** — the Android asset bundle was synced and version-stamped only.
7. **UI change verified by typecheck + data contract only** (no browser to render it).
8. **Discovery seeds still present** — PT-08 honesty is enforced by provenance/badges and the
   fail-closed rules; removing the seeds is a separate scope decision.
9. TON hash format remains deliberately loose and is never sufficient alone; legacy chainId `'900'`
   intentionally fails closed.
10. **FTU-01…09 / VD-01…24 untouched.**

Two defects were found by our own new tests and are recorded in the report (§6): dead
separator-bearing chain aliases in `chainFamilyOf()`, and root `package.json` missing from the version
sync targets while `build-android.mjs` reads it (which had stamped the Android bundle with the
previous release). Both are fixed and guarded.

---

## 6. Uploads — Drive IDs

| Artifact / document | Drive file ID | Folder |
|---|---|---|
| `Dollarino-V11.7.4-QA008R3-Complete.zip` | `1KqxEPcHtiw7o80AuYGVf98_aRfmVcoCT` | source |
| `Dollarino-Android-App-Source-v11.7.4-QA008R3.zip` | `1EAIu_yV4J9Pnsc20ovQFj8VODwU6vUAD` | source |
| `dollarino-git-bundle-v11.7.4-qa008-r3.bundle` | `1n5B4c8giTVVwREDMenoobtvqbIyJUCVK` | source |
| `dollarino-postfreeze-qa008r3.bundle` | see `driveUploads.postFreezeGitBundle` in the manifest | source |
| `dollarino-extension-chrome-v11.7.4-qa008r3.zip` | `1d02tTEGEkpnZLrXZDmmMZghyre4qa-Ii` | extensions |
| `dollarino-extension-edge-v11.7.4-qa008r3.zip` | `1DlRLbUjRaw1yom-e0K6upyPxgai0aXcg` | extensions |
| `dollarino-extension-firefox-v11.7.4-qa008r3.zip` | `1scuna9obztcn39espcv99WLz_sZS_INx` | extensions |
| `QA008-RESPONSE-V11.7.4-R3.md` | `1bg2AmTYQsYo2YRlqw29hll5ROsJkgg1D` | docs |
| `dollarino-qa008-r3-evidence-v11.7.4.zip` | `18MVFxvFJjareqH9HPU1NGywW1PMOhOv_` | docs |
| `D14-PUSH-KIT-QA008R3.md` | `1Ev1fbTIR4IHeubG3tMmtBOuDbHzC5fMX` | docs |
| `D12-ACCEPTANCE-PLAN-QA008R3.md` | `1JHBx4SqtZrw4VwD3UvEO30Z-cIH9-vJu` | docs |
| `DEPLOY-CLOUDFLARE-V11.7.4.md` | `1fLfMu-v3SzSC3vtsd1Vk0xHI67lZbcYh` | docs |
| `DEPLOY-CLOUDFLARE.md` | `1r-P_ehXPTJFDgWwNnlORINaFF2U_2ziT` | docs |
| `DEV-WORKLOG-V11.7.4-QA008R3.md` | see `driveUploads.worklog` in the manifest | docs |
| `OPEN-ITEMS-LEDGER-QA008R3.md` | `1koIPqeYE6uIqvL9JD6o19MJj_VCbKY6M` | docs |
| `DRIVE-HANDOFF-PROCEDURE.md` (v1.1) | `17EGMRisKR6_mFUVyq-GKv6fKTe0U_rB0` | docs |
| `drive-handoff-plan-QA008R3.json` | see `driveUploads.handoffPlan` in the manifest | docs |
| `HANDOFF-QA008-R3.md` (this note) | see `driveUploads.handoffNote` in the manifest | docs |
| `RELEASE-MANIFEST-V1174-QA008R3.json` | `self` — uploaded last; a file never contains its own id | docs |

The post-freeze bundle and the worklog are deliberately referenced through the manifest rather than
by id: the bundle is rebuilt from `main` HEAD **after** the last documentation commit, and the worklog
is re-uploaded after that same commit, so any id written into a document would be stale the moment the
document itself was committed. Every other id in the table is final.

Copies of this note, of the worklog and of the bundle that were superseded **within this same round**
were moved to the trash with `trash_file` (never `delete_file`); their ids are listed in
`driveUploads.trashedSupersededR3Intermediates`. The reason is mechanical, not editorial: each of those
documents records the handoff it is part of, so committing one moves `main`, which invalidates the
bundle, which is worth one more commit — the chain is closed by referencing the volatile values through
the manifest instead of writing them into prose. One rev1 copy of it, uploaded earlier in this same round
and superseded when HEAD moved, was moved to the trash (`trash_file`, never `delete_file`) and its id is
recorded in `driveUploads.trashedSupersededR3Intermediates`.

Every ID above came from the `list_files` / `upload_file` results of this session — none was guessed.
Previous-round copies were **renamed** `[SUPERSEDED-QA007-R2] …`, never deleted, and sharing was left
untouched (inherited `anyoneWithLink`).

**Correction to an earlier claim in this note.** `DRIVE-HANDOFF-PROCEDURE.md` was *not* updated in
place. Replacing the content of an existing 18.5 KB Persian document through the connector is not
reliable, so the round's own convention was used instead: the v1.0 copy was **renamed**
`[SUPERSEDED-QA007-R2] DRIVE-HANDOFF-PROCEDURE.md` (id `1Qi48C701721EFPn3TwvjdWqMJyfwPhDw`, bytes
unchanged, nothing deleted) and v1.1 was uploaded as a **new file** with the id above. The folder, its
public link and the document name are unchanged; only the file id of the current copy is new.
The authoritative, complete ID table (including this note, the plan and the manifest) is `driveUploads`
in `RELEASE-MANIFEST-V1174-QA008R3.json`, uploaded last.

---

## 7. Next round

A new re-test round starts **only** on a fresh explicit announcement from the owner
(“updated / please check”). Relaying a QA package counts as the go-ahead for that round only.
