#!/usr/bin/env python3
"""Build the round's RELEASE-MANIFEST-V<ver>.json in two passes (anti-cycle rule §5 of the handoff procedure).

Pass A: hash every artifact EXCEPT the evidence pack, write the manifest.
        -> the evidence ZIP is then rebuilt so the manifest copy it embeds is this pre-hash snapshot
           and therefore cannot contain the evidence ZIP's own hash.
Pass B: hash the (rebuilt) evidence pack + the post-freeze bundle into the standalone manifest,
        which is the authoritative copy uploaded to Drive.

A file never contains its own hash. Drive ids are filled in after the uploads.
"""
from __future__ import annotations

import datetime
import hashlib
import json
import os
import subprocess
import sys

# The tree this builder describes is the tree it was UNPACKED INTO (file-relative), with an env
# override for scripted use. QA-010 / QA010-C01: a pinned builder that reads a hardcoded absolute
# path ignores the copy a consumer actually received, so its off-round guard could pass while the
# delivered tree had moved on.
ROOT = os.environ.get('DOLLARINO_REPO') or os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXPORTS = os.environ.get('DOLLARINO_EXPORTS', '/home/user/exports')
VERSION = '11.7.4'


def _source_version() -> str:
    import re
    with open(os.path.join(ROOT, 'apps/worker/src/version.ts'), encoding='utf-8') as fh:
        m = re.search(r"DOLLARINO_VERSION\s*=\s*'([^']+)'", fh.read())
    return m.group(1) if m else ''


# GUARD (added in QA-009 R4): this builder is pinned to round QA008-R3 / V11.7.4, and its output is a
# published, hash-recorded artifact. On 2026-12-01 it was invoked by mistake (`--help` was parsed as a
# pass name) while the tree was already on 11.7.5, and it rewrote exports/RELEASE-MANIFEST-V1174.json
# with a stale-round body and the NEW main HEAD. The published copy was restored byte-exact from Drive
# (sha256 c54062cce11115ec6be5b5ddc79829b9e6b9e04f3a1ff04f152de347c4bd3d20, 23,627 B); the accidental
# rewrite was b3dd6f50b1c1e58095bb682a664913df8c3e9326212828a49d426410a3f865ef, 17,564 B. Refusing to
# run off-round is what makes that unrecoverable-by-accident.
_current = _source_version()
if _current != VERSION and '--force-previous-round' not in sys.argv:
    raise SystemExit(
        f'REFUSED: this builder writes the FROZEN QA008-R3 manifest (V{VERSION}) but the tree is on '
        f'V{_current}. Use scripts/build-release-manifest.py for the current round. '
        '(--force-previous-round only if you truly mean to regenerate a published artifact.)')
TAG = 'v11.7.4-qa008-r3'
COMMIT = '63d77613e36b6150687f352b24511812fa532937'
TREE = 'eec04766324621d01eaf45c96511c123556c3f09'
TRACKED = 620
OUT = os.path.join(EXPORTS, f'RELEASE-MANIFEST-V{VERSION.replace(".", "")}.json')


def sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, 'rb') as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def art(key: str, fname: str, **extra) -> dict:
    p = os.path.join(EXPORTS, fname)
    d = {'fileName': fname, 'bytes': os.path.getsize(p), 'sha256': sha256_file(p)}
    d.update(extra)
    return d


def base() -> dict:
    return {
        'releaseId': f'v{VERSION}-qa008-r3-pt08-evidence-roots-{datetime.datetime.now(datetime.timezone.utc):%Y%m%d}',
        'version': VERSION,
        'round': 'QA-008 round 3 (R3)',
        'generatedAtUtc': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
        'baselineReference': {
            'priorReleaseId': 'v11.7.3-qa007-r2',
            'priorManifest': 'RELEASE-MANIFEST-V1173.json',
            'priorTag': 'v11.7.3-qa007-r2',
            'priorCommit': 'd52e83f0bab3b3eae23086ece8a3db5093dd59f8',
            'priorTrackedFiles': 610,
            'versionSourceOfTruth': [
                'apps/worker/src/version.ts (DOLLARINO_VERSION)',
                'apps/web/src/lib/version.ts (APP_VERSION)',
                'apps/web/public/sw.js (CACHE_NAME)',
                'apps/extension/manifest.json + manifests/manifest.{edge,firefox}.json (version)',
                'apps/android/app/build.gradle.kts (versionName/versionCode)',
                'package.json (version — NEW this round: build-android.mjs reads it)',
            ],
            'note': 'Every one of the surfaces above is written by scripts/sync-version.mjs and checked by '
                    'scripts/version-guard.mjs. Root package.json was added this round because build-android.mjs '
                    'reads it, so its absence silently stamped the Android bundle with the previous release.',
        },
        'scope': 'QA-008 §5 PT-08 roots A/B/C + evidence-writer reachability boundary + report explainability, '
                 'plus D14 push kit and D12 device-acceptance plan. FTU-01..09 and VD-01..24 untouched by agreement.',
        'sectionReport': 'QA008-RESPONSE-V11.7.4-R3.md',
        'companionDocs': [
            'D14-PUSH-KIT-QA008R3.md', 'D12-ACCEPTANCE-PLAN-QA008R3.md',
            'DEPLOY-CLOUDFLARE-V11.7.4.md', 'DEPLOY-CLOUDFLARE.md',
            'DRIVE-HANDOFF-PROCEDURE.md', 'OPEN-ITEMS-LEDGER.md', 'DEV-WORKLOG.md',
        ],
        'toolchain': {
            'node': 'v22.23.5', 'npm': '10.9.9', 'wrangler': '4.169.1',
            'vitest': '4.1.12', 'typescript': '5.9.3', 'miniflare': '5.20261127.1-beta',
            'note': 'Node 22 is mandatory (package.json engines >=22.12.0). A stale or shim tsc prints '
                    '"not the tsc command" with exit code 0, so the real version was read from node_modules.',
        },
        'dataMigration': {
            'schemaChangedThisRound': False,
            'totalMigrationScripts': 61,
            'range': '0001_init.sql .. 0061_qa007_strategy_verdict_identity.sql',
            'appliedToLocalD1FromScratch': '61/61 on a fresh .wrangler/state-qa008r3 (readback COUNT=61)',
            'log': 'MIGRATIONS-QA008R3.txt',
            'note': 'A production deploy of V11.7.4 must report "No migrations to apply".',
        },
        'verification': {
            'typecheck': 'npm run typecheck (core + worker + web) -> exit 0, no diagnostics',
            'versionGuard': 'node scripts/version-guard.mjs -> exit 0, "All surfaces on 11.7.4" (root package.json included)',
            'tests': {
                'command': 'npm test -- --maxWorkers=1  (run isolated from all other gates)',
                'core': {'files': 2, 'tests': 30, 'status': 'passed'},
                'web': {'files': 2, 'tests': 8, 'status': 'passed'},
                'worker': {'files': 53, 'tests': 346, 'status': 'passed'},
                'total': {'files': 57, 'tests': 384},
                'exitCode': 0,
                'durationSeconds': 214.75,
                'log': 'TEST-QA008R3.txt',
                'baseline': 'QA-007 R2 was 304 tests / 52 files; QA-008 measured 342/342 on the shipped 11.7.3 tree',
            },
            'newSuite': {'file': 'apps/worker/src/__tests__/qa008-pt08-evidence-roots.test.ts', 'tests': 40, 'status': 'passed'},
            'migratedSuites': [
                {'file': 'apps/worker/src/__tests__/qa007-pt08-evidence-honesty.test.ts', 'tests': 26,
                 'reason': 'wrong Solana fixtures replaced with real 64-byte signatures; old values kept as rejected inputs'},
                {'file': 'apps/worker/src/__tests__/pt08-pt09-copy-simulation.test.ts',
                 'reason': 'same fixture correction'},
                {'file': 'apps/worker/src/__tests__/pt08-pt09-copy-simulation.test.ts (NaN fee)',
                 'reason': '{feeUsd: NaN} expectation moved RECEIPT_INCOMPLETE -> COST_DATA_INCOMPLETE (fee present but unusable)'},
                {'file': 'scripts/reverify-qa007.py (PT-08 step)',
                 'reason': 'fabricated sampleTrades used to be accepted-with-fields-ignored; now expects 400 EVIDENCE_FIELDS_NOT_SETTABLE'},
            ],
            'liveSmoke': {
                'runner': 'wrangler dev --local 4.169.1 on 0.0.0.0:8799, ALLOW_LIVE_TRADING=false (PAPER), fresh D1 state',
                'health': 'version 11.7.4 / release V11.7.4 / assetVersion 1174 / buildSurface worker',
                'script': 'scripts/smoke-v1173-pt.py (name is historical; it reads the version from source)',
                'checksPassed': '26/26', 'log': 'SMOKE-QA008R3.txt',
            },
            'independentProbes': [
                {'script': 'scripts/reverify-qa007.py', 'passed': '23/23', 'log': 'REVERIFY-QA007R3.txt'},
                {'script': 'scripts/reverify-qa008.py (NEW)', 'passed': '26/26', 'log': 'REVERIFY-QA008R3.txt',
                 'covers': '9 HTTP evidence-forgery attempts refused with nothing stored; roots A/B/C at report level; '
                           'list-vs-report agreement; discovery provenance (18 rows, 0 unearned verifications)'},
            ],
            'liveHttpChecksTotal': {'passed': 75, 'failed': 0},
            'contrastAudit': {'script': 'scripts/audit-text-contrast.py', 'usages': 605, 'flags': 0, 'log': 'AUDIT-CONTRAST-QA008R3.txt'},
            'androidBundle': '115 web/UI files + 45 assets bundled; android-bundle-meta.json version 11.7.4',
            'extensionZips': 'chrome/edge/firefox rebuilt at 11.7.4, 14 members each',
            'frozenArtifactProtection': 'sha256 -c over all 18 V11.7.3 artifacts before and after every builder run: 0 changed',
            'snapshot': 'VERIFY-QA008R3.txt',
        },
        'pt08Roots': {
            'A_canonicalNetworkIdentity': {
                'status': 'fixed',
                'cause': 'tx-evidence.ts compared chain FAMILIES (EVM_IDS holds both ethereum/1 and base/8453, so two '
                         'different EVM networks shared family "evm"), an unresolvable side skipped the check entirely, '
                         'and opts.chainId was only a fallback so trader-vs-sample networks were never compared.',
                'before': 'sample chainId "ethereum" + receipt chainId "base" (or "not-a-real-chain") -> verified:true, '
                          'code OK_VERIFIED / ONCHAIN_VERIFIED / HISTORICAL_VERIFIED',
                'after': 'canonicalChainId() over CANONICAL_CHAIN_BY_ALIAS; null on any of the three sides -> fail closed '
                         'with the new code CHAIN_UNRESOLVED; sample-vs-trader compared in step 3b (before the receipt) '
                         'and all three compared in step 7',
                'aliasesAccepted': 'ethereum == eth == mainnet == 1 == " 1 "; solana == mainnet-beta == solana_mainnet == 101',
                'aliasesRejected': 'ethereum vs base, 1 vs 8453, bsc vs ethereum, solana mainnet vs devnet, each Cosmos chain '
                                   'separately; bare devnet/testnet are not aliases; legacy "900" keeps its family but has no '
                                   'canonical key and therefore fails closed',
                'regressionFound': 'chainFamilyOf() normalises its input while the alias sets did not, so every '
                                   'separator-bearing alias (mainnet-beta, solana-mainnet, arbitrum-one, zksync-era, '
                                   'cosmos-hub, ton-mainnet) was DEAD and resolved to family unknown. Fixed with '
                                   'toAliasSet(normalizeChainId) plus an invariant test over all 53 canonical aliases.',
            },
            'B_explicitFeeTypeContract': {
                'status': 'fixed',
                'cause': 'Number(null) === Number("") === Number(false) === 0, so a fee nobody supplied was '
                         'indistinguishable from a genuine zero fee; trade?.sourceFeeUsd !== null also meant an explicit '
                         'sample null was read as "no opinion", so sample and receipt used different rules.',
                'before': 'feeUsd null / "" / false -> verified:true and the report stayed historical/verified',
                'after': 'parseStrictNumber() inspects the type BEFORE coercion with 10 named rejection reasons; '
                         'inspectFeeUsd() adds NEGATIVE and a `present` flag; present-but-unusable -> COST_DATA_INCOMPLETE '
                         'only, absent -> RECEIPT_INCOMPLETE + COST_DATA_INCOMPLETE',
                'positiveControl': 'a genuine numeric 0 fee still verifies (0 is a real value, not missing data)',
                'netGrossHalf': 'clampFinitePct -> clampStrictSetting (11 call sites); new exported '
                                'parseCopyBacktestSettings() is the single gate for the HTTP body. The route used '
                                'Number(body.x ?? 25), where "" ?? 25 === "" and Number("") === 0 -> a free simulation '
                                'with a zero take-profit.',
                'deleted': 'isPositiveFinite / isNonNegativeFinite were deleted, not deprecated',
            },
            'C_solanaSignatureBytes': {
                'status': 'fixed',
                'cause': 'BASE58_RE was /^[1-9A-HJ-NP-Za-km-z]{32,44}$/ — that is the ADDRESS character range. A real '
                         '64-byte Ed25519 signature encodes to 88 base58 characters and was rejected, while a 41-character '
                         'address-shaped string (30 bytes) was accepted as a transaction id.',
                'before': '88-char real signature -> invalid; 41/42-char strings -> valid',
                'after': 'non-throwing base58Decode() + isValidSolanaSignature() (exactly 64 bytes) and '
                         'isValidSolanaAddress() (exactly 32 bytes) as separate exported predicates; format is decided on '
                         'decoded byte length, never on character count',
                'byteLengthProof': '87 characters can still decode to 64 bytes; 86 and 89 characters decode to 63 and 65',
                'fixtures': 'SOL_TX = base58(sha512("qa008-fixture-signature-1")) -> 88 chars / 64 bytes, round-trip proven; '
                            'SOL_TX_2 likewise; SOL_ADDRESS = base58(sha256("qa008-fixture-address")) -> 44 chars / 32 bytes '
                            'kept as a negative control. The superseded values are retained as asserted-rejected inputs. '
                            'No on-chain existence is claimed for any fixture.',
                'notSufficientAlone': 'a format-valid hash with no receipt -> NO_RECEIPT; another wallet -> WALLET_MISMATCH; '
                                      'a Solana receipt on an Ethereum row -> CHAIN_MISMATCH',
            },
            'policyVersion': {'before': '1.0.0-qa007-pt08', 'after': '1.1.0-qa008-pt08', 'codes': 13,
                              'newCodes': ['CHAIN_UNRESOLVED', 'TIMESTAMP_INVALID']},
            'simulatorVersion': '2.1.0-qa007-pt08 (unchanged)',
            'threeSurfaceAgreement': {
                'cases': 13, 'passed': 13,
                'surfaces': ['per-sample verdict (verified/code)',
                             'API row (verified_tx_count / statsVerifiable / stats_provenance != HISTORICAL_VERIFIED)',
                             'backtest report (samples[0].verified / verificationCode / verifiedTradeCount / '
                             'unverifiedTradeCount / walletStatsVerifiable / isHistoricalPerformance / historySource / '
                             'dataProvenance / status / verification.reasonFa non-empty)'],
            },
            'receiptLinkageRules': [
                'hash format valid for the claimed network',
                'canonical network equal on all three sides (sample, trader, receipt)',
                'wallet equal on receipt, trader row and sample',
                'block/slot reference present',
                'status CONFIRMED or FINALIZED',
                'finite, non-future timestamp',
                'at least one BUY and one SELL fill, strictly typed',
                'strictly typed fee (present and numeric, 0 allowed)',
            ],
        },
        'reachabilityBoundary': {
            'question': 'QA-008: the HTTP injection path for receipts is unproven — the custom-wallet endpoint only takes '
                        'walletAddress/chainId/displayName.',
            'answer': 'Enforced, not only documented. inspectCustomWalletInput() allows exactly CUSTOM_WALLET_ALLOWED_FIELDS '
                      'and refuses a 35-entry EVIDENCE_SMUGGLING_FIELDS deny-list; POST /api/copy-trade/smart-wallets/custom '
                      'now answers 400 EVIDENCE_FIELDS_NOT_SETTABLE (or INVALID_CUSTOM_WALLET_INPUT) and names the refused '
                      'fields case-insensitively instead of silently ignoring them.',
            'forgeryAttempts': {'tried': 9, 'refused': 9, 'stored': 0},
            'cleanAddStillWorks': '200, samples=4, withEvidence=0, provenance USER_CUSTOM_UNVERIFIED / DEMO_SYNTHETIC, '
                                  'roi/win/pnl 0, performanceStatsVerified false, every sample NO_SOURCE_TX',
            'writers': ['discoverTop10SmartTraders', 'inspectAndAddCustomWallet'],
            'writerFact': 'Both synthesise samples from fetchDexTrendingOverview(); neither can produce a sourceTxHash or a '
                          'sourceReceipt. The only intended receipt writer is a verification pipeline that does not exist yet.',
        },
        'notDone': [
            'No verification pipeline exists, so no receipt was ever fetched from any chain: "a real wallet with real '
            'history is correctly VERIFIED" is untested end to end.',
            'No on-chain activity of any kind (nothing created, submitted or fetched).',
            'No git push: public main is still e860ae41cea2cd8e1d91473182a9c02cc44fd914 and neither tag is public. '
            'D14-PUSH-KIT-QA008R3.md is the owner-executed kit.',
            'No production deploy: deploy-production.sh was never run with --yes-deploy and no --remote D1 command was used.',
            'D12 device/keyboard/extension-install acceptance not executed (plan delivered instead).',
            'No browser exists in this sandbox, so the UI change is verified by typecheck + data contract only.',
            'No Gradle/APK build; the Android asset bundle was synced only.',
            'FTU-01..09 and VD-01..24 untouched (separate offices, out of the agreed scope).',
            'TON hash format is still deliberately loose and is never sufficient on its own.',
            'Legacy chainId "900" intentionally fails closed (family known, no canonical key).',
        ],
        'defectsFoundByOurOwnNewTests': [
            'Dead separator-bearing chain aliases in chainFamilyOf() (root A regression).',
            'Root package.json was not a version-sync target while build-android.mjs reads it, so the Android bundle was '
            'stamped with the previous release. Caught only by section10-security-and-surfaces.test.ts.',
            'Two probe scripts pinned the release version / policy strings, which would report false failures after a bump; '
            'they now read those values from source.',
            'reverify-qa008.py initially looked up row["sampleTrades"], but the API carries samples as the JSON string '
            'recent_trades_json, so "no sample carries a tx hash" passed on zero samples. Now parsed with a len>0 assertion.',
        ],
        'securityNotes': [
            '.dev.vars is gitignored, never zipped, never uploaded; restored byte-identical after the PAPER run '
            '(sha256 e0359a0e2d15929cd609f1ee526106e3e181d8d9d7f21998438e941acfcb25d1).',
            'ALLOW_LIVE_TRADING was set to false for the live rehearsal and the file was restored and hash-verified afterwards.',
            'Secret sweep over every artifact including all ZIP members: see prepare-drive-handoff.py output / plan JSON.',
            'Local/PAPER only: no LIVE trading authorization, no production deploy, no real funds.',
        ],
        'ledgersUntouched': 'FTU-01..09 and VD-01..24 keep their own independent offices and are NOT closed by these PT '
                            'fixes; QA-accepted historical IDs are not re-claimed.',
        'artifacts': {
            'completeProject': art('completeProject', f'dollarino-complete-project-v{VERSION}.zip'),
            'androidStudioProject': art('androidStudioProject', f'dollarino-android-studio-project-v{VERSION}.zip'),
            'extensionChrome': art('extensionChrome', f'dollarino-extension-chrome-v{VERSION}.zip'),
            'extensionEdge': art('extensionEdge', f'dollarino-extension-edge-v{VERSION}.zip'),
            'extensionFirefox': art('extensionFirefox', f'dollarino-extension-firefox-v{VERSION}.zip'),
        },
        'gitIdentity': {
            'commit': COMMIT, 'tag': TAG, 'tree': TREE, 'trackedFiles': TRACKED,
            'mainHeadAfterPostFreezeDocs': subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=ROOT, text=True).strip(),
            'previousTag': 'v11.7.3-qa007-r2',
            'previousTagCommit': 'd52e83f0bab3b3eae23086ece8a3db5093dd59f8',
            'repository': 'local; public remote github.com/AvidKiya/Dollarino still at e860ae41cea2cd8e1d91473182a9c02cc44fd914 (owner-executed push)',
            'note': 'The complete ZIP is the tagged tree verbatim (membership = git ls-tree -r --name-only <tag>). '
                    'Post-freeze documentation commits are deliberately NOT inside the ZIP.',
        },
        'packaging': {
            'tool': f'scripts/package-release.py --from-tag {TAG} --round QA008-R3',
            'membership': f'git ls-tree -r --name-only {TAG} ({TRACKED} files)',
            'bytes': 'each member read with `git show <tag>:<path>`; deterministic ZipInfo (2026-11-30 00:00:00, 0644)',
            'proof': f'scripts/package-release.py --verify-tag {TAG} -> IDENTICAL (620 tag files == 620 zip members, '
                     '0 only-in-zip, 0 only-in-tag, 0 byte mismatches)',
            'versionDerivation': 'All artifact names are derived from apps/worker/src/version.ts; nothing is pinned, so a '
                                 'bump can never overwrite a previous round\'s frozen, hash-recorded ZIPs.',
        },
        'handoffProcedure': 'DRIVE-HANDOFF-PROCEDURE.md v1.1 (same folder/public link as every previous round)',
    }


def main() -> int:
    mode = sys.argv[1] if len(sys.argv) > 1 else 'A'
    m = base()
    if mode == 'A':
        m['artifacts']['evidencePack'] = {
            'fileName': f'dollarino-qa008-r3-evidence-v{VERSION}.zip',
            'note': 'PASS A placeholder: this snapshot is embedded in the evidence ZIP, so it must not carry that ZIP\'s '
                    'own hash. The standalone manifest (pass B, uploaded to Drive) is authoritative.',
        }
    else:
        m['artifacts']['evidencePack'] = art(
            'evidencePack', f'dollarino-qa008-r3-evidence-v{VERSION}.zip',
            note='the manifest copy embedded in this ZIP is the pass-A snapshot and predates the ZIP\'s own hash; this '
                 'standalone manifest is authoritative for every artifact')
        m['artifacts']['postFreezeGitBundle'] = art(
            'postFreezeGitBundle', 'dollarino-postfreeze-qa008r3.bundle',
            purpose='restart-proof release identity: git bundle create --all (main HEAD incl. post-freeze docs + both tags). '
                    'Restore with: git clone <bundle> Dollarino')
        m['artifacts']['releaseGitBundle'] = art(
            'releaseGitBundle', f'dollarino-git-bundle-{TAG}.bundle',
            purpose=f'tag-exact bundle for the D14 owner push (contains {TAG} and its full ancestry)')
        m['driveUploads'] = {'round': 'QA008-R3', 'manifest': 'self (this file, uploaded last)',
                             'note': 'filled in after the Drive calls; see drive-handoff-plan-QA008R3.json'}
    with open(OUT, 'w', encoding='utf-8') as fh:
        json.dump(m, fh, indent=1, ensure_ascii=False)
        fh.write('\n')
    print(f'pass {mode}: wrote {OUT} ({os.path.getsize(OUT):,} B) sha256 {sha256_file(OUT)[:20]}…')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
