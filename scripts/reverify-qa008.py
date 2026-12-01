#!/usr/bin/env python3
"""QA-008 / PT-08 — INDEPENDENT HTTP re-verification of the three evidence roots.

Written from the QA-008 acceptance criteria, not from the implementation notes. It probes the live
Worker over HTTP (PAPER mode only — no LIVE trading, no chain calls, no real funds) and answers the
question QA left open: **is the evidence contract reachable at all, and can anything forge it?**

  reachability  `POST /api/copy-trade/smart-wallets/custom` may carry ONLY walletAddress / chainId /
                displayName. A fabricated `sourceReceipt`, `sourceTxHash`, `recent_trades_json`,
                `stats_provenance` or performance stat must be REFUSED with 400 and the offending
                field NAMED — silently ignoring it would let a caller believe evidence is accepted.
  root A        network identity, not chain family: the report must never claim a verified history
                for a wallet whose samples carry no receipt at all, and the policy version it prints
                must be the one the shipped source declares.
  root B        a cost nobody supplied must not become a zero cost: an empty/null/false gas fee falls
                back to the documented default, while an explicit numeric 0 is honoured.
  root C        every synthesised sample is judged NO_SOURCE_TX — a well-formed hash string alone
                never buys verification, and no public path can attach one.
  agreement     the wallet list (API), the backtest report (UI) and the per-sample verdict must say
                the same thing about the same wallet.

Nothing here is expected to be VERIFIED. That is the point: until a real verification pipeline
exists, every reachable path stays unverified, and this probe proves it end to end.

Usage: python3 scripts/reverify-qa008.py [BASE_URL]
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
    print("usage: python3 scripts/reverify-qa008.py [BASE_URL]")
    print("QA-008 independent re-verification: prints this usage and exits without any HTTP call.")
    raise SystemExit(0)
_probe_arg = next((a for a in sys.argv[1:] if not a.startswith("--")), None)
if _probe_arg is not None and not _probe_arg.startswith("http"):
    raise SystemExit(f"REFUSED: {_probe_arg!r} is not a base URL (expected http://host:port). "
                     "Nothing was requested.")
BASE = (_probe_arg or "http://127.0.0.1:8787").rstrip("/")
ROOT = pathlib.Path(__file__).resolve().parent.parent
RESULTS: list[tuple[str, bool, str]] = []
TOKEN: str | None = None


def source_constant(pattern: str, path: str = "apps/worker/src/dex/tx-evidence.ts") -> str:
    """Read a contract constant from the SHIPPED SOURCE so the probe cannot drift from the code."""
    text = (ROOT / path).read_text(encoding="utf-8")
    m = re.search(pattern, text)
    return m.group(1) if m else ""


EXPECTED_POLICY = source_constant(r"TX_EVIDENCE_POLICY_VERSION\s*=\s*'([^']+)'")
EXPECTED_SIMULATOR = source_constant(
    r"COPY_BACKTEST_SIMULATOR_VERSION\s*=\s*'([^']+)'", "apps/worker/src/dex/smart-copy.ts"
)
EXPECTED_VERSION = source_constant(r"DOLLARINO_VERSION\s*=\s*'([^']+)'", "apps/worker/src/version.ts")
ALLOWED_FIELDS = ["chainId", "displayName", "walletAddress"]

# A receipt that would satisfy every structural rule — chain, wallet, block, time, fee, both legs.
# If any public path accepted this, a track record could be bought with one POST.
FABRICATED_RECEIPT = {
    "chainId": "ethereum",
    "wallet": "0x" + "ab" * 20,
    "blockRef": 21_000_000,
    "status": "CONFIRMED",
    "timestamp": "2026-11-18T00:00:00Z",
    "feeUsd": 0.25,
    "fills": [
        {"side": "BUY", "priceUsd": 1, "amountUsd": 100},
        {"side": "SELL", "priceUsd": 1.08, "amountUsd": 108},
    ],
    "verifier": "qa008-probe",
    "verifiedAt": "2026-11-18T00:05:00Z",
}
# A Solana transaction id that is a REAL 64-byte Ed25519-shaped signature (88 base58 chars).
REAL_SOL_SIGNATURE = (
    "2GUwupKVab3jcuEso9JdQd9TgKCGzKABi4ZDgPBEjHF85BQM5hd9qFtj5v9xAet5T9csuJycQom7Gc5kdBDuPKzw"
)
# A 32-byte ACCOUNT address — valid base58, wrong type for a transaction id.
SOL_ADDRESS = "2ZddFsZ6b7bQwWZy81svR5WsAZtCJd1wzSksiWXXQDtK"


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
                       {"email": f"rv8.{tag}.{stamp}@gmail.com", "username": f"rv8{tag}{stamp}"[:18],
                        "password": "Reverify#1174x"}, auth=False)
    TOKEN = body.get("token") if isinstance(body, dict) else None
    if TOKEN:
        call("POST", "/api/trading/accept-risk-terms", {"tradingMode": "PAPER"})
    return TOKEN


def health() -> None:
    print("\n===== 0. release identity =====")
    st, body, _ = call("GET", "/api/health", auth=False)
    check("health: 200 and the served version is the one the source declares",
          st == 200 and body.get("version") == EXPECTED_VERSION,
          f"status={st} served={body.get('version')} source={EXPECTED_VERSION} release={body.get('release')}")
    check("probe expectations were read from source, not hardcoded",
          bool(EXPECTED_POLICY) and bool(EXPECTED_SIMULATOR),
          f"policy={EXPECTED_POLICY} simulator={EXPECTED_SIMULATOR}")


def reachability() -> str | None:
    """Returns the id of a cleanly added custom wallet, or None."""
    print("\n===== 1. reachability — can anything forge evidence over HTTP? =====")
    if not new_user("pt08"):
        check("register a fresh PAPER user", False, "no token")
        return None
    wallet = "0x" + "cd" * 20

    attempts: list[tuple[str, dict]] = [
        ("a complete fabricated sourceReceipt", {"sourceReceipt": FABRICATED_RECEIPT}),
        ("a real-shaped 64-byte Solana signature as sourceTxHash", {"sourceTxHash": REAL_SOL_SIGNATURE}),
        ("a receipt-carrying recent_trades_json", {"recent_trades_json": json.dumps(
            [{"symbol": "QA", "chainId": "ethereum", "sourceTxHash": "0x" + "ab" * 32,
              "sourceReceipt": FABRICATED_RECEIPT}])}),
        ("a HISTORICAL_VERIFIED stats_provenance stamp", {"stats_provenance": "HISTORICAL_VERIFIED"}),
        ("performance stats (roi_30d_pct / win_rate)", {"roi_30d_pct": 214.4, "win_rate": 74.2}),
        ("verified_tx_count", {"verified_tx_count": 9}),
        ("camelCase verifiedTxCount", {"verifiedTxCount": 9}),
        ("mixed-case SourceReceipt", {"SourceReceipt": FABRICATED_RECEIPT}),
        ("fills only", {"fills": FABRICATED_RECEIPT["fills"]}),
    ]
    refused = 0
    for label, extra in attempts:
        st, body, _ = call("POST", "/api/copy-trade/smart-wallets/custom",
                           {"walletAddress": wallet, "chainId": "ethereum", "displayName": "QA-008 probe", **extra})
        named = sorted(body.get("rejectedFields") or [])
        expected = sorted(k for k in extra)
        ok = (st == 400 and body.get("ok") is False
              and body.get("code") == "EVIDENCE_FIELDS_NOT_SETTABLE"
              and named == expected
              and sorted(body.get("allowedFields") or []) == ALLOWED_FIELDS
              and bool(body.get("error")))
        refused += 1 if ok else 0
        check(f"custom wallet refuses {label}", ok,
              f"status={st} code={body.get('code')} rejected={named} allowed={body.get('allowedFields')}")

    # Nothing may have been stored by the refused attempts.
    st, body, _ = call("GET", "/api/copy-trade/smart-wallets")
    custom = body.get("customWallets") or []
    check("no wallet was stored by any refused attempt", st == 200 and len(custom) == 0,
          f"status={st} customWallets={len(custom)}")

    # A clean add must still work, and must arrive unverified.
    st, body, _ = call("POST", "/api/copy-trade/smart-wallets/custom",
                       {"walletAddress": wallet, "chainId": "ethereum", "displayName": "QA-008 clean"})
    wid = ((body.get("trader") or {}).get("id")) or body.get("traderId") or body.get("id")
    check("a clean custom wallet (3 allowed fields) is still accepted",
          st in (200, 201) and bool(wid) and body.get("performanceStatsVerified") is False,
          f"status={st} id={wid} performanceStatsVerified={body.get('performanceStatsVerified')}")

    st, body, _ = call("GET", "/api/copy-trade/smart-wallets")
    rows = [r for r in (body.get("customWallets") or []) if r.get("id") == wid]
    row = rows[0] if rows else {}
    # The row carries its samples as a JSON string in `recent_trades_json`; parse it so this check is
    # about the ACTUAL stored samples rather than passing vacuously on a missing key.
    try:
        samples = json.loads(row.get("recent_trades_json") or "[]")
    except json.JSONDecodeError:
        samples = []
    if not isinstance(samples, list):
        samples = []
    with_evidence = [s for s in samples if isinstance(s, dict) and (s.get("sourceTxHash") or s.get("sourceReceipt"))]
    check("the stored row is unverified by construction (USER_CUSTOM_UNVERIFIED, 0 verified tx)",
          row.get("statsProvenance") == "USER_CUSTOM_UNVERIFIED" and row.get("statsVerifiable") is False
          and int(row.get("verified_tx_count") or row.get("verifiedTxCount") or 0) == 0,
          f"provenance={row.get('statsProvenance')} verifiable={row.get('statsVerifiable')} "
          f"verifiedTx={row.get('verified_tx_count')}")
    check("synthesised samples exist AND none carries a tx hash or a receipt",
          len(samples) > 0 and not with_evidence,
          f"samples={len(samples)} withEvidence={len(with_evidence)}")
    return wid if isinstance(wid, str) else None


def report_level(wallet_id: str | None) -> None:
    print("\n===== 2. roots A/B/C as the API and the UI see them =====")
    if not wallet_id:
        check("backtest report level", False, "no custom wallet id")
        return
    st, body, _ = call("POST", f"/api/copy-trade/smart-wallets/{wallet_id}/backtest", {"orderSizeUsd": 25})
    rep = body.get("report") or {}
    ver = rep.get("verification") or {}
    samples = rep.get("samples") or []
    check("report: no verified history can be claimed through the reachable path",
          st == 200 and rep.get("status") != "OK_VERIFIED"
          and rep.get("isHistoricalPerformance") is False
          and rep.get("dataProvenance") == "DEMO_SYNTHETIC"
          and rep.get("historySource") == "UNVERIFIED_MODEL"
          and rep.get("walletStatsVerifiable") is False
          and rep.get("verifiedTradeCount") == 0,
          f"status={st} verdict={rep.get('status')} historical={rep.get('isHistoricalPerformance')} "
          f"data={rep.get('dataProvenance')} history={rep.get('historySource')} "
          f"verifiable={rep.get('walletStatsVerifiable')} verified={rep.get('verifiedTradeCount')}")
    check("report: the policy/simulator versions it prints are the ones the source declares",
          ver.get("policyVersion") == EXPECTED_POLICY and rep.get("simulatorVersion") == EXPECTED_SIMULATOR
          and ver.get("receiptRequired") is True,
          f"policy={ver.get('policyVersion')} simulator={rep.get('simulatorVersion')} "
          f"receiptRequired={ver.get('receiptRequired')}")
    codes = {s.get("verificationCode") for s in samples}
    check("report: every sample is judged NO_SOURCE_TX (root C — a hash alone is never evidence)",
          len(samples) > 0 and codes == {"NO_SOURCE_TX"},
          f"samples={len(samples)} codes={sorted(str(c) for c in codes)}")
    check("report: the user-facing reason is a real Persian sentence, not a bare enum",
          bool(ver.get("reasonFa")) and not re.search(r"[A-Z_]{6,}", str(ver.get("reasonFa"))),
          f"reasonFa={str(ver.get('reasonFa'))[:90]}")

    # Root B over HTTP: junk cost inputs must not become zero costs.
    st, junk, _ = call("POST", f"/api/copy-trade/smart-wallets/{wallet_id}/backtest",
                       {"gasFeeUsd": "", "slippagePct": None, "swapFeePct": False, "orderSizeUsd": "abc",
                        "tp1Pct": ""})
    jcosts = (junk.get("report") or {}).get("costs") or {}
    st2, clean, _ = call("POST", f"/api/copy-trade/smart-wallets/{wallet_id}/backtest", {"orderSizeUsd": 25})
    ccosts = (clean.get("report") or {}).get("costs") or {}
    check("root B over HTTP: junk cost fields fall back to the documented defaults, never to 0",
          st == 200 and jcosts.get("gasFeeUsd") == ccosts.get("gasFeeUsd") == 0.25
          and jcosts.get("slippagePct") == ccosts.get("slippagePct") == 1.0
          and jcosts.get("swapFeePct") == ccosts.get("swapFeePct") == 0.3
          and jcosts.get("roundTripCostPct") == 2.6,
          f"junk={jcosts} clean={ccosts}")
    st3, zero, _ = call("POST", f"/api/copy-trade/smart-wallets/{wallet_id}/backtest",
                        {"gasFeeUsd": 0, "slippagePct": 0, "swapFeePct": 0})
    zcosts = (zero.get("report") or {}).get("costs") or {}
    check("root B positive control: an explicit numeric 0 cost is honoured, not overridden",
          st3 == 200 and zcosts.get("gasFeeUsd") == 0 and zcosts.get("roundTripCostPct") == 0,
          f"zero={zcosts}")

    # Agreement between the list row (API) and the report (UI).
    st, body, _ = call("GET", "/api/copy-trade/smart-wallets")
    row = next((r for r in (body.get("customWallets") or []) if r.get("id") == wallet_id), {})
    check("API list row and backtest report agree about the same wallet",
          row.get("statsVerifiable") == rep.get("walletStatsVerifiable") is False
          and int(row.get("verified_tx_count") or 0) == rep.get("verifiedTradeCount") == 0,
          f"list(verifiable={row.get('statsVerifiable')}, verifiedTx={row.get('verified_tx_count')}) "
          f"report(verifiable={rep.get('walletStatsVerifiable')}, verified={rep.get('verifiedTradeCount')})")


def discovery() -> None:
    print("\n===== 3. discovery rows — no unearned verification anywhere in the list =====")
    st, body, _ = call("GET", "/api/copy-trade/smart-wallets")
    rows = body.get("top10") or []
    if st != 200 or not rows:
        check("discovery rows are reachable", False, f"status={st} rows={len(rows)}")
        return
    lies, unearned, missing = [], [], []
    for r in rows:
        prov = r.get("statsProvenance") or r.get("walletStatsProvenance")
        rid = r.get("id") or r.get("wallet_address")
        if not prov:
            missing.append(rid)
        demo = bool(r.get("isDemoSeed")) or prov == "DEMO_SEED"
        if demo and (r.get("statsVerifiable") is True or prov == "HISTORICAL_VERIFIED"):
            lies.append(rid)
        if prov == "HISTORICAL_VERIFIED":
            try:
                samples = json.loads(r.get("recent_trades_json") or "[]")
            except json.JSONDecodeError:
                samples = []
            if not samples or not all(isinstance(s, dict) and (s.get("sourceReceipt") or {}).get("chainId")
                                      for s in samples):
                unearned.append(rid)
    check("every discovery row carries an explicit provenance", not missing, f"missing={missing}" or "none")
    check("no demo/seed row claims verified or HISTORICAL_VERIFIED", not lies, f"offenders={lies}" or "none")
    check("no row claims HISTORICAL_VERIFIED without receipt-backed samples", not unearned,
          f"offenders={unearned}" or "none")
    check("discovery exposes rows (the probe is not passing on an empty list)", len(rows) > 0,
          f"rows={len(rows)}")


def main() -> int:
    print(f"== QA-008 / PT-08 independent HTTP re-verification against {BASE} ==")
    health()
    wid = reachability()
    report_level(wid)
    discovery()
    passed = sum(1 for _, ok, _ in RESULTS if ok)
    print("\n" + "-" * 76)
    for label, ok, detail in RESULTS:
        if not ok:
            print(f"FAILED: {label} | {detail}")
    print(f"QA-008 RE-VERIFICATION: {passed}/{len(RESULTS)} checks passed against {BASE}")
    print(f"policy={EXPECTED_POLICY} simulator={EXPECTED_SIMULATOR} version={EXPECTED_VERSION}")
    return 0 if passed == len(RESULTS) else 1


if __name__ == "__main__":
    sys.exit(main())
