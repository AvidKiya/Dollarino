#!/usr/bin/env python3
"""Release repackager — builds the release ZIPs with EXACT git-tree membership (D14).

QA-008 R3: the artifact names used to be hardcoded to v11.7.3, so a bump either rebuilt the
PREVIOUS release's artifacts (overwriting hash-recorded, frozen files) or silently produced
mis-named ones. Every name is now derived from `apps/worker/src/version.ts`, and the evidence pack
is selected with `--round`. Frozen artifacts of earlier rounds are therefore never touched: a new
round writes new, version-suffixed filenames.

Membership rules (single source of truth = the tagged commit):
  * dollarino-complete-project-v<VERSION>.zip       -> every file of the tag, sorted, deflated
  * dollarino-android-studio-project-v<VERSION>.zip -> every file of the tag under apps/android/

`--from-tag <tag>` (the supported mode for a release) reads each blob with `git show <tag>:<path>`,
so the artifact is byte-for-byte the tagged tree even if the working tree has moved on with
post-release bookkeeping commits. Without the flag the working tree (`git ls-files`) is used.

The extension ZIPs are produced by scripts/build-extensions.mjs (already run); the evidence pack
is assembled here from the selected round's artifacts plus the authoritative standalone manifest.

`--verify-tag <tag>` re-checks an already-built complete ZIP against the tag and reports any
member-set or byte difference — that is the D14 correspondence proof recorded in the report.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import subprocess
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# QA-010 / QA010-D14KIT: the artifact directory is a PARAMETER, not a hardcoded absolute path, so the
# packager can be exercised on a throwaway copy of the tree (and by QA) without touching real artifacts.
EXPORTS = os.environ.get('DOLLARINO_EXPORTS', '/home/user/exports')
ZIP_DATE = (2026, 11, 30, 0, 0, 0)


def release_version() -> str:
    """The one source of truth for artifact naming — never a pinned string in this file."""
    import re
    text = open(os.path.join(ROOT, 'apps/worker/src/version.ts'), encoding='utf-8').read()
    m = re.search(r"DOLLARINO_VERSION\s*=\s*'([^']+)'", text)
    if not m:
        raise SystemExit('cannot read DOLLARINO_VERSION from apps/worker/src/version.ts')
    return m.group(1)


VERSION = release_version()
ASSET_TAG = VERSION.replace('.', '')

# Evidence pack membership per round. Only the listed round is written; earlier rounds' evidence
# ZIPs are frozen, hash-recorded artifacts and are never rebuilt.
EVIDENCE_ROUNDS: dict[str, dict] = {
    'QA007-R2': {
        'zip': f'dollarino-qa007-r2-evidence-v{VERSION}.zip',
        'manifest': 'RELEASE-MANIFEST-V1173.json',
        'members': [
            'QA007-RESPONSE-V11.7.3-R2.md',
            'TEST-QA007R2.txt',
            'SMOKE-V1173-QA007R2.txt',
            'AUDIT-CONTRAST-QA007.txt',
            'VERIFY-QA007R2.txt',
            'scripts/make-light-assets.py',
            'scripts/audit-text-contrast.py',
        ],
    },
    'QA008-R3': {
        'zip': f'dollarino-qa008-r3-evidence-v{VERSION}.zip',
        'manifest': f'RELEASE-MANIFEST-V{ASSET_TAG}.json',
        'members': [
            'QA008-RESPONSE-V11.7.4-R3.md',
            'TEST-QA008R3.txt',
            'SMOKE-QA008R3.txt',
            'REVERIFY-QA007R3.txt',
            'REVERIFY-QA008R3.txt',
            'MIGRATIONS-QA008R3.txt',
            'scripts/reverify-qa008.py',
            'scripts/reverify-qa007.py',
            'scripts/smoke-v1173-pt.py',
            'scripts/audit-text-contrast.py',
            'scripts/deploy-production.sh',
        ],
    },
    'QA009-R4': {
        'zip': 'dollarino-qa009-r4-evidence-v11.7.5.zip',
        'manifest': 'RELEASE-MANIFEST-V1175.json',
        'frozen': True,
        'members': [
            'QA009-RESPONSE-V11.7.5-R4.md',
            'TEST-QA009R4.txt',
            'TYPECHECK-QA009R4.txt',
            'SMOKE-QA009R4.txt',
            'REVERIFY-QA009R4.txt',
            'REVERIFY-QA008R4.txt',
            'REVERIFY-QA007R4.txt',
            'MIGRATIONS-QA009R4.txt',
            'AUDIT-CONTRAST-QA009R4.txt',
            'VERIFY-QA009R4.txt',
            'scripts/reverify-qa009.py',
            'scripts/reverify-qa008.py',
            'scripts/reverify-qa007.py',
            'scripts/smoke-v1173-pt.py',
            'scripts/audit-text-contrast.py',
            'scripts/deploy-production.sh',
        ],
    },
    'QA010-R5': {
        'zip': f'dollarino-qa010-r5-evidence-v{VERSION}.zip',
        'manifest': f'RELEASE-MANIFEST-V{ASSET_TAG}.json',
        'members': [
            'QA010-RESPONSE-V{VERSION}-R5.md'.replace('{VERSION}', VERSION),
            f'TEST-QA010R5.txt',
            'TEST-QA010R5-PREFREEZE.txt',
            'TYPECHECK-QA010R5.txt',
            'SMOKE-QA010R5.txt',
            'REVERIFY-QA010R5.txt',
            'MIGRATIONS-QA010R5.txt',
            'AUDIT-CONTRAST-QA010R5.txt',
            'VERIFY-QA010R5.txt',
            'MANIFEST-TOOL-PROOF-QA010R5.txt',
            'D14-KIT-PROOF-QA010R5.txt',
            'scripts/reverify-qa010.py',
            'scripts/reverify-qa009.py',
            'scripts/proof-manifest-tool.py',
            'scripts/proof-d14-kit.py',
            'scripts/build-release-manifest.py',
            'scripts/release-rounds/QA010-R5.json',
            'scripts/smoke-v1173-pt.py',
            'scripts/audit-text-contrast.py',
            'scripts/deploy-production.sh',
            'migrations/0062_qa010_wallet_identity_keys.sql',
            'migrations/0063_qa010_banner_provenance_honesty.sql',
        ],
    },
}


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, 'rb') as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def tracked(prefix: str | None = None) -> list[str]:
    out = subprocess.check_output(['git', 'ls-files'], cwd=ROOT, text=True)
    names = [n for n in out.splitlines() if n]
    if prefix:
        names = [n for n in names if n.startswith(prefix)]
    return sorted(names)


def tag_tracked(tag: str, prefix: str | None = None) -> list[str]:
    out = subprocess.check_output(['git', 'ls-tree', '-r', '--name-only', tag], cwd=ROOT, text=True)
    names = [n for n in out.splitlines() if n]
    if prefix:
        names = [n for n in names if n.startswith(prefix)]
    return sorted(names)


def build_zip(dest: str, names: list[str]) -> dict:
    with zipfile.ZipFile(dest, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for n in names:
            z.write(os.path.join(ROOT, n), n)
    return {'fileName': os.path.basename(dest), 'bytes': os.path.getsize(dest), 'sha256': sha256_file(dest)}


def build_zip_from_tag(dest: str, tag: str, names: list[str]) -> dict:
    """Deterministic ZIP whose members are the tag's blobs (fixed timestamps, 0644)."""
    with zipfile.ZipFile(dest, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for n in names:
            blob = subprocess.check_output(['git', 'show', f'{tag}:{n}'], cwd=ROOT)
            info = zipfile.ZipInfo(n, date_time=ZIP_DATE)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            z.writestr(info, blob)
    return {'fileName': os.path.basename(dest), 'bytes': os.path.getsize(dest), 'sha256': sha256_file(dest)}


def verify_against_tag(zip_path: str, tag: str) -> int:
    names = set(tag_tracked(tag))
    with zipfile.ZipFile(zip_path) as z:
        members = set(z.namelist())
        only_zip = sorted(members - names)
        only_tag = sorted(names - members)
        bad = []
        for n in sorted(names & members):
            blob = subprocess.check_output(['git', 'show', f'{tag}:{n}'], cwd=ROOT)
            if sha256_bytes(blob) != sha256_bytes(z.read(n)):
                bad.append(n)
    print(f'verify {os.path.basename(zip_path)} vs {tag}:')
    print(f'  tag files            : {len(names)}')
    print(f'  zip members          : {len(members)}')
    print(f'  only in zip          : {len(only_zip)} {only_zip[:5]}')
    print(f'  only in tag          : {len(only_tag)} {only_tag[:5]}')
    print(f'  byte mismatches      : {len(bad)} {bad[:5]}')
    ok = not (only_zip or only_tag or bad)
    print(f'  RESULT               : {"IDENTICAL" if ok else "DIFFERS"}')
    return 0 if ok else 1


def main() -> int:
    global EXPORTS
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--from-tag', default=None, help='build the complete + android ZIPs from this git tag')
    ap.add_argument('--verify-tag', default=None, help='only verify the existing complete ZIP against this tag')
    ap.add_argument('--round', choices=sorted(EVIDENCE_ROUNDS),
                    help='which evidence pack to assemble. REQUIRED when building: there is deliberately no '
                         'default, so a new round can never silently assemble the previous round\'s evidence')
    ap.add_argument('--exports', default=EXPORTS,
                    help='artifact directory (default: $DOLLARINO_EXPORTS or /home/user/exports)')
    ap.add_argument('--strict-evidence', action='store_true',
                    help='fail (exit 1) if a member listed for the round is missing, instead of skipping it')
    args = ap.parse_args()

    EXPORTS = os.path.abspath(args.exports)

    if args.verify_tag:
        return verify_against_tag(os.path.join(EXPORTS, f'dollarino-complete-project-v{VERSION}.zip'),
                                  args.verify_tag)
    if not args.round:
        ap.error('--round is required when building (frozen rounds are never rebuilt by accident)')
    if EVIDENCE_ROUNDS[args.round].get('frozen'):
        raise SystemExit(
            f'REFUSED: {args.round} is a frozen, hash-recorded evidence round. Its ZIP must not be rebuilt; '
            f'the published bytes stay as they are. Use the current round\'s name.')

    complete_path = os.path.join(EXPORTS, f'dollarino-complete-project-v{VERSION}.zip')
    android_path = os.path.join(EXPORTS, f'dollarino-android-studio-project-v{VERSION}.zip')

    if args.from_tag:
        tag = args.from_tag
        names = tag_tracked(tag)
        print(f'building from tag {tag} @ {subprocess.check_output(["git", "rev-parse", tag + "^{commit}"], cwd=ROOT, text=True).strip()} ({len(names)} files)')
        complete = build_zip_from_tag(complete_path, tag, names)
        android = build_zip_from_tag(android_path, tag, [n for n in names if n.startswith('apps/android/')])
        source = f'git tag {tag}'
    else:
        names = tracked()
        print(f'building from working tree ({len(names)} files)')
        complete = build_zip(complete_path, names)
        android = build_zip(android_path, [n for n in names if n.startswith('apps/android/')])
        source = 'working tree (git ls-files)'

    spec = EVIDENCE_ROUNDS[args.round]
    evidence_members = [m for m in spec['members'] if os.path.exists(os.path.join(ROOT, m))]
    missing = [m for m in spec['members'] if not os.path.exists(os.path.join(ROOT, m))]
    if missing:
        if args.strict_evidence:
            raise SystemExit(f'REFUSED (--strict-evidence): {len(missing)} listed evidence members are missing: '
                             f'{missing}')
        print('WARNING: evidence members not found (skipped):', missing)
    # The evidence pack carries the AUTHORITATIVE standalone manifest (final hashes) when it already
    # exists. It is optional on a first pass, because the manifest is written AFTER packaging and a
    # file must never contain its own hash.
    manifest_src = os.path.join(EXPORTS, spec['manifest'])
    evidence_path = os.path.join(EXPORTS, spec['zip'])
    with zipfile.ZipFile(evidence_path, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for n in evidence_members:
            z.write(os.path.join(ROOT, n), n)
        if os.path.exists(manifest_src):
            z.write(manifest_src, spec['manifest'])
    evidence = {'fileName': os.path.basename(evidence_path), 'bytes': os.path.getsize(evidence_path),
                'sha256': sha256_file(evidence_path)}

    ext = {}
    for kind in ('chrome', 'edge', 'firefox'):
        p = os.path.join(EXPORTS, f'dollarino-extension-{kind}-v{VERSION}.zip')
        if not os.path.exists(p):
            raise SystemExit(f'MISSING ARTIFACT: {p} — run scripts/build-extensions.mjs at {VERSION} first')
        ext[kind] = {'fileName': os.path.basename(p), 'bytes': os.path.getsize(p), 'sha256': sha256_file(p)}

    print('membership source:', source)
    print('release version   :', VERSION, '| evidence round:', args.round)
    print(json.dumps({'complete': complete, 'android': android, 'evidence': evidence, 'extensions': ext}, indent=1))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
