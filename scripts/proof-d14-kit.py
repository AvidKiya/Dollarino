#!/usr/bin/env python3
"""QA010-D14KIT replay proof — run the D14 push kit for real, without touching GitHub or the real repo.

QA-010 replayed the three paths of `D14-PUSH-KIT-QA009R4.md` in throwaway clones and all three broke:

  Path A  the tag refspec put tags under refs/tags/bundle-tmp/, so `git rev-parse <tag>^{commit}` exited
          128; and the "is the tag there?" check used `git tag -l "$t" >/dev/null`, which ALWAYS exits 0,
          so an absent tag was reported as present.
  Path B  `git clone <bundle>` creates origin pointing at the bundle, so `git remote add origin <github>`
          died with "remote origin already exists", exit 3.
  Path C  `git tag archive/… <public-sha>` exited 128 in a bundle clone, because the public GitHub commit
          is not inside the bundle at all; it has to be fetched from the remote first.

This script rebuilds that situation faithfully in a scratch directory — a bare local repository standing
in for GitHub, seeded with a DIVERGENT main so the non-fast-forward rejection really happens — then runs
every command of the corrected kit (`D14-PUSH-KIT-QA010R5.md`), records each exit code, re-runs the three
broken forms to prove the defects were real, byte-compares the delivered ZIP against the pushed tree, and
finally asserts that the real repository was never touched and that no command containing the GitHub URL
ever exited 0. No network is used.

Modes
  (default)        full replay: sandbox remote + §1 + Path A + Path C + Path B + §5 post-push verification
  --compare-zip Z  standalone: compare a delivered complete-project ZIP against a tag in a repository
      --repo R     (bare or normal) and report ZIP↔TREE IDENTICAL / DIFFERS. This is the byte proof §5 of
      --tag T      the kit asks the owner to run after a real push.
"""
from __future__ import annotations

import argparse
import hashlib
import os
import shutil
import subprocess
import sys
import zipfile

GITHUB_URL = 'https://github.com/AvidKiya/Dollarino.git'
CHECKS: list[tuple[str, bool, str]] = []
COMMANDS: list[tuple[str, int]] = []      # (command, exit code) — the network audit reads this


def out(line: str = '') -> None:
    print(line, flush=True)


def record(name: str, ok: bool, detail: str) -> bool:
    CHECKS.append((name, ok, detail))
    out(f'[{"PASS" if ok else "FAIL"}] {name}: {detail}')
    return ok


def run(cmd: str, cwd: str, note: str = '', allow_fail: bool = False) -> tuple[int, str]:
    """Run one documented command, log it and its exit code. `note` explains what is expected."""
    proc = subprocess.run(['bash', '-c', cmd], cwd=cwd, capture_output=True, text=True)
    text = (proc.stdout + proc.stderr).strip()
    out(f'$ {cmd}')
    if note:
        out(f'    # {note}')
    for line in text.splitlines()[:12]:
        out(f'    | {line}')
    out(f'    -> exit {proc.returncode}')
    COMMANDS.append((cmd, proc.returncode))
    if proc.returncode != 0 and not allow_fail:
        raise SystemExit(f'UNEXPECTED FAILURE (exit {proc.returncode}): {cmd}\n{text}')
    return proc.returncode, text


def git(repo: str, *args: str) -> str:
    return subprocess.check_output(['git', '-C', repo, *args], text=True).strip()


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, 'rb') as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


# --------------------------------------------------------------------------- ZIP ↔ tree byte proof

def compare_zip_to_tag(zip_path: str, repo: str, tag: str) -> int:
    """Compare every member of a delivered ZIP with the blob the tag holds. 0 = IDENTICAL."""
    git_dir = repo if repo.endswith('.git') else os.path.join(repo, '.git')
    env = dict(os.environ, GIT_DIR=git_dir)
    names = sorted(subprocess.check_output(['git', 'ls-tree', '-r', '--name-only', tag],
                                           text=True, env=env).strip().splitlines())
    with zipfile.ZipFile(zip_path) as z:
        members = set(z.namelist())
        only_zip = sorted(members - set(names))
        only_tag = sorted(set(names) - members)
        bad = []
        for n in sorted(set(names) & members):
            blob = subprocess.check_output(['git', 'show', f'{tag}:{n}'], env=env)
            if sha256_bytes(blob) != sha256_bytes(z.read(n)):
                bad.append(n)
    ok = not (only_zip or only_tag or bad)
    head = subprocess.check_output(['git', 'rev-parse', f'{tag}^{{commit}}'], text=True, env=env).strip()
    out(f'ZIP↔TREE {"IDENTICAL" if ok else "DIFFERS"}')
    out(f'  zip                : {os.path.basename(zip_path)} ({os.path.getsize(zip_path):,} B, '
        f'sha256 {sha256_file(zip_path)})')
    out(f'  tag                : {tag} -> {head}')
    out(f'  tag files          : {len(names)}')
    out(f'  zip members        : {len(members)}')
    out(f'  only in zip        : {len(only_zip)} {only_zip[:5]}')
    out(f'  only in tag        : {len(only_tag)} {only_tag[:5]}')
    out(f'  byte mismatches    : {len(bad)} {bad[:5]}')
    return 0 if ok else 1


# --------------------------------------------------------------------------- the replay

def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--bundle', help='post-freeze bundle to replay (main + all tags)')
    ap.add_argument('--zip', help='delivered complete-project ZIP for the byte comparison')
    ap.add_argument('--main-tag', help='the tag of the round being pushed')
    ap.add_argument('--prior-tags', nargs='*', default=[], help='tags that must also exist and push')
    ap.add_argument('--round', default='QA010-R5', help='round name used for the archive/ safety tag')
    ap.add_argument('--kit', default=None, help='kit markdown whose commands are replayed (drift guard)')
    ap.add_argument('--scratch', default='/tmp/qa010-d14-kit-proof')
    ap.add_argument('--real-repo', default=os.environ.get('DOLLARINO_REPO', '/home/user/Dollarino'))
    ap.add_argument('--keep', action='store_true')
    ap.add_argument('--compare-zip', help='standalone mode: ZIP to compare')
    ap.add_argument('--repo', help='standalone mode: repository (bare clone from GitHub) to compare against')
    ap.add_argument('--tag', help='standalone mode: tag to compare')
    args = ap.parse_args()

    if args.compare_zip:
        if not (args.repo and args.tag):
            raise SystemExit('--compare-zip needs --repo and --tag')
        return compare_zip_to_tag(args.compare_zip, args.repo, args.tag)

    for required in ('bundle', 'zip', 'main_tag'):
        if not getattr(args, required):
            raise SystemExit(f'--{required.replace("_", "-")} is required for a replay')
    for path, what in ((args.bundle, 'bundle'), (args.zip, 'ZIP')):
        if not os.path.exists(path):
            raise SystemExit(f'no such {what}: {path}')

    real_head = git(args.real_repo, 'rev-parse', 'HEAD')
    real_tags = git(args.real_repo, 'tag', '-l')
    real_dirty = subprocess.run(['git', '-C', args.real_repo, 'status', '--porcelain'],
                                capture_output=True, text=True).stdout

    scratch = os.path.abspath(args.scratch)
    if os.path.exists(scratch):
        shutil.rmtree(scratch)
    os.makedirs(scratch)
    remote = os.path.join(scratch, 'fake-github.git')
    bundle = os.path.join(scratch, os.path.basename(args.bundle))
    shutil.copy2(args.bundle, bundle)
    tags = [args.main_tag, *args.prior_tags]
    archive_tag = f'archive/pre-{args.round}-public'

    out('D14 push-kit replay proof (QA010-D14KIT)')
    out(f'  bundle      : {args.bundle} ({os.path.getsize(args.bundle):,} B, sha256 {sha256_file(args.bundle)})')
    out(f'  zip         : {args.zip} ({os.path.getsize(args.zip):,} B, sha256 {sha256_file(args.zip)})')
    out(f'  main tag    : {args.main_tag}')
    out(f'  prior tags  : {" ".join(args.prior_tags) or "(none)"}')
    out(f'  scratch     : {scratch}')
    out(f'  fake remote : {remote}   (a LOCAL bare repo standing in for {GITHUB_URL})')
    out(f'  real repo   : {args.real_repo} @ {real_head}')
    out()

    # ---------------------------------------------------------------- §0 sandbox remote, divergent main
    out('=== §0 sandbox: a GitHub stand-in whose main is NOT an ancestor of the delivered main ===')
    subprocess.run(['git', 'init', '-q', '--bare', '--initial-branch=main', remote], check=True)
    seed = os.path.join(scratch, 'seed')
    os.makedirs(seed)
    for cmd in ('git init -q --initial-branch=main .',
                'git config user.email public@dollarino.local',
                'git config user.name "public history"',
                'mkdir -p apps/worker/src',
                'printf "export const DOLLARINO_VERSION = \'0.0.0-public\';\\n" > apps/worker/src/version.ts',
                'git add -A',
                'git commit -q -m "public main before the delivery (divergent on purpose)"',
                f'git remote add origin "{remote}"',
                'git push -q origin main'):
        run(cmd, seed)
    public_main = git(seed, 'rev-parse', 'HEAD')
    out(f'    sandbox public main = {public_main}')
    out()

    # ---------------------------------------------------------------- §1 know your bundle
    out('=== §1 know your bundle (verify needs to run inside a repository) ===')
    run(f'git bundle verify "{bundle}"', seed)
    _, heads = run(f'git bundle list-heads "{bundle}"', scratch)
    head_refs = [line.split()[-1] for line in heads.splitlines() if line.strip()]
    record('§1/bundle carries main and every tag the kit pushes',
           'refs/heads/main' in head_refs and all(f'refs/tags/{t}' in head_refs for t in tags),
           f'list-heads refs: {head_refs}')
    out()

    # ---------------------------------------------------------------- §2 Path A (owner clone, pre-push)
    out('=== §2 Path A — push from an existing clone ===')
    work_a = os.path.join(scratch, 'workA')
    run(f'git clone "{remote}" "{work_a}"', scratch, note='the owner clone; origin is the GitHub stand-in')
    run('git remote -v', work_a)
    run(f'REMOTE="{remote}"; git remote get-url origin >/dev/null 2>&1 || git remote add origin "$REMOTE"',
        work_a, note='FIX: idempotent — a bare `git remote add origin` exits 3 when origin already exists')

    # the previous kit's Path A, replayed on a pre-push clone (which has none of the delivery tags yet)
    work_broken = os.path.join(scratch, 'workA-broken')
    run(f'git clone "{remote}" "{work_broken}"', scratch)
    run(f'git fetch "{bundle}" \'refs/tags/*:refs/tags/bundle-tmp/*\' --no-tags', work_broken,
        note='QA010-D14KIT defect: tags land under a temporary prefix')
    rc_bt, txt_bt = run(f'git rev-parse "{args.main_tag}^{{commit}}"', work_broken,
                        note='…so the tag cannot be resolved by its real name', allow_fail=True)
    rc_l, _ = run('git tag -l "v0.0.0-does-not-exist" >/dev/null', work_broken,
                  note='QA010-D14KIT defect: `git tag -l` exits 0 even for an absent tag', allow_fail=True)
    _, where = run(f'git for-each-ref --format="%(refname)" "refs/tags/bundle-tmp/*" | head -3', work_broken)
    record('§2/DEFECT reproduced: bundle-tmp prefix + silent tag check',
           rc_bt != 0 and rc_l == 0 and 'bundle-tmp' in where,
           f'rev-parse of the real tag name exit {rc_bt} ({txt_bt.splitlines()[-1] if txt_bt else ""}); '
           f'tags actually landed at {where.splitlines()[:2] if where else "?"}; '
           f'`git tag -l <absent>` exit {rc_l} — an absent tag looked present')

    run(f'git fetch "{bundle}" "+refs/heads/main:refs/remotes/bundle/main" "+refs/tags/*:refs/tags/*" --no-tags',
        work_a, note='FIX: tags keep their real names')
    _, missing = run('for t in ' + ' '.join(tags) + '; do git rev-parse --verify --quiet "refs/tags/$t^{commit}" '
                     '>/dev/null || echo "MISSING TAG: $t"; done', work_a)
    _, absent = run('git rev-parse --verify --quiet "refs/tags/v0.0.0-does-not-exist^{commit}" >/dev/null '
                    '|| echo "MISSING TAG: v0.0.0-does-not-exist"', work_a,
                    note='control: the corrected check really does report an absent tag')
    run(f'git checkout -B main "$(git bundle list-heads \'{bundle}\' | awk \'/refs\\/heads\\/main/{{print $1}}\')"',
        work_a)
    run(f'git rev-parse "{args.main_tag}^{{commit}}"', work_a)
    _, count_txt = run(f'git ls-tree -r "{args.main_tag}" | wc -l', work_a)
    _, dirty = run('git status --porcelain', work_a, note='must be empty')
    rc_push, txt_push = run('git push origin main', work_a, allow_fail=True,
                            note='rejected here: the sandbox remote main diverges (that is what §4 is for)')
    rc_tagpush, _ = run('git push origin ' + ' '.join(tags), work_a, note='tags are new objects: they push')
    record('§2/Path A resolves every tag by name and reaches the push',
           'MISSING TAG' not in missing and 'MISSING TAG: v0.0.0-does-not-exist' in absent
           and int(count_txt.strip()) > 0 and dirty == '' and rc_tagpush == 0,
           f'no MISSING TAG for the real tags; the control tag IS reported missing; '
           f'{count_txt.strip()} files under {args.main_tag}; working tree clean; tag push exit {rc_tagpush}')
    record('§2/the non-fast-forward rejection is real (so §4 is not decorative)',
           rc_push != 0 and any(w in txt_push for w in ('non-fast-forward', 'rejected', 'fetch first')),
           f'push main exit {rc_push}: {txt_push.splitlines()[-1] if txt_push else ""}')
    out()

    # ---------------------------------------------------------------- §4 Path C
    out('=== §4 Path C — recover a non-fast-forward rejection ===')
    run(f'git fetch "{remote}" "+refs/heads/main:refs/remotes/origin/main"', work_a,
        note='FIX: fetch the public history first, into origin/main so --force-with-lease has real lease info')
    run('PUBLIC_MAIN="$(git rev-parse refs/remotes/origin/main)"; echo "public main = $PUBLIC_MAIN"; '
        'git rev-parse --verify "$PUBLIC_MAIN^{commit}"', work_a)
    run(f'git tag "{archive_tag}" "$(git rev-parse refs/remotes/origin/main)"', work_a)
    run(f'git push origin "{archive_tag}"', work_a, note='safety tag before any force-push')
    run('git push --force-with-lease origin main', work_a, note='owner-authorized step')
    run('git push origin ' + ' '.join(tags), work_a)
    pushed_archive = subprocess.run(['git', '--git-dir', remote, 'rev-parse', '--verify',
                                     f'refs/tags/{archive_tag}^{{commit}}'], capture_output=True, text=True)
    record('§4/Path C pushes main + tags and keeps the public commit reachable',
           pushed_archive.returncode == 0 and pushed_archive.stdout.strip() == public_main
           and git(remote, 'rev-parse', 'main') == git(work_a, 'rev-parse', 'HEAD'),
           f'remote {archive_tag} = {pushed_archive.stdout.strip()[:12]} == sandbox public main '
           f'{public_main[:12]}; remote main == delivered main {git(remote, "rev-parse", "main")[:12]}')
    out()

    # ---------------------------------------------------------------- §3 Path B
    out('=== §3 Path B — clone straight from the bundle ===')
    work_b = os.path.join(scratch, 'workB')
    run(f'git clone "{bundle}" "{work_b}"', scratch)
    # QA's Path C failure lives HERE, not in an owner clone: a bundle clone does not contain the public
    # GitHub commit at all, so tagging it fails before any fetch.
    rc_bt2, txt_bt2 = run(f'git tag "{archive_tag}-BROKEN" "{public_main}"', work_b, allow_fail=True,
                          note='QA010-D14KIT defect (§4 replayed in a bundle clone): the public sha is not '
                               'in the bundle')
    record('§4/DEFECT reproduced: the public commit is not in a bundle clone',
           rc_bt2 != 0,
           f'exit {rc_bt2} ({txt_bt2.splitlines()[-1] if txt_bt2 else ""}) — the sha only exists on the '
           'remote, so §4 must fetch it before tagging it')
    run('git remote -v', work_b, note='origin points at the BUNDLE, not at GitHub')
    rc_add, txt_add = run(f'git remote add origin "{GITHUB_URL}"', work_b, allow_fail=True,
                          note='QA010-D14KIT defect: the previous kit said `git remote add origin`')
    record('§3/DEFECT reproduced: `git remote add origin` after a bundle clone',
           rc_add != 0 and 'already exists' in txt_add,
           f'exit {rc_add}: {txt_add.splitlines()[-1] if txt_add else ""}')
    run(f'git remote set-url origin "{remote}"', work_b, note='FIX: set-url, not add')
    run('git remote -v', work_b)
    _, count_b = run(f'git ls-tree -r "{args.main_tag}" | wc -l', work_b)
    _, missing_b = run('for t in ' + ' '.join(tags) + '; do git rev-parse --verify --quiet "refs/tags/$t^{commit}" '
                       '>/dev/null || echo "MISSING TAG: $t"; done', work_b)
    run('git log --oneline -3', work_b)
    rc_pushb, txt_pushb = run('git push -u origin main', work_b,
                              note='up to date: Path C already published this main to the stand-in remote')
    record('§3/Path B works end to end after the set-url fix',
           'MISSING TAG' not in missing_b and int(count_b.strip()) == int(count_txt.strip()) and rc_pushb == 0,
           f'{count_b.strip()} files under {args.main_tag} (same as Path A); no MISSING TAG; '
           f'push exit {rc_pushb} ({txt_pushb.splitlines()[-1] if txt_pushb else ""})')
    out()

    # ---------------------------------------------------------------- §5 post-push verification
    out('=== §5 post-push verification from an independent bare clone ===')
    verify_dir = os.path.join(scratch, 'verify.git')
    run(f'git clone --bare "{remote}" "{verify_dir}"', scratch)
    _, v_commit = run(f'git rev-parse "{args.main_tag}^{{commit}}"', verify_dir)
    _, v_count = run(f'git ls-tree -r "{args.main_tag}" | wc -l', verify_dir)
    _, v_prior = run('for t in ' + ' '.join(args.prior_tags) + '; do git rev-parse --verify --quiet '
                     '"refs/tags/$t^{commit}" >/dev/null && git ls-tree -r "$t" | wc -l '
                     '|| echo "MISSING TAG ON GITHUB: $t"; done', verify_dir,
                     allow_fail=not args.prior_tags)
    _, v_main = run('git rev-parse main', verify_dir)
    run(f'git rev-parse --verify "refs/tags/{archive_tag}^{{commit}}"', verify_dir)
    record('§5/the independent clone sees the tag, the tree size, main and the safety tag',
           v_commit.strip() == git(work_a, 'rev-parse', f'{args.main_tag}^{{commit}}')
           and int(v_count.strip()) == int(count_txt.strip())
           and 'MISSING TAG ON GITHUB' not in v_prior
           and v_main.strip() == git(work_a, 'rev-parse', 'HEAD'),
           f'{args.main_tag} -> {v_commit.strip()[:12]}; {v_count.strip()} files; prior tags present='
           f'{"MISSING TAG ON GITHUB" not in v_prior}; main -> {v_main.strip()[:12]}')
    out('--- byte comparison: the delivered ZIP vs the tree that was pushed ---')
    cmp_rc = compare_zip_to_tag(args.zip, verify_dir, args.main_tag)
    record('§5/the pushed tree is byte-identical to the delivered ZIP', cmp_rc == 0,
           f'compare_zip_to_tag exit {cmp_rc}')
    out()

    # ---------------------------------------------------------------- drift guard + no side effects
    out('=== drift guard: the kit document contains the commands that were replayed ===')
    kit = args.kit or os.path.join(args.real_repo, f'D14-PUSH-KIT-{args.round.replace("-", "")}.md')
    if os.path.exists(kit):
        doc = open(kit, encoding='utf-8').read()
        needles = [
            'git remote set-url origin "$REMOTE"',
            '"+refs/heads/main:refs/remotes/bundle/main" "+refs/tags/*:refs/tags/*" --no-tags',
            'git rev-parse --verify --quiet "refs/tags/$t^{commit}"',
            'git fetch "$REMOTE" "+refs/heads/main:refs/remotes/origin/main"',
            f'git tag "archive/pre-$ROUND-public" "$PUBLIC_MAIN"',
            'git push --force-with-lease origin main',
            'git clone --bare "$REMOTE" "$VERIFY_DIR"',
            'scripts/proof-d14-kit.py --compare-zip "$ZIP" --repo "$VERIFY_DIR" --tag "$MAIN_TAG"',
        ]
        absent_needles = [n for n in needles if n not in doc]
        record('doc/kit documents every replayed command', not absent_needles,
               f'{len(needles) - len(absent_needles)}/{len(needles)} present'
               + (f'; missing: {absent_needles}' if absent_needles else ''))
        record('doc/kit pins no moving byte/file counts',
               not any(tok in doc for tok in ('638', '14,897,542', 'ad545d37')),
               'identity numbers are read from git/manifest at run time')
        record('doc/kit names the replay tool and its log',
               'scripts/proof-d14-kit.py' in doc and f'D14-KIT-PROOF-{args.round.replace("-", "")}.txt' in doc,
               'the kit points at the mechanical replay and its published log')
    else:
        record('doc/kit documents every replayed command', False, f'{kit} not found')

    out()
    out('=== no side effects outside the sandbox ===')
    record('real repository untouched',
           git(args.real_repo, 'rev-parse', 'HEAD') == real_head
           and git(args.real_repo, 'tag', '-l') == real_tags
           and subprocess.run(['git', '-C', args.real_repo, 'status', '--porcelain'],
                              capture_output=True, text=True).stdout == real_dirty,
           f'HEAD still {real_head[:12]}; tag list unchanged; working-tree diff unchanged')
    github_ok = [c for c, rc in COMMANDS if GITHUB_URL in c and rc == 0]
    github_failed = [(c, rc) for c, rc in COMMANDS if GITHUB_URL in c and rc != 0]
    record('GitHub was never contacted', not github_ok,
           f'{len(github_failed)} command(s) mention the GitHub URL and every one of them FAILED before any '
           f'connection (the defect reproductions): {[rc for _, rc in github_failed]}; '
           f'{len(COMMANDS)} commands ran in total, all against the local sandbox remote')

    passed = sum(1 for _, ok, _ in CHECKS if ok)
    failed = len(CHECKS) - passed
    out()
    out(f'{passed} passed / {failed} failed of {len(CHECKS)} checks ({len(COMMANDS)} commands replayed)')
    if not args.keep and os.path.exists(scratch):
        shutil.rmtree(scratch)
        out(f'scratch removed: {scratch}')
    return 0 if failed == 0 else 1


if __name__ == '__main__':
    raise SystemExit(main())
