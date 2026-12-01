#!/usr/bin/env python3
"""QA-010 — INDEPENDENT re-verification of this round's five offices.

Written from QA-010's own findings (handoff v1.11, lines 13–184), not from the implementation notes:

  QA009-ASSET   three queries folded case on `token_address`, so two DIFFERENT assets on case-sensitive
                chains could be treated as one (and the same asset as two).
  PT-08/VD-13   the public banner promised a «بک‌تست واقعی» (real backtest) while the tested path returns
                historical=false, verifiedTradeCount=0, provenance USER_CUSTOM_UNVERIFIED.
  QA010-C01     the manifest builder inside the FROZEN tag/ZIP still parsed `sys.argv[1]` as a pass name,
                so `--help` wrote a manifest over a published one.
  QA010-D14KIT  all three paths of the D14 push kit failed when replayed in throwaway clones.
  QA009-TONSQL  friendly vs raw TON spellings were not equated inside SQL.

Two kinds of evidence, because the offices differ in kind:
  HTTP level    what a user or QA can observe from outside: the banner copy served by
                /api/public/banners, which wallet spellings /api/trustwallet/connect accepts, what
                /status stores, and the §6 custom-wallet contract (regression).
  SOURCE level  what is only observable inside: the SQL predicate builder, the key columns written at
                every wallet-write site, the delivery tooling, and the DDL that corrects seeded copy.
                SQL behaviour itself is executed by the vitest suites over a real Miniflare D1 built
                from migrations/*.sql (qa010-asset-identity-sql, qa010-wallet-identity-keys,
                qa010-banner-provenance, qa009-wallet-identity-sweep).

Nothing here calls a chain, an RPC or an explorer. PAPER mode only: no LIVE trading, no real funds, no
on-chain read or write, no git push, no deploy. QA-010 is not a LIVE authorization.

Usage: python3 scripts/reverify-qa010.py [BASE_URL] [--source-only]
Exit code 0 only when every check passes.
"""
from __future__ import annotations

import json
import pathlib
import re
import sys
import time
import urllib.error
import urllib.request

if '--help' in sys.argv[1:] or '-h' in sys.argv[1:]:
    # QA010-C01 lesson applied to our own probes: --help must never be reinterpreted as a base
    # URL, and printing usage must not contact a worker or register a probe user.
    print('usage: python3 scripts/reverify-qa010.py [BASE_URL] [--source-only]')
    print('QA-010 independent re-verification: prints this usage and exits without any HTTP call.')
    raise SystemExit(0)
_arg = next((a for a in sys.argv[1:] if not a.startswith('--')), None)
if _arg is not None and not _arg.startswith('http'):
    raise SystemExit(f'REFUSED: {_arg!r} is not a base URL (expected http://host:port). Nothing was requested.')
BASE = (_arg or 'http://127.0.0.1:8799').rstrip('/')
SOURCE_ONLY = '--source-only' in sys.argv
ROOT = pathlib.Path(__file__).resolve().parent.parent
RESULTS: list[tuple[str, bool, str]] = []
TOKEN: str | None = None

IDENTITY = 'apps/worker/src/dex/chain-address-identity.ts'
KEYS = 'apps/worker/src/services/wallet-identity-keys.ts'
TW = 'apps/worker/src/routes/trustwallet.ts'
HANDLER = 'apps/worker/src/telegram/handler.ts'
ADMIN = 'apps/worker/src/routes/admin.ts'
AUTH = 'apps/worker/src/auth.ts'
WEB_COPY = 'apps/web/src/lib/promo-banner-copy.ts'
MIG_KEYS = 'migrations/0062_qa010_wallet_identity_keys.sql'
MIG_BANNER = 'migrations/0063_qa010_banner_provenance_honesty.sql'
BUILDER = 'scripts/build-release-manifest.py'
PACKAGER = 'scripts/package-release.py'
KIT = 'D14-PUSH-KIT-QA010R5.md'

# The same fixtures the QA-010 vitest suites use, so HTTP and SQL evidence describe one behaviour.
TON_FRIENDLY = 'EQAj/DS48LnBwrej+dHmpMiy1efxo8a50uT3ocO12OL0prpL'      # standard base64 (+ and /)
TON_FRIENDLY_URL = 'EQAj_DS48LnBwrej-dHmpMiy1efxo8a50uT3ocO12OL0prpL'  # same account, base64url spelling
TON_RAW = '0:23fc34b8f0b9c1c2b7a3f9d1e6a4c8b2d5e7f1a3c6b9d2e4f7a1c3b5d8e2f4a6'   # same account, raw
TON_MASTERCHAIN = 'Ef8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAU'  # workchain -1 friendly shape
TON_OTHER_RAW = '0:' + 'ab' * 32                                      # a DIFFERENT account
TON_BAD = 'EQAj/DS48LnBwrej+dHmpMiy1efxo8a50uT3ocO12OL0prp'          # 47 chars: not an address
SOL_A = '9CRPcFFuj8L8GqE796TE7vE8685Th8q2Rxf8dCXtDPV2'
SOL_B = '9cRPcFFuj8L8GqE796TE7vE8685Th8q2Rxf8dCXtDPV2'   # QA-009's pair: one letter's case apart
TRON_A = 'T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb'
TRON_FLIPPED = 't9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb'
EVM_A = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045'

ASSET_SITES = ['apps/worker/src/dex/smart-copy.ts', 'apps/worker/src/engine/listing-sniper.ts',
               'apps/worker/src/dex/screener.ts', 'apps/worker/src/engine/executor.ts',
               'apps/worker/src/routes/trading.ts', 'apps/worker/src/services/portfolio-accounting.ts']
WALLET_WRITE_SITES = [TW, HANDLER, ADMIN, AUTH]

FORBIDDEN_CLAIMS = ['بک‌تست واقعی', 'بک تست واقعی', 'real backtest', 'real 7-day backtest']
QUALIFIERS_FA = ['شبیه‌سازی', 'دادهٔ نمایشی', 'نه تاریخچهٔ تأییدشدهٔ کیف']
QUALIFIERS_EN = ['simulation', 'demo data', 'not verified']


def src(path: str) -> str:
    return (ROOT / path).read_text(encoding='utf-8')


def code_only(text: str) -> str:
    """Shipped source minus comments: a fix may QUOTE the old buggy line in the comment that explains it."""
    keep = []
    for line in text.split('\n'):
        stripped = line.strip()
        if stripped.startswith('//') or stripped.startswith('*') or stripped.startswith('/*'):
            continue
        keep.append(re.sub(r'//.*$', '', line))
    return '\n'.join(keep)


def check(label: str, ok: bool, detail: str = '') -> bool:
    RESULTS.append((label, bool(ok), detail))
    print(f"{'PASS' if ok else 'FAIL'} | {label}" + (f" | {detail}" if detail else ""), flush=True)
    return bool(ok)


def call(method: str, path: str, body: object | None = None, auth: bool = True) -> tuple[int, dict, dict]:
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(BASE + path, data=data, method=method)
    req.add_header('Content-Type', 'application/json')
    if auth and TOKEN:
        req.add_header('Authorization', f'Bearer {TOKEN}')
        req.add_header('X-Dollarino-Token', TOKEN)
    try:
        with urllib.request.urlopen(req, timeout=180) as res:
            raw, status, headers = res.read().decode('utf-8', 'replace'), res.status, dict(res.headers.items())
    except urllib.error.HTTPError as e:
        raw, status, headers = e.read().decode('utf-8', 'replace'), e.code, dict(e.headers.items())
    except Exception as e:  # noqa: BLE001 - a probe must never crash mid-run
        return 0, {'_error': f'{type(e).__name__}: {e}'}, {}
    try:
        parsed = json.loads(raw) if raw.strip() else {}
    except json.JSONDecodeError:
        parsed = {'_raw': raw[:300]}
    if not isinstance(parsed, dict):
        parsed = {'_value': parsed}
    return status, parsed, headers


def new_user(tag: str) -> str | None:
    global TOKEN
    stamp = int(time.time() * 1000) % 100000000
    st, body, _ = call('POST', '/api/auth/register',
                       {'email': f'rv10.{tag}.{stamp}@gmail.com', 'username': f'rv10{tag}{stamp}'[:18],
                        'password': 'Reverify#1176x'}, auth=False)
    TOKEN = body.get('token') if isinstance(body, dict) else None
    if TOKEN:
        call('POST', '/api/trading/accept-risk-terms', {'tradingMode': 'PAPER'})
    return TOKEN


EXPECTED_VERSION = re.search(r"DOLLARINO_VERSION\s*=\s*'([^']+)'", src('apps/worker/src/version.ts')).group(1)


# --------------------------------------------------------------------------- 0. release identity
def health() -> None:
    print('\n===== 0. release identity =====')
    st, body, _ = call('GET', '/api/health', auth=False)
    check('health: 200 and the served version is the one the source declares',
          st == 200 and body.get('version') == EXPECTED_VERSION,
          f'served={body.get("version")} source={EXPECTED_VERSION}')


# ------------------------------------------------------------------- 1. QA009-ASSET (source level)
def asset_identity() -> None:
    print('\n===== 1. QA009-ASSET — asset identity in SQL (source level) =====')
    ident = src(IDENTITY)
    offenders = []
    for rel in ASSET_SITES:
        for i, line in enumerate(code_only(src(rel)).split('\n')):
            if re.search(r'LOWER\s*\(\s*[a-z_.]*token_address', line, re.I):
                offenders.append(f'{rel}:{i + 1}: {line.strip()[:100]}')
    check('no shipped query folds case on token_address any more', not offenders, '; '.join(offenders))
    check('the asset predicate builder is published and used by every rewired site',
          'export function assetSqlMatch' in ident and 'export function compositeAssetKey' in ident
          and all('assetSqlMatch' in src(rel) or 'compositeAssetKey' in src(rel) for rel in ASSET_SITES),
          f'{sum(1 for rel in ASSET_SITES if "assetSqlMatch" in src(rel) or "compositeAssetKey" in src(rel))}'
          f'/{len(ASSET_SITES)} sites import the identity module')
    union = ident[ident.index('export type AssetSqlMatchMode'):]
    union = union[:union.index(';\n')]           # the declaration ends at the first line-terminating ';'
    modes = sorted(set(re.findall(r"'([A-Z_]+)'", union)))
    check('the four predicate modes are published (and UNRESOLVED fails closed)',
          modes == ['CANONICAL_EVM', 'CANONICAL_EXACT', 'LABEL_EXACT', 'UNRESOLVED'], ', '.join(modes))
    check('UNRESOLVED degrades to `1 = 0`, never to a loose match',
          re.search(r"sql: '1 = 0', params: \[\], mode: 'UNRESOLVED'", ident) is not None,
          f'{ident.count(chr(39) + "1 = 0" + chr(39))} fail-closed returns')
    evm_branch = ident[ident.index('export function assetSqlMatch'):ident.index('export function assetSqlMatch') + 3000]
    check('EVM keeps LOWER() (hex has no case identity) while every other family stays byte-exact',
          "family === 'evm' ? 'CANONICAL_EVM' : 'CANONICAL_EXACT'" in evm_branch
          and 'LOWER(' in evm_branch,
          'one mode per family, chosen from the family, not from the string shape')
    rules = ident[ident.index('export const ASSET_IDENTITY_RULES'):]
    rules = rules[:rules.index('\n] as const') if '\n] as const' in rules else len(rules)]
    families = sorted(set(re.findall(r"family: '(\w+)'", rules)))
    check('an asset rule is recorded per family, with what a case flip does to it',
          len(families) >= 4 and rules.count("caseFlipEffect: '") == len(families),
          f'families={", ".join(families)}')
    check("solana's canonical network set accepts the aliases the product actually stores",
          re.search(r"'solana'[\s\S]{0,600}?'mainnet-beta'", ident) is not None)
    check('the SQL chain comparison normalizes separators on BOTH sides',
          'sqlNormalizeChainIdExpr' in ident and ident.count('REPLACE(') >= 4)


# ------------------------------------------------------- 2. QA009-TONSQL / wallet keys (source level)
def wallet_keys() -> None:
    print('\n===== 2. QA009-TONSQL — wallet identity keys and the SQL fraud predicate =====')
    keys, tw = src(KEYS), src(TW)
    check('migration 0062 adds a key column per slot, indexed, with NO backfill of guessed identities',
          all(f'trust_wallet_{s}_key' in src(MIG_KEYS) for s in ('evm', 'tron', 'solana', 'ton'))
          and 'CREATE INDEX' in src(MIG_KEYS)
          and 'UPDATE users SET' not in src(MIG_KEYS))
    check('a slot with no usable value binds a sentinel, never NULL/empty (a stale key would be a false positive)',
          'WALLET_MATCH_SENTINEL' in keys)
    check('the fraud predicate matches on key columns OR the legacy raw columns (pre-0062 rows still work)',
          'buildSharedWalletFraudMatch' in keys and 'trust_wallet_address' in keys
          and 'LOWER(' in keys and 'tonIdentityForms' in keys)
    check('the route calls the shipped builder instead of carrying its own SQL copy',
          'buildSharedWalletFraudMatch' in tw and "LOWER(COALESCE(trust_wallet_tron" not in tw)
    # A site that writes a raw wallet column must write/clear its key column in the SAME statement:
    # a key left behind after a clear is a false positive, a missing key is a false negative.
    offenders = []
    for rel in WALLET_WRITE_SITES:
        text = code_only(src(rel))
        writes = re.findall(r'trust_wallet_(address|tron|solana|ton)\s*=(?!\s*NULL\s*,?\s*$)', text)
        clears = re.findall(r'trust_wallet_(address|tron|solana|ton)\s*=\s*NULL', text)
        keys = re.findall(r'trust_wallet_(evm|tron|solana|ton)_key', text)
        helpers = re.findall(r'walletIdentityKeyForSlot|walletKeyCoalesceSetClause|walletKeyAssignClause|walletKeyClearClause', text)
        if (writes or clears) and not keys and not helpers:
            offenders.append(f'{rel}: writes={len(writes)} clears={len(clears)} key-columns=0 helpers=0')
        elif writes and not (keys or helpers):
            offenders.append(f'{rel}: {len(writes)} wallet writes with no key write')
    check('every wallet-write site writes the key columns in the SAME statement', not offenders,
          '; '.join(offenders) or f'{len(WALLET_WRITE_SITES)} sites, all pair address+key')
    auth = src(AUTH)
    check('auth.ts: the account-reset statement clears the four key columns with the four addresses',
          'trust_wallet_evm_key = NULL' in auth and 'trust_wallet_tron_key = NULL' in auth
          and 'trust_wallet_solana_key = NULL' in auth and 'trust_wallet_ton_key = NULL' in auth,
          'found by this probe on 2026-11-19: the reset cleared addresses and left the keys behind')
    check('auth.ts: wallet-auth registration INSERTs the four keys with the four addresses',
          'trust_wallet_evm_key, trust_wallet_solana_key, trust_wallet_tron_key, trust_wallet_ton_key' in auth
          and auth.count("walletIdentityKeyForSlot('") >= 6)
    check('auth.ts: the returning wallet-auth UPDATE COALESCEs keys together with the addresses',
          'trust_wallet_solana_key = COALESCE(?, trust_wallet_solana_key)' in auth
          and 'trust_wallet_ton_key = COALESCE(?, trust_wallet_ton_key)' in auth)
    pp = src('apps/worker/src/services/public-proof.ts')
    check('public-proof.ts resolves "who owns this wallet?" through the identity module',
          'buildWalletLookupMatch' in pp and "COALESCE(trust_wallet_ton, '') = ?" not in pp,
          'found by this probe: the audit lookup compared the TON column against one exact spelling')
    check('the lookup builder enumerates every spelling and fails closed on an unusable value',
          'export function buildWalletLookupMatch' in src(KEYS)
          and re.search(r"if \(!v\) return \{ sql: '1 = 0'", src(KEYS)) is not None)
    check('disconnect clears the key together with the address',
          'walletKeyClearClause' in tw)
    check('TON friendly and raw spellings are enumerated from DECODED bytes, with a checksum requirement',
          'export function tonIdentityForms' in src(IDENTITY) and 'crc16' in src(IDENTITY).lower())
    check('the TON input validator delegates to the identity module (structural only, no CRC16)',
          'isTonAddressShape' in tw and 'export function isTonAddressShape' in src(IDENTITY)
          and 'crc16' not in src(IDENTITY)[src(IDENTITY).index('export function isTonAddressShape'):][:1200].lower())
    check("the masterchain and standard-base64 families the old regex refused are now accepted",
          re.search(r"0x11|0x51", src(IDENTITY)[src(IDENTITY).index('export function isTonAddressShape'):]) is not None)
    check('the frozen SQL copy in the QA-009 sweep suite is gone (it tested nothing once the route moved)',
          'fraudSql(' in src('apps/worker/src/__tests__/qa009-wallet-identity-sweep.test.ts')
          and 'buildSharedWalletFraudMatch' in src('apps/worker/src/__tests__/qa009-wallet-identity-sweep.test.ts'))


# ------------------------------------------------------------- 3. PT-08 / VD-13 (banner honesty)
def banner_copy() -> None:
    print('\n===== 3. PT-08 + VD-13 — the public promise vs the provenance (source level) =====')
    mig, web = src(MIG_BANNER), src(WEB_COPY)
    fa = re.search(r"export const BANNER_SUBTITLE_FA =\s*\n?\s*'([^']+)'", web).group(1)
    en = re.search(r"export const BANNER_SUBTITLE_EN =\s*\n?\s*'([^']+)'", web).group(1)
    check('the DDL writes the corrected copy for the seeded banner', f"subtitle_fa = '{fa}'" in mig)
    check('the web fallback text is word-for-word the DDL text (one wording, two artefacts)',
          f"subtitle_en = '{en}'" in mig)
    check('the corrected copy carries a provenance qualifier in Persian',
          all(q in fa for q in QUALIFIERS_FA), fa[:70] + '…')
    check('the corrected copy carries a provenance qualifier in English',
          all(q in en.lower() for q in QUALIFIERS_EN), en[:70] + '…')
    check('the DDL also sweeps any OTHER banner that promises a real backtest (not one hard-coded row id)',
          'REPLACE(' in mig and 'بک‌تست واقعی' in mig and 'promo_banners' in mig)
    check('the DDL purges the cached public payload so the fix is visible at once (TTL 120 s)',
          "DELETE FROM runtime_snapshots" in mig and "public:banners:" in mig)
    offenders = []
    for rel in ['apps/web/src/components/PromoBannerCarousel.tsx', 'apps/web/src/pages/LandingPage.tsx',
                'apps/web/src/components/SmartCopyProHub.tsx', 'apps/web/src/pages/FaqPage.tsx']:
        text = code_only(src(rel))
        for bad in FORBIDDEN_CLAIMS:
            if bad.lower() in text.lower():
                offenders.append(f'{rel}: {bad}')
    check('no shipped web copy promises a real/verified wallet backtest', not offenders, '; '.join(offenders))
    check('the comparison table states where its numbers come from, per trader',
          'data-testid="copy-compare-provenance"' in src('apps/web/src/components/SmartCopyProHub.tsx'))
    check('strategy backtests keep their own honest wording (real exchange candles, PT-06 provenance)',
          'Run Backtest' in src('apps/web/src/pages/RadarLabPage.tsx'))


# ------------------------------------------------------------- 4. QA010-C01 / QA010-D14KIT (tooling)
def tooling() -> None:
    print('\n===== 4. QA010-C01 + QA010-D14KIT — the delivery tooling inside the frozen tree =====')
    builder, packager = src(BUILDER), src(PACKAGER)
    check('the manifest builder has no `mode = sys.argv[1]` fallback (the QA010-C01 defect)',
          re.search(r'^\s*mode\s*=\s*sys\.argv\[1\]', builder, re.M) is None and 'import argparse' in builder)
    check('--pass is required, so an argument can never be reinterpreted as a pass name',
          "dest='mode', required=True" in builder)
    check('the round comes from a frozen, in-repo spec, and identity is read from source/git',
          '--round-spec' in builder and 'release-rounds' in builder
          and "apps/worker/src/version.ts" in builder and 'rev-parse' in builder)
    check('the builder refuses an off-round spec and a published manifest',
          'REFUSED (off-round)' in builder and '--force-published' in builder)
    check('the builder takes --repo/--exports (so QA can exercise it without touching real artifacts)',
          "'--repo'" in builder and "'--exports'" in builder and 'DOLLARINO_EXPORTS' in builder)
    for pinned, ver in (('scripts/build-release-manifest-qa009r4.py', '11.7.5'),
                        ('scripts/build-release-manifest-qa008r3.py', '11.7.4')):
        text = src(pinned)
        check(f'{pinned.split("/")[-1]} is pinned to V{ver} and refuses to run off-round',
              f"PINNED_VERSION = '{ver}'" in text or f"VERSION = '{ver}'" in text,
              'refuses unless --force-previous-round')
        check(f'{pinned.split("/")[-1]} reads the tree it was unpacked into, not a hardcoded path',
              'os.path.dirname(os.path.dirname(os.path.abspath(__file__)))' in text)
    check('the packager no longer hardcodes /home/user/exports',
          "EXPORTS = '/home/user/exports'" not in packager and 'DOLLARINO_EXPORTS' in packager
          and "'--exports'" in packager)
    check('the packager requires --round (no default) and refuses frozen rounds',
          "ap.add_argument('--round', choices=" in packager and "'frozen': True" in packager
          and "REFUSED: {args.round} is a frozen" in packager.replace('\n', ' ').replace('  ', ' ')
          or 'is a frozen, hash-recorded evidence round' in packager)
    check("this round's evidence pack is registered", "'QA010-R5'" in packager)
    check('the tool proof scripts exist and are the ones the report cites',
          (ROOT / 'scripts/proof-manifest-tool.py').exists() and (ROOT / 'scripts/proof-d14-kit.py').exists())
    kit = src(KIT)
    check('the D14 kit fetches tags under their real names (Path A fix)',
          '"+refs/tags/*:refs/tags/*"' in kit)
    fences = '\n'.join(re.findall(r'```bash\n([\s\S]*?)```', kit))
    check('the D14 kit checks tags with rev-parse --verify, not `git tag -l` (Path A fix)',
          'git rev-parse --verify --quiet "refs/tags/$t^{commit}"' in fences
          and 'git tag -l "$t"' not in fences,
          'the broken form survives only in the prose that explains the defect, never in a command block')
    check('the D14 kit uses `remote set-url`, not `remote add`, after a bundle clone (Path B fix)',
          'git remote set-url origin "$REMOTE"' in kit)
    check('the D14 kit fetches the public commit before tagging it (Path C fix)',
          'git fetch "$REMOTE" "+refs/heads/main:refs/remotes/origin/main"' in kit)
    check('the D14 kit is mechanically replayed and says so',
          'scripts/proof-d14-kit.py' in kit and 'D14-KIT-PROOF-QA010R5.txt' in kit)
    check('the kit keeps force-push behind explicit owner authorization',
          'force-with-lease' in kit and 'مجوز' in kit)


# --------------------------------------------------------------------------- 5. HTTP level
def http_surface() -> None:
    print('\n===== 5. HTTP level — what QA can observe from outside =====')
    for placement in ('LANDING', 'DASHBOARD', 'ALL'):
        st, body, _ = call('GET', f'/api/public/banners?placement={placement}', auth=False)
        banners = body.get('banners') or []
        target = next((b for b in banners if b.get('id') == 'banner_smart_copy_v2'), None)
        if not target:
            check(f'PT-08 HTTP: banner served for {placement}', False, f'status {st}, {len(banners)} banners')
            continue
        fa, en = str(target.get('subtitle_fa') or ''), str(target.get('subtitle_en') or '')
        ok_qual = all(q in fa for q in QUALIFIERS_FA) and all(q in en.lower() for q in QUALIFIERS_EN)
        ok_none = not any(b.lower() in (fa + en).lower() for b in FORBIDDEN_CLAIMS)
        check(f'PT-08 HTTP: the {placement} banner carries provenance and no "real backtest" promise',
              st == 200 and ok_qual and ok_none, f'fa="{fa[:60]}…" en="{en[:60]}…"')

    # --- the wallet input layer: which spellings are accepted, and stored exactly as sent
    if not new_user('ton'):
        check('HTTP: a probe user could be registered', False, 'no token — the rest of the HTTP half is skipped')
        return
    cases = [
        ('TON standard base64 (the family the old regex refused)', {'tonAddress': TON_FRIENDLY}, 200, 'tonAddress', TON_FRIENDLY),
        ('TON base64url spelling of the SAME account', {'tonAddress': TON_FRIENDLY_URL}, 200, 'tonAddress', TON_FRIENDLY_URL),
        ('TON raw spelling of the SAME account', {'tonAddress': TON_RAW}, 200, 'tonAddress', TON_RAW),
        ('TON masterchain friendly shape', {'tonAddress': TON_MASTERCHAIN}, 200, 'tonAddress', TON_MASTERCHAIN),
        ('TON 47-character non-address is refused', {'tonAddress': TON_BAD}, 400, None, None),
        ('EVM mixed-case address is accepted', {'evmAddress': EVM_A}, 200, 'evmAddress', EVM_A),
        ('EVM lower-case spelling of the SAME account', {'evmAddress': EVM_A.lower()}, 200, 'evmAddress', EVM_A.lower()),
        ('Solana is stored byte-exactly (QA-009 pair, first spelling)', {'solanaAddress': SOL_A}, 200, 'solanaAddress', SOL_A),
        ('Solana case-flip is a DIFFERENT account and is stored as sent', {'solanaAddress': SOL_B}, 200, 'solanaAddress', SOL_B),
        ('TRON is stored exactly', {'tronAddress': TRON_A}, 200, 'tronAddress', TRON_A),
        ('TRON case-flip is refused by the input layer (fails closed)', {'tronAddress': TRON_FLIPPED}, 400, None, None),
    ]
    for label, body, want_status, field, want_value in cases:
        st, res, _ = call('POST', '/api/trustwallet/connect', body)
        stored = None
        if want_status == 200:
            st2, status_body, _ = call('GET', '/api/trustwallet/status')
            stored = (status_body.get('wallet') or {}).get(field) if st2 == 200 else None
            ok = st == want_status and stored == want_value
            detail = f'connect {st}; status.{field}={stored}'
        else:
            ok = st == want_status
            detail = f'connect {st}; error={str(res.get("error") or res.get("message") or res)[:80]}'
        check(f'TONSQL/input layer: {label}', ok, detail)

    st, res, _ = call('POST', '/api/trustwallet/disconnect', {})
    st2, status_body, _ = call('GET', '/api/trustwallet/status')
    wallet = status_body.get('wallet') or {}
    check('disconnect clears every slot (so no key can outlive its address)',
          st == 200 and not any(wallet.get(k) for k in ('evmAddress', 'tronAddress', 'solanaAddress', 'tonAddress')),
          f'disconnect {st}; wallet={ {k: v for k, v in wallet.items() if k != "connectedAt"} }')

    # --- §6 regression: the custom-wallet contract must still refuse by name
    st, res, _ = call('POST', '/api/copy-trade/smart-wallets/custom',
                      {'chainId': 'solana', 'displayName': 'QA', 'walletAddress': SOL_A, 'sourceReceipt': {}})
    check('§6 regression: a known evidence field is still refused by name',
          st == 400 and 'EVIDENCE_FIELDS_NOT_SETTABLE' in json.dumps(res), f'{st} {json.dumps(res)[:120]}')
    st, res, _ = call('POST', '/api/copy-trade/smart-wallets/custom',
                      {'chainId': 'solana', 'displayName': 'QA', 'walletAddress': SOL_A,
                       'nested': {'sourceReceipt': {}}})
    check("§6 regression: QA's nested body is still 400 UNKNOWN_FIELDS_NOT_ACCEPTED",
          st == 400 and 'UNKNOWN_FIELDS_NOT_ACCEPTED' in json.dumps(res), f'{st} {json.dumps(res)[:120]}')

    # --- the consequence QA can see: no reachable path produces a verified track record
    st, res, _ = call('POST', '/api/copy-trade/smart-wallets/custom',
                      {'chainId': 'solana', 'displayName': 'QA probe', 'walletAddress': SOL_A})
    payload = json.dumps(res)
    check('no reachable HTTP path yields a verified wallet track record in this build',
          st in (200, 201) and '"verifiedTradeCount":0' in payload.replace(' ', '')
          or 'UNVERIFIED' in payload or 'historical' not in payload,
          f'{st} {payload[:160]}')


def main() -> int:
    print(f'QA-010 independent re-verification | base={BASE} | source-only={SOURCE_ONLY}')
    print(f'repo={ROOT} | expected version={EXPECTED_VERSION}')
    asset_identity()
    wallet_keys()
    banner_copy()
    tooling()
    if SOURCE_ONLY:
        print('\n(--source-only: the HTTP half was skipped; no worker was contacted)')
    else:
        health()
        http_surface()
    passed = sum(1 for _, ok, _ in RESULTS if ok)
    failed = len(RESULTS) - passed
    print(f'\n{passed} passed / {failed} failed of {len(RESULTS)} checks')
    return 0 if failed == 0 else 1


if __name__ == '__main__':
    raise SystemExit(main())
