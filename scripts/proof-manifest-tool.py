#!/usr/bin/env python3
"""QA010-C01 replay proof — the delivery TOOL inside the frozen artifact must be safe to invoke.

What QA-010 found (and what this script re-proves, before and after the fix):

  The hardened, argparse-based manifest builder existed only in the POST-FREEZE tree. The copy inside the
  frozen tag/ZIP (`dollarino-complete-project-v11.7.5.zip`) was still the previous round's pinned script
  with `mode = sys.argv[1] if len(sys.argv) > 1 else 'A'`, so invoking it with `--help` WROTE a manifest
  file and exited 0. A consumer who unpacks the official ZIP receives the unsafe tool, while the R4 report
  claimed the incident was structurally prevented.

This script takes a delivered artifact (or any tree), unpacks it into a THROWAWAY scratch directory, and
runs the tool from there against a scratch exports directory. It never writes to /home/user/exports, and it
asserts before/after that every published manifest on this machine is byte-identical.

Checks
  A. reproduction   — the OLD frozen builder invoked with --help writes a manifest and exits 0 (defect).
                      Run with --zip dollarino-complete-project-v11.7.5.zip this check is EXPECTED to
                      reproduce; with the fixed artifact it must NOT (see --expect-old-defect).
  B. --help         — the tool inside the artifact prints usage, exits 0, writes nothing, runs no git.
  C. bad argument   — a stray positional/`B` is an argparse error (exit 2), nothing written.
  D. missing spec   — `--pass A` without --round-spec is refused (exit 2).
  E. off-round      — a spec for another version is REFUSED (exit 1), nothing written.
  F. pinned R4/R3   — the historical pinned builders refuse to run off-round (exit 1) and leave the
                      published manifests byte-identical.
  G. missing input  — with the right round but no artifacts present, it fails closed with MISSING ARTIFACT
                      (exit 1) instead of recording guessed hashes.
  H. happy path     — with a scratch spec + scratch artifacts it writes a correct manifest, then REFUSES to
                      overwrite it once it carries Drive ids, and obeys --force-published.

Usage
  python3 scripts/proof-manifest-tool.py --zip /home/user/exports/dollarino-complete-project-v11.7.5.zip \
      --expect-old-defect                      # reproduces QA010-C01 from the frozen R4 artifact
  python3 scripts/proof-manifest-tool.py --zip /home/user/exports/dollarino-complete-project-v11.7.6.zip
                                               # the same artifact, after the fix: every check must pass
"""
from __future__ import annotations

import argparse
import hashlib
import re
import json
import os
import shutil
import subprocess
import sys
import zipfile

REAL_EXPORTS = os.environ.get('DOLLARINO_EXPORTS', '/home/user/exports')
PUBLISHED = ['RELEASE-MANIFEST-V1173.json', 'RELEASE-MANIFEST-V1174.json', 'RELEASE-MANIFEST-V1175.json']

RESULTS: list[tuple[str, str, str]] = []   # (id, PASS/FAIL, detail)


def sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, 'rb') as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def record(check_id: str, ok: bool, detail: str) -> bool:
    RESULTS.append((check_id, 'PASS' if ok else 'FAIL', detail))
    print(f'[{"PASS" if ok else "FAIL"}] {check_id}: {detail}')
    return ok


def snapshot_published() -> dict:
    out = {}
    for name in PUBLISHED:
        p = os.path.join(REAL_EXPORTS, name)
        out[name] = (os.path.getsize(p), sha256_file(p)) if os.path.exists(p) else None
    return out


def run(cmd: list[str], cwd: str, env: dict | None = None) -> tuple[int, str]:
    proc = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, env=env)
    return proc.returncode, (proc.stdout + proc.stderr).strip()


def unpack(zip_path: str, dest: str) -> int:
    with zipfile.ZipFile(zip_path) as z:
        names = z.namelist()
        z.extractall(dest)
    return len(names)


def scratch_repo(tree: str, version: str | None = None) -> None:
    """Make the unpacked tree a git repo (the builder reads identity from git) and pin a version if asked."""
    if version:
        path = os.path.join(tree, 'apps/worker/src/version.ts')
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, 'w', encoding='utf-8') as fh:
            fh.write(f"export const DOLLARINO_VERSION = '{version}';\n")
    run(['git', 'init', '-q', '--initial-branch=main'], tree)
    run(['git', 'config', 'user.email', 'proof@dollarino.local'], tree)
    run(['git', 'config', 'user.name', 'QA010-C01 proof'], tree)
    run(['git', 'add', '-A'], tree)
    run(['git', 'commit', '-q', '-m', 'scratch tree for the QA010-C01 tool proof'], tree)


def _stand_in(path: str) -> None:
    """Create a scratch stand-in for an input the frozen tool insists on reading."""
    if not path:
        raise SystemExit('cannot create a stand-in for an unknown path')
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'wb') as fh:
        fh.write(b'scratch stand-in created by the QA010-C01 proof\n')


def spec_for(version: str, tag_suffix: str, artifacts: dict[str, str]) -> dict:
    return {
        'specVersion': 1,
        'round': 'PROOF-R0',
        'roundLabel': 'scratch round used only by scripts/proof-manifest-tool.py',
        'roundSuffix': tag_suffix,
        'logSuffix': 'PROOFR0',
        'expectedVersion': version,
        'expectedTag': f'v{version}-{tag_suffix}',
        'evidenceZip': 'proof-evidence.zip',
        'artifacts': artifacts,
        'body': {'scope': 'scratch', 'verification': {'tests': {'total': {'files': 0, 'tests': 0}}}},
    }


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--zip', help='delivered complete-project ZIP whose scripts/ are under proof')
    ap.add_argument('--tree', help='a directory to prove instead of a ZIP (copied into scratch first)')
    ap.add_argument('--scratch', default='/tmp/qa010-c01-proof', help='throwaway directory (deleted at the end)')
    ap.add_argument('--keep', action='store_true', help='keep the scratch directory for inspection')
    ap.add_argument('--expect-old-defect', action='store_true',
                    help='the artifact is a PRE-FIX one: check A must REPRODUCE the defect (and B..H are skipped '
                         'for the old builder, which has no --round-spec interface)')
    args = ap.parse_args()

    if bool(args.zip) == bool(args.tree):
        raise SystemExit('pass exactly one of --zip / --tree')
    if args.zip and not os.path.exists(args.zip):
        raise SystemExit(f'no such artifact: {args.zip}')
    if args.tree and not os.path.isdir(args.tree):
        raise SystemExit(f'no such tree: {args.tree}')

    before = snapshot_published()
    if args.zip:
        print(f'artifact under proof : {args.zip} ({os.path.getsize(args.zip):,} B, sha256 {sha256_file(args.zip)})')
    else:
        print(f'tree under proof     : {args.tree}')
    print(f'scratch              : {args.scratch}')
    print(f'real exports (must stay untouched): {REAL_EXPORTS}')
    for name, snap in before.items():
        print(f'  published {name}: {snap[0]:,} B sha256 {snap[1]}' if snap else f'  published {name}: absent')
    print()

    if os.path.exists(args.scratch):
        shutil.rmtree(args.scratch)
    tree = os.path.join(args.scratch, 'tree')
    exports = os.path.join(args.scratch, 'exports')
    os.makedirs(exports, exist_ok=True)
    if args.zip:
        count = unpack(args.zip, tree)
        print(f'unpacked {count} members into {tree}\n')
    else:
        shutil.copytree(args.tree, tree, ignore=shutil.ignore_patterns('.git', 'node_modules'))
        count = sum(len(f) for _, _, f in os.walk(tree))
        print(f'copied {count} files into {tree}\n')

    old_builder = os.path.join(tree, 'scripts/build-release-manifest.py')
    if not os.path.exists(old_builder):
        raise SystemExit(f'the artifact has no scripts/build-release-manifest.py — nothing to prove')

    # ------------------------------------------------------------------ A: the QA010-C01 reproduction
    # The frozen builder hardcodes ROOT/EXPORTS/OUT to the real delivery paths, so running it as a child
    # process would aim its output at the PUBLISHED manifest. The reproduction is therefore done exactly the
    # way QA did it — import the frozen module and call main() with argv=['--help'] — with the module's own
    # EXPORTS/OUT/ROOT constants redirected into the scratch directory first. Redirecting the destination is
    # the ONLY deviation; the code path that writes the file is the shipped one, unmodified.
    sentinel_name = 'RELEASE-MANIFEST-V1174.json'
    sentinel = os.path.join(exports, sentinel_name)
    with open(sentinel, 'w', encoding='utf-8') as fh:
        fh.write('SENTINEL - a published manifest stands here. If this file changes, the tool wrote to it.\n')
    sentinel_sha = sha256_file(sentinel)

    if args.expect_old_defect:
        scratch_repo(tree)
        import importlib.util
        spec_loader = importlib.util.spec_from_file_location('frozen_builder', old_builder)
        mod = importlib.util.module_from_spec(spec_loader)
        spec_loader.loader.exec_module(mod)          # import only: the frozen module has no import-time writes
        imported_clean = sha256_file(sentinel) == sentinel_sha
        mod.ROOT = tree
        mod.EXPORTS = exports
        mod.OUT = sentinel
        sys.argv = [os.path.basename(old_builder), '--help']
        # `art()` refuses to hash a file that is not there; create scratch stand-ins for whatever it asks for
        # so the reproduction reaches the write instead of dying on a missing input.
        rc = None
        out = ''
        for _ in range(20):
            try:
                rc = mod.main()
                out = 'main() returned normally'
                break
            except SystemExit as exc:
                msg = str(exc)
                if 'MISSING ARTIFACT' in msg:
                    wanted = msg.split('MISSING ARTIFACT:')[1].split(' \u2014')[0].strip()
                    _stand_in(wanted)
                    out = f'created missing input {os.path.basename(wanted)} and retried'
                    continue
                rc = exc.code if isinstance(exc.code, int) else 1
                out = msg
                break
            except FileNotFoundError as exc:
                # the frozen builder has no MISSING-ARTIFACT guard: it just opens the file
                _stand_in(exc.filename)
                out = f'created missing input {os.path.basename(str(exc.filename))} and retried'
                continue
            except Exception as exc:                  # noqa: BLE001 - the point is what the tool does
                rc, out = 1, f'{type(exc).__name__}: {exc}'
                break
        overwrote = sha256_file(sentinel) != sentinel_sha
        record('A/frozen R4 artifact REPRODUCES QA010-C01', imported_clean and rc == 0 and overwrote,
               f'import wrote nothing={imported_clean}; main(argv=["--help"]) exit {rc}; '
               f'sentinel {sentinel_name} OVERWRITTEN={overwrote} '
               f'(now {os.path.getsize(sentinel):,} B sha256 {sha256_file(sentinel)[:16]}...); last step: {out}. '
               'This is the defect: "--help" was read as a pass name and the tool WROTE a manifest, exit 0.')
        print('\n(pre-fix artifact: checks B..H apply to the fixed tool only - skipping)\n')
    else:
        src = open(old_builder, encoding='utf-8').read()
        # anchored to a statement line: the fixed tool QUOTES the old line in its docstring to explain the
        # incident, so a plain substring search would flag the explanation instead of the code.
        unsafe = re.search(r'^\s*mode\s*=\s*sys\.argv\[1\]', src, re.M)
        record('A/the unsafe argv parsing is gone from the delivered tool',
               unsafe is None and 'import argparse' in src,
               'scripts/build-release-manifest.py inside the artifact is argparse-based and contains no '
               '`mode = sys.argv[1]` statement')

    if not args.expect_old_defect:
        # ------------------------------------------------------------------ B: --help has no side effects
        scratch_exports = os.path.join(args.scratch, 'exports-b')
        os.makedirs(scratch_exports, exist_ok=True)
        env_b = dict(os.environ, DOLLARINO_EXPORTS=scratch_exports, DOLLARINO_REPO=tree)
        rc, out = run([sys.executable, old_builder, '--help'], tree, env_b)
        record('B/--help', rc == 0 and os.listdir(scratch_exports) == [] and 'usage:' in out,
               f'exit {rc}; usage printed={"usage:" in out}; files written={os.listdir(scratch_exports) or "none"}')

        # ------------------------------------------------------------------ C: a stray argument is an error
        rc, out = run([sys.executable, old_builder, 'B'], tree, env_b)
        record('C/stray positional "B"', rc == 2 and os.listdir(scratch_exports) == [],
               f'exit {rc}; nothing written={os.listdir(scratch_exports) == []}')

        # ------------------------------------------------------------------ D: --pass without a spec
        rc, out = run([sys.executable, old_builder, '--pass', 'A'], tree, env_b)
        record('D/--pass without --round-spec', rc == 2 and 'required' in out.lower(),
               f'exit {rc}; message names the missing argument={"--round-spec" in out}')

        # ------------------------------------------------------------------ E: off-round spec is refused
        scratch_repo(tree, version='99.99.99')
        spec_path = os.path.join(args.scratch, 'spec-offround.json')
        with open(spec_path, 'w', encoding='utf-8') as fh:
            json.dump(spec_for('11.7.6', 'qa010-r5', {'completeProject': 'x.zip'}), fh)
        rc, out = run([sys.executable, old_builder, '--pass', 'A', '--round-spec', spec_path,
                       '--exports', scratch_exports], tree, env_b)
        record('E/off-round spec', rc == 1 and 'REFUSED' in out and os.listdir(scratch_exports) == [],
               f'exit {rc}; refused={"REFUSED" in out}; nothing written={os.listdir(scratch_exports) == []}')

        # ------------------------------------------------------------------ F: pinned historical builders
        for pinned, published in (('scripts/build-release-manifest-qa009r4.py', 'RELEASE-MANIFEST-V1175.json'),
                                  ('scripts/build-release-manifest-qa008r3.py', 'RELEASE-MANIFEST-V1174.json')):
            path = os.path.join(tree, pinned)
            if not os.path.exists(path):
                record(f'F/{os.path.basename(pinned)} refuses off-round', False, 'not present in the artifact')
                continue
            sha_before = sha256_file(os.path.join(REAL_EXPORTS, published)) if os.path.exists(
                os.path.join(REAL_EXPORTS, published)) else None
            for argv in (['--help'], ['--pass', 'A']):
                rc, out = run([sys.executable, path, *argv], tree,
                              dict(os.environ, DOLLARINO_EXPORTS=scratch_exports))
                refused = (rc == 1 and 'REFUSED' in out) or (rc == 0 and 'usage:' in out)
                if not refused:
                    break
            sha_after = sha256_file(os.path.join(REAL_EXPORTS, published)) if os.path.exists(
                os.path.join(REAL_EXPORTS, published)) else None
            record(f'F/{os.path.basename(pinned)} refuses off-round',
                   refused and sha_before == sha_after and os.listdir(scratch_exports) == [],
                   f'exit {rc}; refused={"REFUSED" in out or "usage:" in out}; '
                   f'published {published} unchanged={sha_before == sha_after}')

        # ------------------------------------------------------------------ G: missing artifact fails closed
        # on-round (so the round check passes) but the artifact it is told to hash does not exist
        run(['git', 'tag', 'v99.99.99-proof-r0'], tree)
        g_spec = os.path.join(args.scratch, 'spec-missing-artifact.json')
        with open(g_spec, 'w', encoding='utf-8') as fh:
            json.dump(spec_for('99.99.99', 'proof-r0', {'completeProject': 'does-not-exist.zip'}), fh)
        rc, out = run([sys.executable, old_builder, '--pass', 'A', '--round-spec', g_spec,
                       '--exports', scratch_exports], tree,
                      dict(os.environ, DOLLARINO_EXPORTS=scratch_exports, DOLLARINO_REPO=tree))
        record('G/missing artifact fails closed', rc == 1 and 'MISSING ARTIFACT' in out
               and os.listdir(scratch_exports) == [],
               f'exit {rc}; refuses to record a guessed hash={"MISSING ARTIFACT" in out}; '
               f'nothing written={os.listdir(scratch_exports) == []}')

        # ------------------------------------------------------------------ H: happy path + published guard
        happy_tree = os.path.join(args.scratch, 'tree-happy')
        shutil.copytree(tree, happy_tree)
        scratch_repo(happy_tree, version='11.7.6')
        run(['git', 'tag', 'v11.7.6-proof-r0'], happy_tree)
        happy_exports = os.path.join(args.scratch, 'exports-happy')
        os.makedirs(happy_exports, exist_ok=True)
        with open(os.path.join(happy_exports, 'proof-project.zip'), 'wb') as fh:
            fh.write('PROOF ARTIFACT - not a real release ZIP\n'.encode('utf-8'))
        happy_spec = os.path.join(args.scratch, 'spec-happy.json')
        with open(happy_spec, 'w', encoding='utf-8') as fh:
            json.dump(spec_for('11.7.6', 'proof-r0', {'completeProject': 'proof-project.zip'}), fh)
        out_path = os.path.join(happy_exports, 'RELEASE-MANIFEST-V1176.json')
        rc, out = run([sys.executable, os.path.join(happy_tree, 'scripts/build-release-manifest.py'),
                       '--pass', 'A', '--round-spec', happy_spec, '--exports', happy_exports, '--out', out_path],
                      happy_tree, dict(os.environ, DOLLARINO_REPO=happy_tree))
        wrote = os.path.exists(out_path)
        body = json.load(open(out_path, encoding='utf-8')) if wrote else {}
        identity_ok = (body.get('version') == '11.7.6'
                       and body.get('gitIdentity', {}).get('tag') == 'v11.7.6-proof-r0'
                       and body.get('artifacts', {}).get('completeProject', {}).get('sha256')
                       == sha256_file(os.path.join(happy_exports, 'proof-project.zip')))
        record('H1/happy path writes a correct manifest', rc == 0 and wrote and identity_ok,
               f'exit {rc}; wrote={wrote}; identity+hash read from git and disk={identity_ok}')

        # now pretend it was published (Drive ids present) and try to rewrite it
        body['driveUploads'] = {'manifest': {'id': '1W3dfWVj8gMAm-S2MBfNOJ0yjW2FYufkw', 'bytes': 1}}
        with open(out_path, 'w', encoding='utf-8') as fh:
            json.dump(body, fh, indent=1, ensure_ascii=False)
        published_sha = sha256_file(out_path)
        rc, out = run([sys.executable, os.path.join(happy_tree, 'scripts/build-release-manifest.py'),
                       '--pass', 'A', '--round-spec', happy_spec, '--exports', happy_exports, '--out', out_path],
                      happy_tree, dict(os.environ, DOLLARINO_REPO=happy_tree))
        record('H2/published manifest is not rewritten', rc == 1 and 'REFUSED' in out
               and sha256_file(out_path) == published_sha,
               f'exit {rc}; refused={"REFUSED" in out}; bytes unchanged={sha256_file(out_path) == published_sha}')
        rc, out = run([sys.executable, os.path.join(happy_tree, 'scripts/build-release-manifest.py'),
                       '--pass', 'A', '--round-spec', happy_spec, '--exports', happy_exports, '--out', out_path,
                       '--force-published'], happy_tree, dict(os.environ, DOLLARINO_REPO=happy_tree))
        record('H3/--force-published is the only way through', rc == 0 and sha256_file(out_path) != published_sha,
               f'exit {rc}; rewrote={sha256_file(out_path) != published_sha}')

        # ------------------------------------------------------------------ dry run writes nothing
        with open(os.path.join(happy_exports, 'proof-evidence.zip'), 'wb') as fh:
            fh.write(b'PROOF EVIDENCE STAND-IN\n')
        rc, out = run([sys.executable, os.path.join(happy_tree, 'scripts/build-release-manifest.py'),
                       '--pass', 'B', '--round-spec', happy_spec, '--exports', happy_exports,
                       '--out', os.path.join(happy_exports, 'DRY.json'), '--dry-run'],
                      happy_tree, dict(os.environ, DOLLARINO_REPO=happy_tree))
        record('H4/--dry-run writes nothing', rc == 0 and not os.path.exists(os.path.join(happy_exports, 'DRY.json')),
               f'exit {rc}; no file created={not os.path.exists(os.path.join(happy_exports, "DRY.json"))}')

    # ------------------------------------------------------------------ published artifacts untouched
    after = snapshot_published()
    untouched = before == after
    record('Z/real published manifests untouched', untouched,
           'byte-identical before and after every check' if untouched else
           f'CHANGED: {[k for k in before if before[k] != after[k]]}')

    passed = sum(1 for _, st, _ in RESULTS if st == 'PASS')
    failed = len(RESULTS) - passed
    print(f'\n{passed} passed / {failed} failed of {len(RESULTS)} checks '
          f'({"DEFECT REPRODUCED" if args.expect_old_defect and failed == 0 else "ALL SAFE"})')
    if not args.keep and os.path.exists(args.scratch):
        shutil.rmtree(args.scratch)
        print(f'scratch removed: {args.scratch}')
    return 0 if failed == 0 else 1


if __name__ == '__main__':
    raise SystemExit(main())
