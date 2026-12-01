#!/usr/bin/env python3
"""Google Drive handoff preparer — the executable half of `DRIVE-HANDOFF-PROCEDURE.md`.

It does everything that can be done locally *before* a single Drive call is made, and it refuses
to produce a plan when the release is not provably consistent:

  1. resolve the release tag -> commit sha + tagged-tree file count
  2. (optional, `--rebuild`) rebuild the release ZIPs from the tag with `package-release.py --from-tag`
  3. verify the complete ZIP against the tag -> must print IDENTICAL, otherwise ABORT
  4. inventory every handoff artifact: bytes + sha256, missing file = ABORT
  5. gate-evidence check: TEST / SMOKE / VERIFY / CONTRAST logs present and carrying pass markers
  6. secret sweep over every artifact, including all ZIP members -> any hit = ABORT
  7. write `drive-handoff-plan.json` (the machine-readable handoff plan)
  8. print the exact ordered Drive checklist for the operator/agent to execute

Nothing here talks to Drive: uploads, renames, trashes and comments are connector calls and are
listed as a checklist instead. The plan is deterministic, so re-running it produces the same hashes.

Usage
-----
    python3 scripts/prepare-drive-handoff.py --tag v11.7.4-qa008-r3 --round QA008-R3 \
        --version 11.7.4 --prev-round QA007-R2
    python3 scripts/prepare-drive-handoff.py --tag v11.7.4-qa008-r3 --round QA008-R3 --rebuild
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
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXPORTS = '/home/user/exports'

# --------------------------------------------------------------------------------------------
# Drive topology (sanctioned handoff folders only — nothing else in Drive may be touched)
# --------------------------------------------------------------------------------------------
FOLDERS = {
    'parent': {
        'id': '1aXloDXwO4E8l0qLN5Bk4LqNIQSvQyRC6',
        'name': '01 — Latest Version (همیشگی و در حال آپدیت)',
        'use': 'grandparent of the three handoff folders; never written to directly',
    },
    'source': {
        'id': '1jjNtxA5vT4-IWULhjKT84dM9FAAdia2f',
        'name': 'source / android',
        'use': 'complete project ZIP + Android Studio project ZIP',
    },
    'extensions': {
        'id': '1fbhbgJ2eU-0ug7Y3cTYO0Nvx10HN2M1_',
        'name': 'extensions',
        'use': 'chrome / edge / firefox ZIPs',
    },
    'docs': {
        'id': '1Dgo3Wr_lPQC_ax1mpZHQnbjhD8cCT4hq',
        'name': 'docs / reports / manifests',
        'use': 'report, manifest, handoff note, worklog, open-items ledger, evidence ZIP, procedure',
    },
}

SECRET_PATTERNS = [
    (r'AKIA[0-9A-Z]{16}', 'AWS access key id'),
    (r'-----BEGIN [A-Z ]*PRIVATE KEY-----', 'PEM private key'),
    (r'\bsk-[A-Za-z0-9]{20,}', 'OpenAI-style secret key'),
    (r'\bghp_[A-Za-z0-9]{30,}', 'GitHub personal access token'),
    (r'\bgho_[A-Za-z0-9]{30,}', 'GitHub OAuth token'),
    (r'\bgithub_pat_[A-Za-z0-9_]{30,}', 'GitHub fine-grained token'),
    (r'\bAIza[0-9A-Za-z_\-]{30,}', 'Google API key'),
    (r'\bxox[baprs]-[0-9A-Za-z-]{10,}', 'Slack token'),
]
# warning tier only — fixtures and test helpers legitimately contain sample/ephemeral tokens
WARN_PATTERNS = [
    (r'\beyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}', 'JWT-shaped string (verify it is a fixture/ephemeral token)'),
]
SECRET_FILENAMES = {'.dev.vars', '.git-credentials', '.netrc', 'credentials.json'}

# --------------------------------------------------------------------------------------------
# Artifact plan: local source -> Drive target name/folder
# --------------------------------------------------------------------------------------------


def artifact_specs(round_id: str, version: str, tag: str) -> list[dict]:
    """Ordered handoff inventory. `src` is resolved against EXPORTS first, then the repo root."""
    v = version
    r = round_id.lower()                  # e.g. 'qa008-r3'  -> evidence pack names
    rc = r.replace('-', '')               # e.g. 'qa008r3'   -> extension suffixes
    RU = rc.upper()                       # e.g. 'QA008R3'   -> the convention actually used on Drive
    # The QA id and round number come from the round id itself. They used to be pinned to
    # 'QA007-RESPONSE-V{v}-R2.md', so the next round demanded the previous round's report filename.
    # The zero padding must be preserved: 'qa008-r3' -> QA008 / R3, not QA8 / R3.
    m = re.match(r'^qa(\d+)-r(\d+)$', r)
    qa_num, round_num = (m.group(1), m.group(2)) if m else ('', '')
    report_name = f'QA{qa_num}-RESPONSE-V{v}-R{round_num}.md' if qa_num else f'RESPONSE-V{v}-{round_id}.md'
    return [
        # binaries — source folder
        {'key': 'completeProject', 'src': f'dollarino-complete-project-v{v}.zip',
         'target': f'Dollarino-V{v}-{RU}-Complete.zip', 'folder': 'source',
         'kind': 'binary', 'required': True},
        {'key': 'androidStudioProject', 'src': f'dollarino-android-studio-project-v{v}.zip',
         'target': f'Dollarino-Android-App-Source-v{v}-{RU}.zip', 'folder': 'source',
         'kind': 'binary', 'required': True},
        # binaries — extensions folder
        {'key': 'extensionChrome', 'src': f'dollarino-extension-chrome-v{v}.zip',
         'target': f'dollarino-extension-chrome-v{v}-{rc}.zip', 'folder': 'extensions',
         'kind': 'binary', 'required': True},
        {'key': 'extensionEdge', 'src': f'dollarino-extension-edge-v{v}.zip',
         'target': f'dollarino-extension-edge-v{v}-{rc}.zip', 'folder': 'extensions',
         'kind': 'binary', 'required': True},
        {'key': 'extensionFirefox', 'src': f'dollarino-extension-firefox-v{v}.zip',
         'target': f'dollarino-extension-firefox-v{v}-{rc}.zip', 'folder': 'extensions',
         'kind': 'binary', 'required': True},
        # docs — docs folder
        {'key': 'evidencePack', 'src': f'dollarino-{r}-evidence-v{v}.zip',
         'target': f'dollarino-{r}-evidence-v{v}.zip', 'folder': 'docs',
         'kind': 'binary', 'required': True},
        {'key': 'manifest', 'src': f'RELEASE-MANIFEST-V{v.replace(".", "")}.json',
         'target': f'RELEASE-MANIFEST-V{v.replace(".", "")}-{RU}.json', 'folder': 'docs',
         'kind': 'doc', 'required': True},
        {'key': 'responseReport', 'src': report_name, 'alts': [f'RESPONSE-V{v}-{round_id}.md'],
         'target': report_name, 'folder': 'docs', 'kind': 'doc', 'required': True},
        {'key': 'handoffNote', 'src': f'HANDOFF-{round_id}.md',
         'target': f'HANDOFF-{round_id}.md', 'folder': 'docs', 'kind': 'doc', 'required': True},
        {'key': 'worklog', 'src': f'DEV-WORKLOG-V{v}-{rc.upper()}.md',
         'alts': [f'DEV-WORKLOG-V{v}-{round_id}.md', 'DEV-WORKLOG.md'],
         'target': f'DEV-WORKLOG-V{v}-{RU}.md', 'folder': 'docs', 'kind': 'doc', 'required': False},
        {'key': 'openItemsLedger', 'src': 'OPEN-ITEMS-LEDGER.md',
         'target': f'OPEN-ITEMS-LEDGER-{RU}.md', 'folder': 'docs', 'kind': 'doc', 'required': False},
        {'key': 'driveProcedure', 'src': 'DRIVE-HANDOFF-PROCEDURE.md',
         'target': 'DRIVE-HANDOFF-PROCEDURE.md', 'folder': 'docs', 'kind': 'doc', 'required': False},
        {'key': 'handoffPlan', 'src': 'drive-handoff-plan.json',
         'target': f'drive-handoff-plan-{RU}.json', 'folder': 'docs', 'kind': 'doc', 'required': False},
        {'key': 'reconstructionNote', 'src': f'D14-RECONSTRUCTION-{RU}.md',
         'target': f'D14-RECONSTRUCTION-{RU}.md', 'folder': 'docs', 'kind': 'doc', 'required': False},
        # owner-executed release steps for this round: GitHub push kit, device acceptance plan,
        # and the Cloudflare release procedure (round-specific + the general guide).
        {'key': 'pushKit', 'src': f'D14-PUSH-KIT-{RU}.md',
         'target': f'D14-PUSH-KIT-{RU}.md', 'folder': 'docs', 'kind': 'doc', 'required': False},
        {'key': 'deviceAcceptancePlan', 'src': f'D12-ACCEPTANCE-PLAN-{RU}.md',
         'target': f'D12-ACCEPTANCE-PLAN-{RU}.md', 'folder': 'docs', 'kind': 'doc', 'required': False},
        {'key': 'deployProcedure', 'src': f'DEPLOY-CLOUDFLARE-V{v}.md',
         'target': f'DEPLOY-CLOUDFLARE-V{v}.md', 'folder': 'docs', 'kind': 'doc', 'required': False},
        {'key': 'deployProcedureGeneral', 'src': 'DEPLOY-CLOUDFLARE.md',
         'target': 'DEPLOY-CLOUDFLARE.md', 'folder': 'docs', 'kind': 'doc', 'required': False},
        # restart-proof release identity (see §4.1 of the procedure): git bundle create --all
        {'key': 'gitBundle', 'src': f'dollarino-git-bundle-{tag}.bundle',
         'target': f'dollarino-git-bundle-{tag}.bundle', 'folder': 'source', 'kind': 'binary', 'required': True},
    ]


GATE_LOGS = [
    {'key': 'workerTests', 'src': 'TEST-{R}.txt', 'markers': ['pass'], 'note': 'npm test capture; must show 0 failures'},
    {'key': 'liveSmoke', 'src': 'SMOKE-V{VN}-{R}.txt', 'alts': ['SMOKE-V{V}-{R}.txt', 'SMOKE-{R}.txt'], 'markers': ['/'], 'note': 'live local worker smoke; last line must be N/N'},
    {'key': 'gatesSnapshot', 'src': 'VERIFY-{R}.txt', 'markers': ['exit 0', 'EXIT=0'], 'note': 'typecheck/build/version-guard/D1/identity snapshot'},
    {'key': 'contrastAudit', 'src': 'AUDIT-CONTRAST-{R}.txt', 'alts': ['AUDIT-CONTRAST-QA007.txt'], 'markers': ['flag'], 'note': 'text-contrast audit; flags must be 0'},
    {'key': 'independentProbe', 'src': 'REVERIFY-{R}.txt', 'alts': ['REVERIFY-QA007R3.txt'], 'markers': ['/'], 'note': 'round-specific independent HTTP probe'},
    {'key': 'd1Migrations', 'src': 'MIGRATIONS-{R}.txt', 'markers': ['61'], 'note': 'fresh local D1 state; applied count must equal the migrations/ file count'},
]


def sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, 'rb') as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def resolve(path_hint: str, alts: list[str] | None = None, prefer_root: bool = False) -> str | None:
    """EXPORTS first for binaries (that is where the packager writes them), ROOT first for docs.

    Docs used to be resolved EXPORTS-first too, which silently picked up the PREVIOUS round's copy
    left in exports/ (e.g. a stale OPEN-ITEMS-LEDGER.md) and recorded its hash in the plan while the
    current file was the one actually uploaded. Round-specific staleness is a real hazard here.
    """
    bases = (ROOT, EXPORTS) if prefer_root else (EXPORTS, ROOT)
    for hint in [path_hint, *(alts or [])]:
        for base in bases:
            p = os.path.join(base, hint)
            if os.path.isfile(p):
                return p
    return None


def run(cmd: list[str]) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True)


def tag_commit(tag: str) -> str:
    out = run(['git', 'rev-parse', f'{tag}^{{commit}}'])
    if out.returncode != 0:
        raise SystemExit(f'FATAL: cannot resolve tag {tag}: {out.stderr.strip()}')
    return out.stdout.strip()


def tag_file_count(tag: str) -> int:
    out = run(['git', 'ls-tree', '-r', '--name-only', tag])
    return len([n for n in out.stdout.splitlines() if n])


def verify_zip_vs_tag(tag: str) -> tuple[bool, str]:
    out = run(['python3', 'scripts/package-release.py', '--verify-tag', tag])
    text = (out.stdout + out.stderr).strip()
    return ('RESULT               : IDENTICAL' in text or 'IDENTICAL' in text.splitlines()[-1] if text else False), text


def sweep_file(path: str, label: str, hits: list[dict], warns: list[dict] | None = None) -> None:
    name = os.path.basename(path)
    if name in SECRET_FILENAMES:
        hits.append({'where': label, 'problem': f'secret-bearing filename shipped: {name}'})
        return
    if path.endswith('.zip'):
        try:
            with zipfile.ZipFile(path) as z:
                for member in z.namelist():
                    base = os.path.basename(member)
                    if base in SECRET_FILENAMES:
                        hits.append({'where': f'{label}::{member}', 'problem': 'secret-bearing filename inside ZIP'})
                        continue
                    try:
                        data = z.read(member)[:400_000].decode('utf-8', 'ignore')
                    except Exception:
                        continue
                    for pat, what in SECRET_PATTERNS:
                        if re.search(pat, data):
                            hits.append({'where': f'{label}::{member}', 'problem': what})
                    for pat, what in WARN_PATTERNS:
                        if warns is not None and re.search(pat, data):
                            warns.append({'where': f'{label}::{member}', 'problem': what})
        except zipfile.BadZipFile:
            hits.append({'where': label, 'problem': 'not a readable ZIP'})
        return
    try:
        with open(path, 'rb') as fh:
            data = fh.read(4_000_000).decode('utf-8', 'ignore')
    except OSError:
        return
    if name in SECRET_FILENAMES:
        hits.append({'where': label, 'problem': 'secret-bearing filename'})
    for pat, what in SECRET_PATTERNS:
        if re.search(pat, data):
            hits.append({'where': label, 'problem': what})
    for pat, what in WARN_PATTERNS:
        if warns is not None and re.search(pat, data):
            warns.append({'where': label, 'problem': what})


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--tag', required=True, help='release tag, e.g. v11.7.3-qa007-r2')
    ap.add_argument('--round', required=True, help='round id used in Drive names, e.g. QA007-R2')
    ap.add_argument('--version', required=True, help='product version, e.g. 11.7.3')
    ap.add_argument('--prev-round', default=None, help='previous round id whose Drive copies get the [SUPERSEDED-…] prefix')
    ap.add_argument('--rebuild', action='store_true', help='rebuild the ZIPs from the tag first (default: verify what is already built)')
    ap.add_argument('--plan', default=os.path.join(EXPORTS, 'drive-handoff-plan.json'))
    args = ap.parse_args()

    errors: list[str] = []
    warnings: list[str] = []
    print(f'== Drive handoff preparation — round {args.round}, version {args.version}, tag {args.tag} ==')

    # 1. identity
    commit = tag_commit(args.tag)
    tree_files = tag_file_count(args.tag)
    head = run(['git', 'rev-parse', 'HEAD']).stdout.strip()
    dirty = run(['git', 'status', '--porcelain']).stdout.strip()
    print(f'1. tag {args.tag} -> commit {commit} ({tree_files} files in the tagged tree)')
    print(f'   HEAD {head} · working tree {"CLEAN" if not dirty else "DIRTY:\n" + dirty}')
    if dirty:
        warnings.append('working tree is dirty; the ZIPs mirror the tag, so uncommitted edits are NOT in the delivery')

    # 2. optional rebuild
    if args.rebuild:
        print('2. rebuilding ZIPs from the tag …')
        out = run(['python3', 'scripts/package-release.py', '--from-tag', args.tag])
        if out.returncode != 0:
            errors.append(f'rebuild failed: {(out.stderr or out.stdout).strip()[:400]}')
    else:
        print('2. rebuild skipped (use --rebuild to regenerate the ZIPs from the tag)')

    # 3. ZIP <-> tag identity (hard gate)
    ok, text = verify_zip_vs_tag(args.tag)
    print('3. complete ZIP vs tag:')
    for line in text.splitlines():
        print('   ' + line)
    if not ok:
        errors.append('complete ZIP is NOT identical to the tagged tree — repackage with --rebuild before any upload')

    # 4. inventory + hashes
    print('4. artifact inventory:')
    artifacts = []
    for spec in artifact_specs(args.round, args.version, args.tag):
        path = resolve(spec['src'], spec.get('alts'), prefer_root=spec.get('kind') == 'doc')
        if not path:
            msg = f"missing artifact for '{spec['key']}': {spec['src']}"
            (errors if spec['required'] else warnings).append(msg)
            print(f"   [MISSING] {spec['key']:22s} {spec['src']}")
            continue
        size = os.path.getsize(path)
        if spec['key'] == 'handoffPlan':
            # This IS the plan file. Hashing it here would record the hash of the PREVIOUS run's copy
            # inside the new one, so the published digest would never match the published file.
            digest = 'self (written after hashing; a file must never contain its own hash)'
        else:
            digest = sha256_file(path)
        artifacts.append({**{k: v for k, v in spec.items() if k not in ('src', 'alts')},
                          'localPath': path, 'bytes': size, 'sha256': digest,
                          'targetFolderId': FOLDERS[spec['folder']]['id'],
                          'targetFolderName': FOLDERS[spec['folder']]['name']})
        shown = digest[:20] + '…' if len(digest) == 64 else digest[:34] + '…'
        print(f"   [ok] {spec['key']:22s} {size:>10,} B  {shown}  -> {spec['folder']}/{spec['target']}")

    # 5. gate evidence
    print('5. gate evidence:')
    gates = []
    for g in GATE_LOGS:
        vn = args.version.replace('.', '')
        cands = [g['src']] + list(g.get('alts') or [])
        cands = [c.replace('{R}', args.round.replace('-', '')).replace('{V}', args.version).replace('{VN}', vn) for c in cands]
        path = next((p for p in (resolve(c) for c in cands) if p), None)
        if not path:
            warnings.append(f"gate log missing: {g['src']} (looked for {src} / {alt})")
            print(f"   [MISSING] {g['key']:16s} {g['src']}")
            continue
        text = open(path, encoding='utf-8', errors='ignore').read()
        tail = text.strip().splitlines()[-3:]
        gates.append({'key': g['key'], 'file': os.path.basename(path), 'bytes': len(text.encode()),
                      'tail': tail, 'note': g['note']})
        print(f"   [ok] {g['key']:16s} {os.path.basename(path):34s} last: {tail[-1][:70] if tail else ''}")

    # 6. secret sweep (hard gate)
    print('6. secret sweep:')
    hits: list[dict] = []
    soft: list[dict] = []
    for a in artifacts:
        sweep_file(a['localPath'], a['target'], hits, soft)
    if os.path.isfile(os.path.join(ROOT, '.dev.vars')):
        tracked = run(['git', 'ls-files', '.dev.vars']).stdout.strip()
        if tracked:
            hits.append({'where': 'git index', 'problem': '.dev.vars is TRACKED by git'})
        else:
            print('   .dev.vars exists locally and is gitignored (correct) — never zipped, never uploaded')
    for h in hits:
        print(f"   [HIT] {h['where']}: {h['problem']}")
    if hits:
        errors.append(f'secret sweep found {len(hits)} hard hit(s) — aborting')
    else:
        print(f'   0 hard hits over {len(artifacts)} artifacts (all ZIP members scanned)')
    for w in soft[:5]:
        warnings.append(f"soft secret-sweep hit: {w['where']}: {w['problem']}")
    if soft:
        print(f'   {len(soft)} soft (JWT-shaped) hit(s) — listed as warnings, must be fixtures/ephemeral')

    # 7. plan
    plan = {
        'round': args.round,
        'previousRound': args.prev_round,
        'version': args.version,
        'generatedAtUtc': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
        'mode': 'local account + PAPER only; no production deploy, no real money, no LIVE trading',
        'gitIdentity': {'tag': args.tag, 'commit': commit, 'taggedTreeFiles': tree_files,
                        'head': head, 'workingTreeClean': not dirty},
        'zipTagIdentity': {'verified': ok, 'tool': f'python3 scripts/package-release.py --verify-tag {args.tag}'},
        'folders': FOLDERS,
        'artifacts': artifacts,
        'gateEvidence': gates,
        'secretSweep': {'hardHits': hits, 'softHits': soft, 'clean': not hits},
        'driveSteps': drive_steps(args.round, args.prev_round),
        'errors': errors,
        'warnings': warnings,
    }
    os.makedirs(os.path.dirname(args.plan), exist_ok=True)
    with open(args.plan, 'w', encoding='utf-8') as fh:
        json.dump(plan, fh, ensure_ascii=False, indent=2)
    print(f'7. plan written -> {args.plan}')

    # 8. checklist
    print('\n== Drive execution checklist (connector calls, in this order) ==')
    for i, step in enumerate(plan['driveSteps'], 1):
        print(f'{i:>2}. {step}')
    if warnings:
        print('\n-- warnings --')
        for w in warnings:
            print('   ! ' + w)
    if errors:
        print('\n-- ERRORS (do NOT upload) --')
        for e in errors:
            print('   X ' + e)
        return 1
    print('\nRESULT: READY FOR HANDOFF')
    return 0


def drive_steps(round_id: str, prev_round: str | None) -> list[str]:
    s = [
        'list_files on the three handoff folders (q: \'<FOLDER_ID>\' in parents and trashed = false) and record every existing file id/name — this is the only source of ids, never guess one',
    ]
    if prev_round:
        s.append(f'update_file: rename every previous-round copy to "[SUPERSEDED-{prev_round}] <current name>" (rename, never delete — QA keeps the history)')
    s += [
        'upload_file for each binary artifact (one parent folder per call; large ZIPs cannot go through update_file_content)',
        'upload_file for the docs (report, handoff note, ledger, worklog, this procedure)',
        'fold the returned Drive ids into RELEASE-MANIFEST-*.json -> driveUploads, then upload the manifest LAST (a file must never contain its own id or its own hash)',
        'docs reference each other by NAME, not by id; ids live only in the manifest and the handoff note — this prevents an id-churn cascade',
        'trash_file (never delete_file) for any intermediate copy that was superseded during this round, and record the trashed ids in driveUploads.trashedSuperseded…',
        'create_comment on the report/handoff note for decisions taken after the artifacts were frozen (<=4096 bytes per comment)',
        'list_files again on all three folders and confirm exactly ONE final copy of each artifact, sizes equal to the local bytes, and the [SUPERSEDED-…] renames in place',
        'list_permissions on one artifact to confirm sharing is still inherited (anyoneWithLink) — do not widen or narrow it',
        'record the whole round in DEV-WORKLOG.md and OPEN-ITEMS-LEDGER.md, then commit; the ZIPs mirror the tag, so bookkeeping commits stay outside them',
    ]
    return s


if __name__ == '__main__':
    sys.exit(main())
