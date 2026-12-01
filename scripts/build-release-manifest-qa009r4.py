#!/usr/bin/env python3
"""PINNED HISTORICAL BUILDER — QA009-R4 / V11.7.5 (frozen; refuses to run off-round).

This file is the tool that produced exports/RELEASE-MANIFEST-V1175.json for tag v11.7.5-qa009-r4. It is
kept byte-faithful (plus the guard below) so the R4 manifest stays reproducible, and it is NOT the tool
for the current round: scripts/build-release-manifest.py is. QA-010 (QA010-C01) requires that the tool a
consumer receives from the frozen tree is safe to invoke, so this pinned copy refuses to run when the
tree has moved on, exactly like scripts/build-release-manifest-qa008r3.py does for R3.

Original purpose (unchanged): build the round's RELEASE-MANIFEST-V<ver>.json in two passes (anti-cycle rule §5).

Pass A: hash every artifact EXCEPT the evidence pack, write the manifest.
        -> the evidence ZIP is then rebuilt so the manifest copy it embeds is this pre-hash snapshot
           and therefore cannot contain the evidence ZIP's own hash.
Pass B: hash the (rebuilt) evidence pack + both git bundles into the standalone manifest, which is
        the authoritative copy uploaded to Drive (uploaded LAST — a file never contains its own id).

Round safety (learned the hard way on 2026-12-01, see `incidentNotes`):
  * the release version is READ from apps/worker/src/version.ts, never hardcoded;
  * the tag/commit/tree/file-count are READ from git for that tag, never hardcoded;
  * the output filename is derived from the version, so a new round can never overwrite a previous
    round's published, hash-recorded manifest;
  * a previous round's builder is a separate, pinned, guarded script
    (scripts/build-release-manifest-qa008r3.py) and refuses to run off-round;
  * if the output already exists and carries real Drive ids (i.e. it was published), this script
    refuses to rewrite it without --force-published.
"""
from __future__ import annotations

import argparse
import datetime
import hashlib
import json
import os
import re
import subprocess
import sys

# The tree this builder describes is the tree it was UNPACKED INTO (file-relative), with an env
# override for scripted use. QA-010 / QA010-C01: a pinned builder that reads a hardcoded absolute
# path ignores the copy a consumer actually received, so its off-round guard could pass while the
# delivered tree had moved on.
ROOT = os.environ.get('DOLLARINO_REPO') or os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXPORTS = os.environ.get('DOLLARINO_EXPORTS', '/home/user/exports')
PINNED_VERSION = '11.7.5'
ROUND = 'QA009-R4'
ROUND_LABEL = 'QA-009 round 4 (R4)'
ROUND_SUFFIX = 'qa009-r4'
RU = ROUND.replace('-', '')   # 'QA009R4' — the log/doc name convention for this round


def sh(*args: str) -> str:
    return subprocess.check_output(list(args), cwd=ROOT, text=True).strip()


def release_version() -> str:
    with open(os.path.join(ROOT, 'apps/worker/src/version.ts'), encoding='utf-8') as fh:
        m = re.search(r"DOLLARINO_VERSION\s*=\s*'([^']+)'", fh.read())
    if not m:
        raise SystemExit('cannot read DOLLARINO_VERSION from apps/worker/src/version.ts')
    return m.group(1)


# GUARD (QA-010 / QA010-C01): this builder writes a PUBLISHED, hash-recorded manifest. Invoking it while
# the tree is on a later version would rewrite a frozen artifact with a stale-round body — the exact
# accident recorded in incidentNotes.manifestRegeneration for the R3 manifest.
if '--force-previous-round' not in sys.argv:
    _current = release_version()
    if _current != PINNED_VERSION:
        raise SystemExit(
            f'REFUSED: this builder is pinned to QA009-R4 / V{PINNED_VERSION} but the tree is on V{_current}. '
            'Use scripts/build-release-manifest.py --round-spec scripts/release-rounds/<ROUND>.json for the '
            'current round. (--force-previous-round only if you truly mean to regenerate a published artifact.)')

VERSION = release_version()
ASSET_TAG = VERSION.replace('.', '')
TAG = f'v{VERSION}-{ROUND_SUFFIX}'
COMMIT = sh('git', 'rev-parse', f'{TAG}^{{commit}}')
TREE = sh('git', 'rev-parse', f'{TAG}^{{tree}}')
TRACKED = int(sh('bash', '-c', f'git ls-tree -r --name-only {TAG} | wc -l'))
OUT = os.path.join(EXPORTS, f'RELEASE-MANIFEST-V{ASSET_TAG}.json')

PREV_TAG = 'v11.7.4-qa008-r3'
PREV_COMMIT = '63d77613e36b6150687f352b24511812fa532937'
PREV_MANIFEST = 'RELEASE-MANIFEST-V1174.json'
PUBLIC_MAIN = 'e860ae41cea2cd8e1d91473182a9c02cc44fd914'


def sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, 'rb') as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def art(fname: str, **extra) -> dict:
    p = os.path.join(EXPORTS, fname)
    if not os.path.exists(p):
        raise SystemExit(f'MISSING ARTIFACT: {p} — build it before hashing it (never record a guess)')
    d = {'fileName': fname, 'bytes': os.path.getsize(p), 'sha256': sha256_file(p)}
    d.update(extra)
    return d


def base() -> dict:
    return {
        'releaseId': f'v{VERSION}-{ROUND_SUFFIX}-wallet-identity-{datetime.datetime.now(datetime.timezone.utc):%Y%m%d}',
        'version': VERSION,
        'round': ROUND_LABEL,
        'generatedAtUtc': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
        'baselineReference': {
            'priorReleaseId': PREV_TAG,
            'priorManifest': PREV_MANIFEST,
            'priorTag': PREV_TAG,
            'priorCommit': PREV_COMMIT,
            'priorTrackedFiles': 620,
            'priorMainHeadAfterPostFreezeDocs': 'ab66a7f344e92866e48706f505452bc8cac925de',
            'versionSourceOfTruth': [
                'apps/worker/src/version.ts (DOLLARINO_VERSION)',
                'apps/web/src/lib/version.ts (APP_VERSION)',
                'apps/web/public/sw.js (CACHE_NAME)',
                'apps/extension/manifest.json + manifests/manifest.{edge,firefox}.json (version)',
                'apps/android/app/build.gradle.kts (versionName/versionCode)',
                'package.json (version — build-android.mjs reads it)',
            ],
            'note': 'This manifest derives every identity value from source and git at run time; nothing in it is '
                    'hand-pinned, so a bump cannot silently describe the previous release.',
        },
        'scope': 'QA-009: QA009-D (wallet identity was case-flattened, PT-08 evidence honesty) + the same defect '
                 'class swept through four other comparison sites (two of them payment paths) + §6 custom-wallet '
                 'HTTP contract made a real allow-list + refreshed D14 push kit + executable D12 acceptance form. '
                 'FTU-01..09 and VD-01..24 untouched by agreement. QA-009 is NOT a LIVE authorization.',
        'sectionReport': f'QA009-RESPONSE-V{VERSION}-R4.md',
        'companionDocs': [
            f'D14-PUSH-KIT-{RU}.md', f'D12-ACCEPTANCE-PLAN-{RU}.md',
            f'DEPLOY-CLOUDFLARE-V{VERSION}.md', 'DEPLOY-CLOUDFLARE.md',
            'DRIVE-HANDOFF-PROCEDURE.md', 'OPEN-ITEMS-LEDGER.md', 'DEV-WORKLOG.md',
        ],
        'toolchain': {
            'node': 'v22.23.5', 'npm': '10.9.9', 'wrangler': '4.169.1',
            'vitest': '4.1.12', 'typescript': '5.9.3', 'miniflare': '5.20261127.1-beta',
            'note': 'Node 22 is mandatory (package.json engines >=22.12.0). A stale or shim tsc prints '
                    '"not the tsc command" with exit code 0, so the real version was read from node_modules '
                    '(see VERIFY-QA009R4.txt).',
        },
        'dataMigration': {
            'schemaChangedThisRound': False,
            'totalMigrationScripts': 61,
            'range': '0001_init.sql .. 0061_qa007_strategy_verdict_identity.sql',
            'appliedToLocalD1FromScratch': '61/61 on a fresh .wrangler/state-qa009r4 (61 ✅ rows in the final render)',
            'log': 'MIGRATIONS-QA009R4.txt',
            'note': f'A production deploy of V{VERSION} must report "No migrations to apply".',
        },
        'verification': {
            'typecheck': 'npm run typecheck (core + worker + web) -> exit 0, no diagnostics (TYPECHECK-QA009R4.txt)',
            'versionGuard': f'node scripts/version-guard.mjs -> exit 0, "✓ All surfaces on {VERSION}"',
            'tests': {
                'command': 'npm test -- --maxWorkers=1  (run ALONE — see incidentNotes.testGatePollution)',
                'core': {'files': 2, 'tests': 30, 'status': 'passed'},
                'web': {'files': 2, 'tests': 8, 'status': 'passed'},
                'worker': {'files': 56, 'tests': 407, 'status': 'passed'},
                'total': {'files': 60, 'tests': 445},
                'exitCode': 0,
                'durationsSeconds': {'core': 1.70, 'web': 3.40, 'worker': 232.81},
                'log': 'TEST-QA009R4.txt',
                'baseline': 'QA-008 R3 was 384 tests / 57 files (all still passing); +61 tests / +3 files this round',
            },
            'newSuites': [
                {'file': 'apps/worker/src/__tests__/qa009-pt08-wallet-identity.test.ts', 'tests': 30,
                 'covers': "QA's exact case-flip pair on all three surfaces; same-address control; the published "
                           'WALLET_IDENTITY_RULES matrix; per-chain checksums against real vectors; the removed '
                           'sameWallet(); the 14-code union and the policy version'},
                {'file': 'apps/worker/src/__tests__/qa009-wallet-identity-sweep.test.ts', 'tests': 21,
                 'covers': 'the four swept sites, including the REAL SQL predicate against a real D1 users table '
                           'built from migrations/*.sql, plus source guards that fail if a LOWER() wallet compare '
                           'is reintroduced'},
                {'file': 'apps/worker/src/__tests__/qa009-section6-custom-wallet-contract.test.ts', 'tests': 10,
                 'covers': '5 validator cases + 5 real HTTP cases over Miniflare D1 with a real JWT: the seven '
                           'known evidence fields, unknown fields, QA\'s nested body, no-persist proof, '
                           'validation-before-write ordering'},
            ],
            'migratedSuites': [
                {'file': 'apps/worker/src/__tests__/qa008-pt08-evidence-roots.test.ts', 'tests': 40,
                 'reason': 'fixtures were never real addresses on their claimed chain; helpers now derive the wallet '
                           'from the chain under test, the pinned code count went 13 -> 14 (WALLET_MALFORMED) and '
                           'the policy pin to 1.2.0-qa009-d'},
                {'file': 'apps/worker/src/__tests__/qa007-pt08-evidence-honesty.test.ts',
                 'reason': 'same fixture correction + policy pin; one seed assertion that PINNED THE DEFECT '
                           '(isCuratedSmartSeedWallet(solanaSeed.toUpperCase()) === true) was migrated to false with '
                           'an EVM positive control added beside it — the fix was not reverted to satisfy a test'},
                {'file': 'apps/worker/src/__tests__/pt08-pt09-copy-simulation.test.ts',
                 'reason': 'same fixture correction'},
                {'file': 'apps/worker/src/dex/smart-copy.ts (CURATED_SMART_SEEDS)',
                 'reason': 'two shipped demo seeds were not valid addresses on their own chain; the DATA was '
                           'repaired, the matcher was not loosened'},
            ],
            'liveSmoke': {
                'runner': f'wrangler dev --local 4.169.1 on 0.0.0.0:8799, ALLOW_LIVE_TRADING=false (PAPER), '
                          'fresh migrated D1 state',
                'health': f'version {VERSION} / release V{VERSION} / assetVersion {ASSET_TAG} / buildSurface worker',
                'script': 'scripts/smoke-v1173-pt.py (name is historical; it reads the version from source)',
                'checksPassed': '26/26', 'log': f'SMOKE-{RU}.txt',
            },
            'independentProbes': [
                {'script': 'scripts/reverify-qa007.py', 'passed': '23/23', 'log': 'REVERIFY-QA007R4.txt'},
                {'script': 'scripts/reverify-qa008.py', 'passed': '26/26', 'log': 'REVERIFY-QA008R4.txt'},
                {'script': 'scripts/reverify-qa009.py (NEW)', 'passed': '38/38', 'log': 'REVERIFY-QA009R4.txt',
                 'covers': 'identity source invariants (sameWallet gone, chain-aware compares present, policy/code '
                           'count read from source), the WALLET_IDENTITY_RULES matrix over HTTP, QA\'s pair on all '
                           'three surfaces, §6 HTTP contract matrix (known/unknown/nested/no-persist), and '
                           '"no reachable path can produce a verified track record"'},
            ],
            'liveHttpChecksTotal': {'passed': 113, 'failed': 0},
            'contrastAudit': {'script': 'scripts/audit-text-contrast.py', 'usages': 605, 'flags': 0,
                              'log': f'AUDIT-CONTRAST-{RU}.txt'},
            'androidBundle': f'115 web/UI files bundled; android-bundle-meta.json version {VERSION}',
            'extensionZips': f'chrome 423,669 B / edge 423,677 B / firefox 423,745 B, rebuilt at {VERSION}, '
                             '14 members each',
            'frozenArtifactProtection': 'every V11.7.3 and V11.7.4 artifact name is version-suffixed, so this round '
                                        'wrote new files only; the R3 manifest was restored byte-exact after an '
                                        'accidental regeneration (see incidentNotes)',
            'snapshot': f'VERIFY-{RU}.txt',
        },
        'qa009dWalletIdentity': {
            'status': 'fixed at the cause + swept + covered',
            'cause': 'tx-evidence.ts compared wallet ownership with a.trim().toLowerCase() === b.trim().toLowerCase() '
                     '(sameWallet) and called it from three checks without a chain. Case folding is correct for EVM '
                     'hex and destroys identity for base58/base64/bech32 families.',
            'qaFixture': {
                'chain': 'solana', 'hash': 'a real 64-byte base58 signature', 'status': 'confirmed',
                'traderAndSampleWallet': '9CRPcFFuj8L8GqE796TE7vE8685Th8q2Rxf8dCXtDPV2',
                'receiptWallet': '9cRPcFFuj8L8GqE796TE7vE8685Th8q2Rxf8dCXtDPV2',
                'difference': 'second character only — both are valid, distinct Solana accounts',
            },
            'before': {
                'verifier': '{verified:true, code:"VERIFIED"}',
                'report': 'OK_VERIFIED + HISTORICAL_VERIFIED + ONCHAIN_VERIFIED, verifiedTradeCount 1',
                'list': 'statsVerifiable:true, verified_tx_count 1',
            },
            'after': {
                'verifier': '{verified:false, code:"WALLET_MISMATCH"}',
                'report': 'OK_UNVERIFIED + DEMO_SYNTHETIC + UNVERIFIED_MODEL, verifiedTradeCount 0',
                'list': 'statsVerifiable:false, verified_tx_count 0',
                'control': 'the same-address control still returns VERIFIED',
            },
            'newModule': 'apps/worker/src/dex/chain-address-identity.ts (37,115 B) — the ONLY place address/chain '
                         'identity lives now: non-throwing base58/bech32 decoders, CRC16/XMODEM, EIP-55 via '
                         'keccak_256, Tron base58check (double SHA-256), TON friendly+raw, Cosmos bech32 polymod with '
                         'network-specific HRP; canonical identities are family-prefixed (solana:, evm:0x, tron:, '
                         'ton:<wc>:, cosmos:<hrp>:) so cross-family collision is structurally impossible',
            'rulesMatrix': 'WALLET_IDENTITY_RULES (5 families x alphabet/prefix/byte length/checksum/canonical form/'
                           'case-flip effect) is published in code and asserted by tests — QA acceptance (b)',
            'newCode': {'name': 'WALLET_MALFORMED', 'codesBefore': 13, 'codesAfter': 14,
                        'reason': 'a receipt wallet that is not a well-formed address on the claimed chain is a '
                                  'different fact from "a different wallet"; both fail closed, neither claims reach'},
            'removedDeadCode': 'an early draft added WALLET_IDENTITY_UNRESOLVED; reachability review showed the chain '
                               'checks fire first, so it was unreachable. Removed rather than shipped — an '
                               'unresolvable network stays CHAIN_UNRESOLVED',
            'policyVersion': {'before': '1.1.0-qa008-pt08', 'after': '1.2.0-qa009-d'},
            'simulatorVersion': '2.1.0-qa007-pt08 (unchanged)',
            'sweep': [
                {'site': 'routes/subscriptions.ts (TRON TRC20 subscription payment match)',
                 'before': '(t.to_address).toLowerCase() === expectedWallet.toLowerCase()',
                 'after': "sameWalletOnChain('tron', …) for recipient AND contract"},
                {'site': 'services/treasury.ts (TRON treasury deposit match)',
                 'before': '(tx.from)/(tx.to) lowercased', 'after': "sameWalletOnChain('tron', …)"},
                {'site': 'services/server-fee.ts (four-slot referral-fraud set)',
                 'before': 'one normAddr() lowercasing EVM+TRON+Solana+TON',
                 'after': 'walletIdentityKeyForSlot(slot, value) per slot'},
                {'site': 'routes/trustwallet.ts (SQL twin of the fraud set)',
                 'before': "LOWER(COALESCE(trust_wallet_tron,'')) = ? x3",
                 'after': 'EVM keeps LOWER()=LOWER(); TRON/Solana/TON compared exactly, values bound raw'},
            ],
            'deliberatelyLeft': 'EVM-only lowercase sites keep LOWER() with justifying comments (ABI topic padding, '
                                'log topics, provider queries, signature recovery, dex/evm-tx.ts) and LOWER(tx_hash) '
                                'stays (a 64-hex id has no case identity)',
            'seedsRepaired': [
                {'chain': 'ethereum', 'before': '0x5a52E96BACdabb82fd05763E25335261B270Efcb (fails EIP-55)',
                 'after': '0x5a52E96BAcdaBb82fd05763E25335261B270Efcb (same account, valid checksum)'},
                {'chain': 'ton', 'before': 'EQC8zQ7tP4M9R3nL2xH5V8bW6aJ1dK9fY0sG3uN4cM7pQ2z (47 chars, not an address)',
                 'after': 'EQDI9KHZK35QY/Go1MK55/OhXYwrTm8anTx7Xi+KTRybbquf (workchain 0, CRC16 verified)'},
            ],
            'seedMatching': 'CURATED_SMART_SEED_INDEX: Map<`${canonicalChainId}|${identityKey}`> + '
                            'findCuratedSmartSeed(chainId, wallet); the chain-agnostic text fallback was removed, so '
                            'a case-flipped Solana/Tron/TON address can no longer be labelled DEMO_SEED (or escape '
                            'that label) by letter case',
        },
        'section6Contract': {
            'question': 'QA §6: the docs/comments claimed a 3-field allow-list while the code rejected known evidence '
                        'fields and silently dropped everything else; nested:{sourceReceipt:{}} returned 200, was '
                        'never persisted and produced no verified samples.',
            'decision': "QA's option A — truly reject unknowns (the stronger of the two offered).",
            'after': 'inspectCustomWalletInput refuses two ways: known evidence fields -> 400 '
                     'EVIDENCE_FIELDS_NOT_SETTABLE (named); ANY other unknown key -> 400 UNKNOWN_FIELDS_NOT_ACCEPTED '
                     '(sorted, named, allowedFields echoed). The output object is rebuilt from the allowed fields '
                     'only, never spread from the request; wrong-typed allowed fields are dropped, never coerced.',
            'qaNestedBody': {'before': '200, silently ignored, nothing persisted',
                             'after': '400 UNKNOWN_FIELDS_NOT_ACCEPTED with unknownFields ["nested"], 0 rows persisted'},
            'knownEvidenceFields': 7,
            'realClients': 'apps/web/src/components/SmartCopyProHub.tsx sends exactly the three allowed fields, so no '
                           'shipped client changes behaviour; the contract is now what the docs said',
        },
        'notDone': [
            'No verification pipeline exists, so no receipt was ever fetched from any chain; the positive path "a real '
            'wallet with real history is correctly VERIFIED" remains untested end to end.',
            'QA acceptance (d) — one positive and one negative end-to-end check with traceable read-only receipt '
            'provenance — was NOT executed (impossible in this build). It is recorded as open ledger item QA009-E2E '
            'with the written plan; it is a precondition for enabling a pipeline, not a defect in this one.',
            'No on-chain activity of any kind: no RPC, explorer or indexer call, nothing created, submitted or fetched.',
            'No git push: public main is still e860ae41cea2cd8e1d91473182a9c02cc44fd914 and no release tag is public. '
            f'D14-PUSH-KIT-{RU}.md is the owner-executed kit.',
            'No production deploy: deploy-production.sh was never run with --yes-deploy and no --remote D1 command was used.',
            'D12 device/keyboard/extension-install acceptance not executed (an executable form was delivered instead: '
            f'D12-ACCEPTANCE-PLAN-{RU}.md). No Gradle/APK build; the Android asset bundle was synced only.',
            'No browser exists in this sandbox: no DOM was opened, so the new Persian reason strings (including '
            'WALLET_MALFORMED) are proven present in the source table and in API payloads but NOT visually rendered.',
            'FTU-01..09 and VD-01..24 untouched (separate offices, out of the agreed scope).',
            'TON hash format is still deliberately loose (32 bytes, any hex) and is never sufficient on its own; '
            'friendly vs raw spellings are not equated inside SQL (equally untrue before) — ledger QA009-TONSQL.',
            'LOWER(token_address) in three copy-position/listing-sniper queries is the same class of case-flattening '
            'applied to ASSET identity and was deliberately left for its own review — ledger QA009-ASSET.',
            'The discovery demo seeds still ship (labelled DEMO_SEED, never statsVerifiable); removing them remains an '
            'owner scope decision.',
        ],
        'defectsFoundByOurOwnNewTests': [
            'Two shipped CURATED_SMART_SEEDS entries were not valid addresses on their own chain (one failed EIP-55, '
            'one was a 47-character non-address) — found only because the new identity module validates every seed.',
            'An existing test PINNED the defect: it asserted that upper-casing a Solana curated seed still matched the '
            'seed set. Migrated to assert the correct behaviour, with an EVM positive control added.',
            'The first draft of the fix added an unreachable verification code (WALLET_IDENTITY_UNRESOLVED); '
            'reachability review removed it instead of shipping dead code.',
            'Six of the 38 checks in the new probe were probe bugs, not product bugs (a comment-quoted source line, a '
            'field counted in its own type declaration, the backtest body nesting under body["report"]); fixed in the '
            'probe, then 38/38.',
        ],
        'incidentNotes': {
            'manifestRegeneration': 'On 2026-12-01 scripts/build-release-manifest.py was invoked with `--help`, which '
                                    'the old argv parsing read as a pass name, so it REWROTE the frozen R3 manifest '
                                    'exports/RELEASE-MANIFEST-V1174.json (17,564 B, sha256 b3dd6f50b1c1e58095bb…) with '
                                    'a stale-round body and the new main HEAD. The published copy was restored '
                                    'byte-exact by downloading it from Drive (23,627 B, sha256 '
                                    'c54062cce11115ec6be5b5ddc79829b9e6b9e04f3a1ff04f152de347c4bd3d20). Prevention: '
                                    'this builder is version/git-derived and argparse-based, and the pinned R3 builder '
                                    'was renamed scripts/build-release-manifest-qa008r3.py and now REFUSES to run when '
                                    'the tree is off-round. No published Drive file was ever affected.',
            'testGatePollution': 'The first full test-gate run of this round was executed CONCURRENTLY with the live '
                                 'PAPER worker; CPU starvation made one admin-guard test take 788,754 ms and fail. That '
                                 'log was deleted and the gate re-run alone (TEST-QA009R4.txt, exit 0, 445/445). '
                                 'Rule recorded: never run the test gate while a wrangler worker is up.',
            'environmentRegressions': 'Five separate regressions of the local git state have now occurred in this '
                                      'environment (HEAD rewound, tag objects lost, mode-only diffs on two scripts). '
                                      'Each was recovered from exports/dollarino-postfreeze-*.bundle and re-proved; '
                                      'this round\'s recovery restored HEAD ab66a7f and re-verified '
                                      '--verify-tag v11.7.4-qa008-r3 -> IDENTICAL (620/620) before any R4 work.',
            'cjkGlyph': 'DEPLOY-CLOUDFLARE-V11.7.4.md (frozen, hash-published) contains one CJK closing-bracket glyph '
                        '(U+300D) where a Persian guillemet belongs. It was NOT edited, to keep the published bytes '
                        'matching the V11.7.4 tag/ZIP; corrected in DEPLOY-CLOUDFLARE-V11.7.5.md and recorded as '
                        'ledger item QA009-DOC-CJK.',
            'rateLimitArtifact': 'Running two probe passes back-to-back against one worker makes /api/auth/register '
                                 'return 429, which cascades into misleading "no token" failures. Every published '
                                 'probe log is a single clean pass on a freshly migrated instance.',
        },
        'securityNotes': [
            '.dev.vars is gitignored, never zipped, never uploaded; sha256 '
            'e0359a0e2d15929cd609f1ee526106e3e181d8d9d7f21998438e941acfcb25d1 (PAPER: ALLOW_LIVE_TRADING=false) — '
            're-verified in VERIFY-QA009R4.txt.',
            'wrangler.toml keeps ALLOW_LIVE_TRADING="true" as the production default; flipping it is out of scope and '
            'needs a separate explicit owner authorization. QA-009 is NOT that authorization.',
            'Local/PAPER only: no LIVE trading, no production deploy, no real funds, no on-chain call.',
        ],
        'ledgersUntouched': 'FTU-01..09 and VD-01..24 keep their own independent offices and are NOT closed by these '
                            'PT fixes; QA-accepted historical IDs are not re-claimed. New open items recorded by this '
                            'round: QA009-E2E, QA009-ASSET, QA009-TONSQL, QA009-DOC-CJK.',
        'honestyBoundary': 'QA009-D is an INTERNAL TRUST BOUNDARY fix, not a proven public exploit: QA proved that the '
                           'real function accepted wrong ownership and that two real downstream surfaces reported it, '
                           'using controlled fixtures. No injection through public HTTP, no asset change, no access to '
                           'another wallet and no theft was demonstrated, because no receipt pipeline exists yet. The '
                           'report states both halves explicitly and claims neither direction beyond the evidence.',
        'artifacts': {
            'completeProject': art(f'dollarino-complete-project-v{VERSION}.zip'),
            'androidStudioProject': art(f'dollarino-android-studio-project-v{VERSION}.zip'),
            'extensionChrome': art(f'dollarino-extension-chrome-v{VERSION}.zip'),
            'extensionEdge': art(f'dollarino-extension-edge-v{VERSION}.zip'),
            'extensionFirefox': art(f'dollarino-extension-firefox-v{VERSION}.zip'),
        },
        'gitIdentity': {
            'commit': COMMIT, 'tag': TAG, 'tree': TREE, 'trackedFiles': TRACKED,
            'mainHeadAfterPostFreezeDocs': sh('git', 'rev-parse', 'HEAD'),
            'previousTag': PREV_TAG,
            'previousTagCommit': PREV_COMMIT,
            'repository': f'local; public remote github.com/AvidKiya/Dollarino still at {PUBLIC_MAIN} (owner-executed push)',
            'note': 'The complete ZIP is the tagged tree verbatim (membership = git ls-tree -r --name-only <tag>). '
                    'Post-freeze documentation commits (gate logs, push kit, D12 form, deploy procedure, worklog, '
                    'handoff note) are deliberately NOT inside the ZIP.',
        },
        'packaging': {
            'tool': f'scripts/package-release.py --from-tag {TAG} --round {ROUND}',
            'membership': f'git ls-tree -r --name-only {TAG} ({TRACKED} files)',
            'bytes': 'each member read with `git show <tag>:<path>`; deterministic ZipInfo (2026-11-30 00:00:00, 0644)',
            'proof': f'scripts/package-release.py --verify-tag {TAG} -> IDENTICAL ({TRACKED} tag files == '
                     f'{TRACKED} zip members, 0 only-in-zip, 0 only-in-tag, 0 byte mismatches)',
            'versionDerivation': 'All artifact names are derived from apps/worker/src/version.ts; nothing is pinned, so '
                                 "a bump can never overwrite a previous round's frozen, hash-recorded ZIPs.",
        },
        'handoffProcedure': 'DRIVE-HANDOFF-PROCEDURE.md v1.1 (same folder/public link as every previous round)',
    }


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--pass', dest='mode', choices=['A', 'B'], default='A',
                    help='A = pre-evidence-ZIP snapshot (embedded in the ZIP); '
                         'B = authoritative standalone manifest (hashed evidence ZIP + bundles)')
    ap.add_argument('--force-published', action='store_true',
                    help='allow rewriting an output manifest that already carries Drive ids')
    args = ap.parse_args()

    if os.path.exists(OUT):
        try:
            prior = json.load(open(OUT, encoding='utf-8'))
        except Exception:
            prior = {}
        ids = json.dumps(prior.get('driveUploads') or {})
        if re.search(r'"[A-Za-z0-9_-]{25,}"', ids) and not args.force_published:
            raise SystemExit(
                f'REFUSED: {OUT} already carries Drive ids (it was published). Rewriting a published manifest breaks '
                'every hash/id statement made about it. Pass --force-published only if you intend to re-publish.')

    m = base()
    evidence_zip = f'dollarino-qa009-r4-evidence-v{VERSION}.zip'
    if args.mode == 'A':
        m['artifacts']['evidencePack'] = {
            'fileName': evidence_zip,
            'note': "PASS A placeholder: this snapshot is embedded in the evidence ZIP, so it must not carry that "
                    "ZIP's own hash. The standalone manifest (pass B, uploaded to Drive) is authoritative.",
        }
    else:
        m['artifacts']['evidencePack'] = art(
            evidence_zip,
            note='the manifest copy embedded in this ZIP is the pass-A snapshot and predates the ZIP\'s own hash; this '
                 'standalone manifest is authoritative for every artifact')
        m['artifacts']['releaseGitBundle'] = art(
            f'dollarino-git-bundle-{TAG}.bundle',
            purpose=f'tag-exact bundle for the D14 owner push (contains {TAG} and its full ancestry)')
        m['artifacts']['postFreezeGitBundle'] = art(
            f'dollarino-postfreeze-qa009r4.bundle',
            purpose='restart-proof release identity: git bundle create --all (main HEAD incl. post-freeze docs + all '
                    'tags). Restore with: git clone <bundle> Dollarino')
        m['driveUploads'] = {'round': ROUND, 'manifest': 'self (this file, uploaded last)',
                             'note': f'filled in after the Drive calls; see drive-handoff-plan-{ASSET_TAG}R4.json'}
    with open(OUT, 'w', encoding='utf-8') as fh:
        json.dump(m, fh, indent=1, ensure_ascii=False)
        fh.write('\n')
    print(f'pass {args.mode}: wrote {OUT} ({os.path.getsize(OUT):,} B) sha256 {sha256_file(OUT)}')
    print(f'identity: {TAG} -> {COMMIT} tree {TREE} tracked {TRACKED} version {VERSION}')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
