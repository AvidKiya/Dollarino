#!/usr/bin/env python3
"""QA-009 — INDEPENDENT re-verification of QA009-D (wallet identity) and §6 (the HTTP contract).

Written from QA's own acceptance criteria for this round (handoff v1.10 §5–§6), not from the
implementation notes. Two kinds of evidence, because the two items are different in kind:

  HTTP level   the real Worker is probed over the network in PAPER mode. §6 is a public contract, so it
               is proved publicly: the seven known evidence fields must still be refused by name, and
               an UNKNOWN field (`nested: { sourceReceipt: {} }` — the exact body QA sent and got 200
               for) must now be refused too, with nothing persisted and no sample verified.

  SOURCE level QA009-D is an INTERNAL trust boundary: no receipt can reach the verifier over HTTP in
               this build, because the fetch -> normalize -> verify pipeline does not exist yet. So the
               identity rule is read out of the shipped source and asserted there, and the HTTP half
               asserts the consequence QA can see: no reachable path produces a verified track record.

Nothing here calls a chain, an RPC or an explorer. PAPER mode only, no LIVE trading, no real funds, no
on-chain read or write. QA-009 is not a LIVE authorization and this probe does not treat it as one.

Usage: python3 scripts/reverify-qa009.py [BASE_URL]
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

# QA010-C01 lesson applied to our own probes: a stray argument must never be reinterpreted as the
# base URL, and --help must not contact a worker or register a probe user.
if "--help" in sys.argv[1:] or "-h" in sys.argv[1:]:
    print("usage: python3 scripts/reverify-qa009.py [BASE_URL]")
    print("QA-009 independent re-verification: prints this usage and exits without any HTTP call.")
    raise SystemExit(0)
_probe_arg = next((a for a in sys.argv[1:] if not a.startswith("--")), None)
if _probe_arg is not None and not _probe_arg.startswith("http"):
    raise SystemExit(f"REFUSED: {_probe_arg!r} is not a base URL (expected http://host:port). "
                     "Nothing was requested.")
BASE = (_probe_arg or "http://127.0.0.1:8799").rstrip("/")
ROOT = pathlib.Path(__file__).resolve().parent.parent
RESULTS: list[tuple[str, bool, str]] = []
TOKEN: str | None = None

IDENTITY = "apps/worker/src/dex/chain-address-identity.ts"
EVIDENCE = "apps/worker/src/dex/tx-evidence.ts"
SMARTCOPY = "apps/worker/src/dex/smart-copy.ts"
ROUTE = "apps/worker/src/routes/copy-trade.ts"


def src(path: str) -> str:
    return (ROOT / path).read_text(encoding="utf-8")


def code_only(text: str) -> str:
    """The shipped source minus its comments: a fix may be DESCRIBED in a comment (including the old
    buggy line, quoted), which must not be mistaken for the code still doing it."""
    return "\n".join(
        line for line in text.split("\n")
        if not line.strip().startswith("//") and not line.strip().startswith("*")
    )


def source_constant(pattern: str, path: str) -> str:
    m = re.search(pattern, src(path))
    return m.group(1) if m else ""


EXPECTED_VERSION = source_constant(r"DOLLARINO_VERSION\s*=\s*'([^']+)'", "apps/worker/src/version.ts")
EXPECTED_POLICY = source_constant(r"TX_EVIDENCE_POLICY_VERSION\s*=\s*'([^']+)'", EVIDENCE)
EXPECTED_SIMULATOR = source_constant(r"COPY_BACKTEST_SIMULATOR_VERSION\s*=\s*'([^']+)'", SMARTCOPY)
ALLOWED_FIELDS = ["chainId", "displayName", "walletAddress"]
QA_SEVEN = ["sourceReceipt", "sourceTxHash", "recent_trades_json", "stats_provenance",
            "verified_tx_count", "roi_30d_pct", "sampleTrades"]
# QA's exact QA009-D pair: two VALID Solana addresses that differ only in the case of one letter.
QA_WALLET = "9CRPcFFuj8L8GqE796TE7vE8685Th8q2Rxf8dCXtDPV2"
QA_WALLET_FLIPPED = "9cRPcFFuj8L8GqE796TE7vE8685Th8q2Rxf8dCXtDPV2"
SWEPT_FILES = ["apps/worker/src/routes/subscriptions.ts", "apps/worker/src/services/treasury.ts",
               "apps/worker/src/services/server-fee.ts", "apps/worker/src/routes/trustwallet.ts"]


def call(method: str, path: str, body: object | None = None, auth: bool = True) -> tuple[int, dict, dict]:
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(BASE + path, data=data, method=method)
    req.add_header("Content-Type", "application/json")
    if auth and TOKEN:
        req.add_header("Authorization", f"Bearer {TOKEN}")
        req.add_header("X-Dollarino-Token", TOKEN)
    try:
        with urllib.request.urlopen(req, timeout=180) as res:
            raw, status, headers = res.read().decode("utf-8", "replace"), res.status, dict(res.headers.items())
    except urllib.error.HTTPError as e:
        raw, status, headers = e.read().decode("utf-8", "replace"), e.code, dict(e.headers.items())
    except Exception as e:  # noqa: BLE001 - a probe must never crash mid-run
        return 0, {"_error": f"{type(e).__name__}: {e}"}, {}
    try:
        parsed = json.loads(raw) if raw.strip() else {}
    except json.JSONDecodeError:
        parsed = {"_raw": raw[:300]}
    if not isinstance(parsed, dict):
        parsed = {"_value": parsed}
    return status, parsed, headers


def check(label: str, ok: bool, detail: str = "") -> bool:
    RESULTS.append((label, bool(ok), detail))
    print(f"{'PASS' if ok else 'FAIL'} | {label}" + (f" | {detail}" if detail else ""), flush=True)
    return bool(ok)


def new_user(tag: str) -> str | None:
    global TOKEN
    stamp = int(time.time() * 1000) % 100000000
    st, body, _ = call("POST", "/api/auth/register",
                       {"email": f"rv9.{tag}.{stamp}@gmail.com", "username": f"rv9{tag}{stamp}"[:18],
                        "password": "Reverify#1175x"}, auth=False)
    TOKEN = body.get("token") if isinstance(body, dict) else None
    if TOKEN:
        call("POST", "/api/trading/accept-risk-terms", {"tradingMode": "PAPER"})
    return TOKEN


# --------------------------------------------------------------------------- 0. release identity
def health() -> None:
    print("\n===== 0. release identity =====")
    st, body, _ = call("GET", "/api/health", auth=False)
    check("health: 200 and the served version is the one the source declares",
          st == 200 and body.get("version") == EXPECTED_VERSION,
          f"served={body.get('version')} source={EXPECTED_VERSION}")


# ------------------------------------------------------- 1. QA009-D in the shipped source
def identity_source() -> None:
    print("\n===== 1. QA009-D — wallet identity in the shipped source =====")
    ev, ident = src(EVIDENCE), src(IDENTITY)

    # The defect itself: `sameWallet()` lowercased both sides and every ownership check called it.
    ev_code = code_only(ev)
    check("tx-evidence.ts no longer contains the case-flattening sameWallet() comparison",
          not re.search(r"function sameWallet\b", ev_code)
          and not re.search(r"sameWallet\s*\(", ev_code),
          "the helper is gone from the code; ownership goes through the chain-aware identity module")
    check("tx-evidence.ts delegates wallet ownership to the chain-aware module",
          "chain-address-identity.js" in ev and "sameWalletOnChain" in ev)
    check("the new WALLET_MALFORMED code exists and has a Persian reason",
          "'WALLET_MALFORMED'" in ev and "WALLET_MALFORMED:" in ev)

    union = ev[ev.index("export type TxVerificationCode ="):]
    union = union[: union.index(";")]
    codes = sorted(set(re.findall(r"\|\s*'([A-Z_]+)'", union)))
    table = ev[ev.index("export const TX_VERIFICATION_REASON_FA"):]
    table = table[: table.index("\n};")]
    reasons = sorted(set(re.findall(r"^  ([A-Z_]+):", table, re.M)))
    check("the code union and the Persian reason table cover each other exactly",
          codes == reasons, f"codes={len(codes)} reasons={len(reasons)} diff={set(codes) ^ set(reasons)}")
    check("exactly 14 verification codes are published (13 + WALLET_MALFORMED)",
          len(codes) == 14, f"{len(codes)}: {', '.join(codes)}")

    # The recorded case/prefix/format matrix QA asked for.
    families = re.findall(r"family: '(\w+)',\n\s+canonicalNetworks", ident)
    check("a case/prefix/format rule is recorded for every supported family",
          sorted(families) == ["cosmos", "evm", "solana", "ton", "tron"], ", ".join(sorted(families)))
    # QA-010 migration: this slice used to run to EOF. §7 of the identity module (added in QA-010 for
    # QA009-ASSET) publishes a SECOND rules matrix — ASSET_IDENTITY_RULES — whose own caseFlipEffect rows
    # made the count exceed 5, so the check measured the file's growth instead of the wallet matrix.
    # Bounded to the wallet array; same intent, and the detail now prints a real number.
    rules_start = ident.index("export const WALLET_IDENTITY_RULES")
    rules_array = ident[rules_start:ident.index("\n];", rules_start)]
    flips = rules_array.count("caseFlipEffect: '")
    check("each rule records what a case flip does to that family",
          flips == 5 and flips == len(families), f"{flips} caseFlipEffect rows for {len(families)} families")
    check("Solana is recorded as case-SENSITIVE with a 32-byte address",
          re.search(r"family: 'solana'[\s\S]{0,400}?caseSensitive: true[\s\S]{0,200}?byteLengths: \[32\]", ident)
          is not None)
    check("the policy version moved with the contract",
          EXPECTED_POLICY == "1.2.0-qa009-d", EXPECTED_POLICY)

    # The same defect class outside the verifier.
    for rel in SWEPT_FILES:
        text = src(rel)
        offenders = [f"{i + 1}: {l.strip()[:110]}" for i, l in enumerate(text.split("\n"))
                     if not l.strip().startswith("//") and not l.strip().startswith("*")
                     and re.search(r"trust_wallet_(tron|solana|ton)|t\.to_address|tx\.(from|to)\b", l)
                     and "toLowerCase" in l]
        check(f"{rel.split('/')[-1]}: no case-flattened comparison on a case-sensitive address",
              not offenders, "; ".join(offenders))
    check("server-fee.ts keys the four wallet slots with their own network rules",
          "walletIdentityKeyForSlot" in src("apps/worker/src/services/server-fee.ts"))
    check("the TRON payment and deposit paths compare through sameWalletOnChain",
          "sameWalletOnChain('tron'" in src("apps/worker/src/routes/subscriptions.ts")
          and "sameWalletOnChain('tron'" in src("apps/worker/src/services/treasury.ts"))
    # QA-010 migration: the predicate moved OUT of the route into services/wallet-identity-keys.ts so that
    # one builder serves every caller and the SQL can also match the canonical key columns (QA009-TONSQL).
    # Asserting the old location would pin the old structure, so the same intent is asserted where the SQL
    # now lives — and the route is pinned to CALLING the builder instead of carrying its own copy.
    tw = src("apps/worker/src/routes/trustwallet.ts")
    keys = src("apps/worker/src/services/wallet-identity-keys.ts")
    check("the SQL fraud check only folds case on the EVM column",
          "LOWER(COALESCE(trust_wallet_tron" not in tw and "LOWER(COALESCE(trust_wallet_tron" not in keys
          and "LOWER(" in keys and "walletSlotMatchForms" in keys
          and re.search(r"LOWER\(\$\{WALLET_RAW_COLUMNS\.evm\}\) = \?", keys) is not None,
          "EVM folded, TRON/Solana/TON by exact text or enumerated spellings")
    check("the route calls the shipped predicate builder instead of carrying its own SQL copy",
          "buildSharedWalletFraudMatch" in tw and "OR COALESCE(trust_wallet_ton, '') = ?" not in tw,
          "QA-010: a verbatim SQL copy in a test or a route goes stale silently")
    sc = src(SMARTCOPY)
    sc_code = code_only(sc)
    check("curated-seed matching is chain-aware (no blanket lowercase on both sides)",
          "findCuratedSmartSeed" in sc_code
          and "s.wallet.toLowerCase() === row.wallet_address.toLowerCase()" not in sc_code
          and "CURATED_SMART_SEEDS.some((s) => s.wallet.toLowerCase()" not in sc_code)


# ------------------------------------------------------------- 2. §6 over real HTTP
def section6() -> str | None:
    """Returns the id of a cleanly added custom wallet, or None."""
    print("\n===== 2. §6 — the custom-wallet contract over HTTP =====")
    if not new_user("s6"):
        check("register a fresh PAPER user", False, "no token")
        return None

    for field in QA_SEVEN:
        st, body, _ = call("POST", "/api/copy-trade/smart-wallets/custom",
                           {"walletAddress": QA_WALLET, "chainId": "solana", field: "anything"})
        named = field in (body.get("rejectedFields") or [])
        check(f"§6: `{field}` is refused by name (QA's original finding still holds)",
              st == 400 and body.get("code") == "EVIDENCE_FIELDS_NOT_SETTABLE" and named,
              f"status={st} code={body.get('code')} rejected={body.get('rejectedFields')}")

    # The exact body QA sent and got 200 for.
    st, body, _ = call("POST", "/api/copy-trade/smart-wallets/custom",
                       {"walletAddress": QA_WALLET, "chainId": "solana", "nested": {"sourceReceipt": {}}})
    check("§6 NEW: `nested: { sourceReceipt: {} }` is now REFUSED, not answered with 200",
          st == 400 and body.get("code") == "UNKNOWN_FIELDS_NOT_ACCEPTED"
          and (body.get("unknownFields") or []) == ["nested"],
          f"status={st} code={body.get('code')} unknown={body.get('unknownFields')}")
    check("§6: the refusal states the allowlist it enforces",
          sorted(body.get("allowedFields") or []) == ALLOWED_FIELDS and "nested" in (body.get("error") or ""),
          f"allowed={body.get('allowedFields')}")

    st, body, _ = call("POST", "/api/copy-trade/smart-wallets/custom",
                       {"walletAddress": QA_WALLET, "chainId": "solana", "zebra": 1, "deep": {"a": [1, 2]}})
    check("§6: several unknown fields are all named, sorted",
          st == 400 and (body.get("unknownFields") or []) == ["deep", "zebra"],
          f"unknown={body.get('unknownFields')}")

    st, body, _ = call("GET", "/api/copy-trade/smart-wallets")
    custom = body.get("customWallets") or []
    check("§6: nothing was persisted by any refused attempt", st == 200 and len(custom) == 0,
          f"customWallets={len(custom)}")

    st, body, _ = call("POST", "/api/copy-trade/smart-wallets/custom",
                       {"walletAddress": QA_WALLET, "chainId": "solana", "displayName": "QA-009 probe"})
    trader = (body.get("trader") or {}) if isinstance(body, dict) else {}
    check("§6 positive control: the three allowed fields are still accepted",
          st == 200 and body.get("ok") is True and bool(trader.get("id")),
          f"status={st} id={trader.get('id')}")
    check("§6: the response itself claims no verification",
          body.get("performanceStatsVerified") is False and body.get("statsProvenance") == "USER_CUSTOM_UNVERIFIED",
          f"provenance={body.get('statsProvenance')}")

    st, body, _ = call("GET", "/api/copy-trade/smart-wallets")
    rows = [r for r in (body.get("customWallets") or []) if r.get("id") == trader.get("id")]
    row = rows[0] if rows else {}
    check("§6 follow-up (QA's 8/8): the stored row is unverified by construction",
          st == 200 and row.get("stats_provenance") == "USER_CUSTOM_UNVERIFIED"
          and int(row.get("verified_tx_count") or 0) == 0 and row.get("statsVerifiable") is False,
          f"provenance={row.get('stats_provenance')} verified_tx={row.get('verified_tx_count')} "
          f"statsVerifiable={row.get('statsVerifiable')}")
    samples = row.get("sampleTrades") or []
    if not samples:
        raw = row.get("recent_trades_json")
        samples = json.loads(raw) if isinstance(raw, str) and raw.strip() else []
    check("§6 follow-up: synthesised samples exist and NONE carries a receipt or a verified flag",
          len(samples) > 0 and all(not s.get("sourceReceipt") and not s.get("verified") for s in samples),
          f"samples={len(samples)}")
    return trader.get("id")


# ---------------------------------------------------- 3. the consequence QA can see over HTTP
def report_level(wallet_id: str | None) -> None:
    print("\n===== 3. no reachable path produces a verified track record =====")
    if not wallet_id:
        check("report level", False, "no custom wallet id")
        return
    st, body, _ = call("POST", f"/api/copy-trade/smart-wallets/{wallet_id}/backtest", {"orderSizeUsd": 25})
    rep = body.get("report") or {}
    verification = rep.get("verification") or {}
    samples = rep.get("samples") or []
    check("report: status/provenance/history stay unverified for a wallet added over HTTP",
          st == 200 and rep.get("status") == "OK_UNVERIFIED"
          and rep.get("isHistoricalPerformance") is False
          and rep.get("dataProvenance") == "DEMO_SYNTHETIC"
          and rep.get("historySource") == "UNVERIFIED_MODEL"
          and rep.get("walletStatsVerifiable") is False
          and int(rep.get("verifiedTradeCount") or 0) == 0,
          f"status={rep.get('status')} provenance={rep.get('dataProvenance')} "
          f"history={rep.get('historySource')} verified={rep.get('verifiedTradeCount')}")
    check("report: it prints the policy/simulator versions the source declares",
          verification.get("policyVersion") == EXPECTED_POLICY
          and rep.get("simulatorVersion") == EXPECTED_SIMULATOR
          and verification.get("receiptRequired") is True,
          f"policy={verification.get('policyVersion')} simulator={rep.get('simulatorVersion')}")
    reasons = verification.get("codeReasonsFa") or {}
    check("report: every sample is judged NO_SOURCE_TX with a real Persian sentence",
          len(samples) > 0 and bool(reasons.get("NO_SOURCE_TX"))
          and all(s.get("verificationCode") == "NO_SOURCE_TX" for s in samples),
          f"samples={len(samples)} reasons={list(reasons)[:4]}")
    # QA009-D's user-visible half: the new code is published with a reason, even though no public path
    # can trigger it yet (there is no pipeline that could hand a receipt to the verifier).
    check("report: the reason table it ships includes the new WALLET_MALFORMED code",
          "WALLET_MALFORMED:" in src(EVIDENCE) and "WALLET_MALFORMED" in src(EVIDENCE))
    # QA009-D boundary honesty: the pair QA used cannot be injected anywhere public, because no
    # public endpoint accepts a receipt at all. This is the precondition, not a proven exploit.
    st, body, _ = call("POST", "/api/copy-trade/smart-wallets/custom",
                       {"walletAddress": QA_WALLET, "chainId": "solana",
                        "sourceReceipt": {"wallet": QA_WALLET_FLIPPED}})
    check("QA009-D boundary honesty: QA's case-flipped receipt cannot be injected over HTTP",
          st == 400 and body.get("code") == "EVIDENCE_FIELDS_NOT_SETTABLE"
          and "sourceReceipt" in (body.get("rejectedFields") or []),
          f"status={st} code={body.get('code')}")


def main() -> int:
    print(f"== QA-009 independent re-verification against {BASE} ==")
    print("PAPER mode only: no chain call, no RPC, no LIVE trading, no real funds.")
    health()
    identity_source()
    wid = section6()
    report_level(wid)
    passed = sum(1 for _, ok, _ in RESULTS if ok)
    print("\n" + "-" * 76)
    for label, ok, detail in RESULTS:
        if not ok:
            print(f"FAILED: {label} | {detail}")
    print(f"QA-009 RE-VERIFICATION: {passed}/{len(RESULTS)} checks passed against {BASE}")
    print(f"policy={EXPECTED_POLICY} simulator={EXPECTED_SIMULATOR} version={EXPECTED_VERSION}")
    return 0 if passed == len(RESULTS) else 1


if __name__ == "__main__":
    sys.exit(main())
