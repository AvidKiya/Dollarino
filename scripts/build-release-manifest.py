#!/usr/bin/env python3
"""Build a round's RELEASE-MANIFEST-V<ver>.json from a ROUND SPEC, in two passes (anti-cycle rule §5).

Pass A: hash every artifact EXCEPT the evidence pack and write the manifest.
        -> the evidence ZIP is then (re)built so the manifest copy it embeds is this pre-hash snapshot and
           therefore cannot contain the evidence ZIP's own hash.
Pass B: hash the rebuilt evidence pack + both git bundles into the standalone manifest, which is the
        authoritative copy uploaded to Drive (uploaded LAST — a file never contains its own id).

Why this script is generic (QA-010 / QA010-C01)
-----------------------------------------------
QA-010 found that the hardened builder existed only in the POST-FREEZE tree: the file inside the frozen
tag/ZIP was still the previous round's pinned script, whose `mode = sys.argv[1] if len(sys.argv) > 1 else
'A'` parsing meant that invoking it with `--help` WROTE a manifest (and had already rewritten a published
one once before). A consumer who unpacked the official ZIP therefore received the unsafe tool, while the
report claimed the incident was structurally prevented.

So this file is now round-agnostic and safe by construction, and it is committed BEFORE the freeze, which
makes the tool inside the tag/ZIP the same tool that produced the manifest:

  * NO side effects at import. Nothing is read, resolved, hashed or written until `main()` has parsed the
    arguments. `--help` prints usage and exits 0 with no file touched and no git command run.
  * `--pass` is REQUIRED (no default), so an argument can never be silently reinterpreted as a pass name.
  * the round comes from `--round-spec`, a JSON file in the repository
    (scripts/release-rounds/<ROUND>.json) that is itself frozen inside the tag. Identity values are never
    taken from the spec on trust: the version is read from apps/worker/src/version.ts and the tag, commit,
    tree and file count from git. If the spec's expectedVersion/expectedTag disagree with the tree, or the
    tag does not exist, the run is REFUSED with exit 1 (off-round protection).
  * an existing output that already carries Drive ids is REFUSED unless --force-published is passed.
  * the repository and the exports directory are parameters (--repo/--exports, or DOLLARINO_REPO /
    DOLLARINO_EXPORTS), so the tool can be exercised on a copy of the tree without touching real artifacts
    — which is how QA reproduced the original incident and how scripts/proof-manifest-tool.py re-proves it.

Previous rounds keep their own pinned, guarded builders (build-release-manifest-qa008r3.py,
build-release-manifest-qa009r4.py): each refuses to run off-round and reproduces its published manifest.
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

SPEC_VERSION = 1


# --------------------------------------------------------------------------- small utilities

def sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, 'rb') as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def substitute(template: str, values: dict) -> str:
    """Expand {version}/{tag}/{assetTag}/{round}/{ru}/{roundSuffix} in an artifact-name template."""
    out = template
    for key, val in values.items():
        out = out.replace('{' + key + '}', str(val))
    left = re.findall(r'\{[a-zA-Z]+\}', out)
    if left:
        raise SystemExit(f'UNKNOWN PLACEHOLDER in artifact name {template!r}: {sorted(set(left))}')
    return out


# --------------------------------------------------------------------------- identity from source/git

class Identity:
    """Every identity value is READ, never trusted from the spec. Nothing here runs at import time."""

    def __init__(self, repo: str):
        self.repo = os.path.abspath(repo)
        if not os.path.isdir(os.path.join(self.repo, '.git')):
            raise SystemExit(f'REFUSED: {self.repo} is not a git repository (no .git directory)')
        self.version = self._source_version()
        self.asset_tag = self.version.replace('.', '')

    def sh(self, *args: str) -> str:
        return subprocess.check_output(list(args), cwd=self.repo, text=True).strip()

    def _source_version(self) -> str:
        path = os.path.join(self.repo, 'apps/worker/src/version.ts')
        with open(path, encoding='utf-8') as fh:
            m = re.search(r"DOLLARINO_VERSION\s*=\s*'([^']+)'", fh.read())
        if not m:
            raise SystemExit(f'cannot read DOLLARINO_VERSION from {path}')
        return m.group(1)

    def resolve(self, tag: str) -> dict:
        try:
            commit = self.sh('git', 'rev-parse', f'{tag}^{{commit}}')
        except subprocess.CalledProcessError:
            raise SystemExit(f'REFUSED: tag {tag} does not exist in {self.repo} — nothing may be hashed for it')
        return {
            'tag': tag,
            'commit': commit,
            'tree': self.sh('git', 'rev-parse', f'{tag}^{{tree}}'),
            'trackedFiles': int(self.sh('bash', '-c', f'git ls-tree -r --name-only {tag} | wc -l')),
            'mainHead': self.sh('git', 'rev-parse', 'HEAD'),
        }


# --------------------------------------------------------------------------- the builder

def load_spec(path: str) -> dict:
    with open(path, encoding='utf-8') as fh:
        spec = json.load(fh)
    if int(spec.get('specVersion', 0)) != SPEC_VERSION:
        raise SystemExit(
            f'REFUSED: spec {path} is specVersion {spec.get("specVersion")}, this builder writes {SPEC_VERSION}')
    for key in ('round', 'roundLabel', 'roundSuffix', 'logSuffix', 'expectedVersion', 'expectedTag',
                'evidenceZip', 'artifacts', 'body'):
        if key not in spec:
            raise SystemExit(f'REFUSED: spec {path} is missing the required key {key!r}')
    return spec


def check_round(spec: dict, ident: Identity) -> None:
    """Off-round protection: the spec must describe the tree it is being run against."""
    if spec['expectedVersion'] != ident.version:
        raise SystemExit(
            f'REFUSED (off-round): the spec is for V{spec["expectedVersion"]} but the tree is on '
            f'V{ident.version}. Use the spec of the round you are actually releasing, or the pinned builder '
            'of the round you mean to reproduce (--force-previous-round on that file).')
    if spec['expectedTag'] != f'v{ident.version}-{spec["roundSuffix"]}':
        raise SystemExit(
            f'REFUSED (off-round): expectedTag {spec["expectedTag"]!r} does not match the tag this round '
            f'would produce: v{ident.version}-{spec["roundSuffix"]}')


def artifact_entry(exports: str, fname: str, **extra) -> dict:
    path = os.path.join(exports, fname)
    if not os.path.exists(path):
        raise SystemExit(f'MISSING ARTIFACT: {path} — build it before hashing it (never record a guess)')
    entry = {'fileName': fname, 'bytes': os.path.getsize(path), 'sha256': sha256_file(path)}
    entry.update(extra)
    return entry


def build_manifest(spec: dict, ident: Identity, exports: str, mode: str) -> dict:
    git = ident.resolve(spec['expectedTag'])
    values = {
        'version': ident.version,
        'assetTag': ident.asset_tag,
        'tag': git['tag'],
        'round': spec['round'],
        'ru': spec['logSuffix'],
        'roundSuffix': spec['roundSuffix'],
    }

    manifest = {
        'releaseId': f'v{ident.version}-{spec["roundSuffix"]}-{spec.get("releaseIdTopic", "release")}'
                     f'-{datetime.datetime.now(datetime.timezone.utc):%Y%m%d}',
        'version': ident.version,
        'round': spec['roundLabel'],
        'generatedAtUtc': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
        'builder': {
            'tool': 'scripts/build-release-manifest.py (generic, spec-driven)',
            'roundSpec': spec.get('specPath', f'scripts/release-rounds/{spec["round"]}.json'),
            'specVersion': SPEC_VERSION,
            'note': 'Identity values (version, tag, commit, tree, tracked file count) are read from source and '
                    'git at run time and cross-checked against the spec; the spec supplies prose and file names '
                    'only. Nothing in this manifest is hand-pinned identity.',
        },
    }

    # the round's prose sections, in the order the spec lists them
    for key, value in spec['body'].items():
        manifest[key] = value

    artifacts = {}
    for name, template in spec['artifacts'].items():
        artifacts[name] = artifact_entry(exports, substitute(template, values))
    manifest['artifacts'] = artifacts

    manifest['gitIdentity'] = {
        'commit': git['commit'],
        'tag': git['tag'],
        'tree': git['tree'],
        'trackedFiles': git['trackedFiles'],
        'mainHeadAfterPostFreezeDocs': git['mainHead'],
        'previousTag': spec.get('previousRelease', {}).get('tag'),
        'previousTagCommit': spec.get('previousRelease', {}).get('commit'),
        'repository': f'local; public remote github.com/AvidKiya/Dollarino still at '
                      f'{spec.get("publicMain", "(not read this round)")} (owner-executed push)',
        'note': 'The complete ZIP is the tagged tree verbatim (membership = git ls-tree -r --name-only <tag>). '
                'Post-freeze documentation commits are deliberately NOT inside the ZIP; since QA-010 the '
                'delivery TOOLING is committed BEFORE the freeze, so the tag/ZIP contains the same hardened '
                'builder that produced this manifest.',
    }

    evidence_zip = substitute(spec['evidenceZip'], values)
    if mode == 'A':
        manifest['artifacts']['evidencePack'] = {
            'fileName': evidence_zip,
            'note': 'PASS A placeholder: this snapshot is embedded in the evidence ZIP, so it must not carry '
                    "that ZIP's own hash. The standalone manifest (pass B, uploaded to Drive) is authoritative.",
        }
    else:
        manifest['artifacts']['evidencePack'] = artifact_entry(
            exports, evidence_zip,
            note="the manifest copy embedded in this ZIP is the pass-A snapshot and predates the ZIP's own hash; "
                 'this standalone manifest is authoritative for every artifact')
        bundles = spec.get('bundles', {})
        if 'release' in bundles:
            manifest['artifacts']['releaseGitBundle'] = artifact_entry(
                exports, substitute(bundles['release'], values),
                purpose=f'tag-exact bundle for the D14 owner push (contains {git["tag"]} and its full ancestry)')
        if 'postFreeze' in bundles:
            manifest['artifacts']['postFreezeGitBundle'] = artifact_entry(
                exports, substitute(bundles['postFreeze'], values),
                purpose='restart-proof release identity: git bundle create --all (main HEAD incl. post-freeze '
                        'docs + all tags). Restore with: git clone <bundle> Dollarino')
        manifest['driveUploads'] = {
            'round': spec['round'],
            'manifest': 'self (this file, uploaded last)',
            'note': 'filled in after the Drive calls; see exports/drive-handoff-plan.json for the pre-run plan',
        }
    return manifest


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(
        prog='build-release-manifest.py',
        description=__doc__,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    ap.add_argument('--round-spec', required=True,
                    help='path to scripts/release-rounds/<ROUND>.json (the round prose + artifact names)')
    ap.add_argument('--pass', dest='mode', required=True, choices=['A', 'B'],
                    help='A = pre-evidence-ZIP snapshot (embedded in the ZIP); '
                         'B = authoritative standalone manifest (hashes the evidence ZIP + bundles)')
    ap.add_argument('--repo', default=os.environ.get('DOLLARINO_REPO', '/home/user/Dollarino'),
                    help='repository the identity is read from (default: $DOLLARINO_REPO or /home/user/Dollarino)')
    ap.add_argument('--exports', default=os.environ.get('DOLLARINO_EXPORTS', '/home/user/exports'),
                    help='directory holding the artifacts (default: $DOLLARINO_EXPORTS or /home/user/exports)')
    ap.add_argument('--out', default=None,
                    help='output path (default: <exports>/<spec outputName or RELEASE-MANIFEST-V{assetTag}.json>)')
    ap.add_argument('--force-published', action='store_true',
                    help='allow rewriting an output manifest that already carries Drive ids')
    ap.add_argument('--dry-run', action='store_true',
                    help='do every read and check, print the summary, write nothing')
    args = ap.parse_args(argv)

    spec = load_spec(args.round_spec)
    spec['specPath'] = os.path.relpath(os.path.abspath(args.round_spec), os.path.abspath(args.repo))
    ident = Identity(args.repo)
    check_round(spec, ident)

    exports = os.path.abspath(args.exports)
    out = args.out or os.path.join(exports, substitute(spec.get('outputName', 'RELEASE-MANIFEST-V{assetTag}.json'),
                                                      {'assetTag': ident.asset_tag, 'version': ident.version}))

    if os.path.exists(out) and not args.dry_run:
        try:
            with open(out, encoding='utf-8') as fh:
                prior = json.load(fh)
        except Exception:
            prior = {}
        ids = json.dumps(prior.get('driveUploads') or {})
        if re.search(r'"[A-Za-z0-9_-]{25,}"', ids) and not args.force_published:
            raise SystemExit(
                f'REFUSED: {out} already carries Drive ids (it was published). Rewriting a published manifest '
                'breaks every hash/id statement made about it. Pass --force-published only if you intend to '
                're-publish it as a new artifact.')

    manifest = build_manifest(spec, ident, exports, args.mode)

    if args.dry_run:
        print(f'dry run pass {args.mode}: would write {out}')
    else:
        os.makedirs(os.path.dirname(out), exist_ok=True)
        with open(out, 'w', encoding='utf-8') as fh:
            json.dump(manifest, fh, indent=1, ensure_ascii=False)
            fh.write('\n')
        print(f'pass {args.mode}: wrote {out} ({os.path.getsize(out):,} B) sha256 {sha256_file(out)}')
    git = ident.resolve(spec['expectedTag'])
    print(f'identity: {git["tag"]} -> {git["commit"]} tree {git["tree"]} tracked {git["trackedFiles"]} '
          f'version {ident.version} round {spec["round"]}')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
