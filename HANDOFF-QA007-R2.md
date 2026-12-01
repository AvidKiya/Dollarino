# QA-007 Round 2 — Drive Handoff Note (FINAL)

Round **QA007-R2** · version **11.7.3** · local + PAPER only (`ALLOW_LIVE_TRADING=false`, no deploy, no real money).
Report: `QA007-RESPONSE-V11.7.3-R2.md` · Authoritative manifest: `RELEASE-MANIFEST-V1173-QA007R2.json`.
Superseded R1 copies in the same folders were renamed `[SUPERSEDED-QA007-R1] …` (not deleted).

## Uploads — FINAL set
| Artifact | Drive file ID | Bytes | sha256 |
|---|---|---|---|
| `Dollarino-V11.7.3-QA007R2-Complete.zip` | `1gFJ0fLYN4FVPVvXiT_jv437j0U6P5l7H` | 14,683,096 | `e615ed8ce4c3f1caeef9a4f09a38ece96a1ec243760c91a9c4c012fcdcea08e3` |
| `Dollarino-Android-App-Source-v11.7.3-QA007R2.zip` | `12JmhM9ePCv1WmRcwyMn93UZGbflx-ddx` | 5,141,339 | `c3ad701af3a308e9fb6ad30c37536119b9f208c05d90ded49264f5d8a0a7e273` |
| `dollarino-qa007-r2-evidence-v11.7.3.zip` | `1Fu4wf9Khh7dcQN7H-mnug8XTK9-2QG3f` | 35,743 | `0e9eb715a60d72f03663085124757bbbc981f51c58e1b176c0b7bb2172f1aab8` |
| `RELEASE-MANIFEST-V1173-QA007R2.json` | `1ie36NdCMWoRuYjZxQlERFE6g3QpAe3be` | — | text artifact, hash not applicable |
| `QA007-RESPONSE-V11.7.3-R2.md` | `1Jzfa7lO7G596f-13TmHr_CaxvpL-NvQs` | — | text artifact, hash not applicable |
| `dollarino-extension-chrome-v11.7.3-qa007r2.zip` | `1dJ7LdLL_qOhmsb_U18I-1jS1RTII61IC` | 423,668 | `b312e30400079fda4a39eca08ab7ee001e8f1160a65449bcf9830dfdebfc903f` |
| `dollarino-extension-edge-v11.7.3-qa007r2.zip` | `1__PBNcoMsh0XRDbG47GzKW2GXMNIGA-L` | 423,676 | `8779ba9fefab719a51975a25adc76c48f349f6d8c64873c3f04bec49c5838fd1` |
| `dollarino-extension-firefox-v11.7.3-qa007r2.zip` | `1PiWLaTuhhrrOTPs0t2zHaL__zfgbDzhg` | 423,745 | `f949a28c71303f809a20f03cc4196a105aaa2c161cb54de1ddeb40ba3f0f75cc` |

## D14 release identity + packaging proof
- git tag **`v11.7.3-qa007-r2`** on `main`, release commit **`9f6646a2e5a6f70fe668fdb614fe5ef4de900879`**, **610 files** in the tagged tree.
- Packaging: `scripts/package-release.py --from-tag v11.7.3-qa007-r2` — membership `git ls-tree -r --name-only v11.7.3-qa007-r2 (610 files)`, each member read with `git show <tag>:<path>`, deterministic ZipInfo.
- Proof: `scripts/package-release.py --verify-tag v11.7.3-qa007-r2 -> IDENTICAL (0 member-set diffs, 0 byte mismatches)` → **IDENTICAL** (0 member-set diffs, 0 byte mismatches), re-checked after the final rebuild.
- `.dev.vars` (real secrets) is gitignored and therefore absent from every artifact; only `.dev.vars.example` ships. Secret sweep over all exports: **0 hits**.
- `main` HEAD additionally carries post-release bookkeeping commits (DEV-009 worklog, this handoff note, the packager's `--from-tag`/`--verify-tag` modes). They are NOT in the ZIPs, which mirror the tag exactly.

## Gates (all re-run after the final `apps/web/src` edits)
typecheck core/worker/web **exit 0** · `npm run build` green ("✓ All surfaces on 11.7.3") · extensions rebuilt (chrome/edge/firefox) · android bundle 115 web files · D1 local `.wrangler/state-pt113` **61/61** applied == 61 migration files · `npm test` **exit 0 — 52 worker files / 304 tests** (`TEST-QA007R2.txt`) · live local worker smoke **26/26** (`SMOKE-V1173-QA007R2.txt`) · contrast audit **605 usages → 0 flags** (`AUDIT-CONTRAST-QA007.txt`) · 31 `-light` artwork variants.

## NOT done (owner / hardware required)
1. **GitHub push** — this environment has no token, no GitHub connector and no `~/.git-credentials`. Remote `github.com/AvidKiya/Dollarino` main is still `e860ae41…` (QA: 69 differ / 52 missing). Once authenticated:
   `git remote add origin https://github.com/AvidKiya/Dollarino.git && git push origin main v11.7.3-qa007-r2`
2. **D12** physical-device + browser-extension acceptance matrix — only the installable artifacts were rebuilt.
3. **FTU-01…FTU-09** and **VD-01…VD-24** ledgers untouched. VD-06's contrast half is fixed in code and VD-13's honesty half is covered by PT-08; both stay open until QA re-observes them.
4. PT-08 discovery seeding still synthesises `sampleTrades` (`DEMO_SEED`/`SYNTHETIC_DEMO`) and `POST /smart-wallets/custom` validation is narrow — honesty is enforced by provenance/badges, the seeds were not removed.
