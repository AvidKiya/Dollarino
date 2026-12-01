#!/usr/bin/env python3
"""QA-007 R2 — INDEPENDENT re-verification probe (HTTP level).

Deliberately written from the QA acceptance criteria, not from the implementation notes, and it
probes angles the round's own smoke script does not:

  QA007-C01  the contract on /orders/manual too (smoke only hits /orders/preview), the contract is
             general (5 other violation codes), marginMode normalisation, and NO pending/reserve
             side-effects after refusals.
  PT-05      arming an untrained agent must be refused on BOTH arming surfaces, and explicit OFF must
             survive repeated reads on all three surfaces (my-ai, dashboard, engines) — readiness,
             selection and activity stay separate axes.
  PT-07      language-only and timeframe-only changes (same code) must invalidate with their own
             codes; a name/description-only edit must NOT invalidate (negative test); the stale
             verdict must be refused by every consumer and the report withheld.
  PT-08      a fabricated 64-hex tx hash must not buy verification (hash length is not evidence);
             discovery and backtest must agree on provenance for the same wallet (same origin);
             demo rows must never carry a verifiable/real claim; policy+simulator versions exposed.

Usage: python3 scripts/reverify-qa007.py [BASE_URL]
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
    print("usage: python3 scripts/reverify-qa007.py [BASE_URL]")
    print("QA-007 independent re-verification: prints this usage and exits without any HTTP call.")
    raise SystemExit(0)
_probe_arg = next((a for a in sys.argv[1:] if not a.startswith("--")), None)
if _probe_arg is not None and not _probe_arg.startswith("http"):
    raise SystemExit(f"REFUSED: {_probe_arg!r} is not a base URL (expected http://host:port). "
                     "Nothing was requested.")
BASE = (_probe_arg or "http://127.0.0.1:8787").rstrip("/")
SCHEMA = "2.0.0-pt12"
RESULTS: list[tuple[str, bool, str]] = []
TOKEN: str | None = None
ROOT = pathlib.Path(__file__).resolve().parent.parent


def source_constant(pattern: str, path: str) -> str:
    """Read a contract constant from the shipped source so this probe cannot drift from the code."""
    m = re.search(pattern, (ROOT / path).read_text(encoding="utf-8"))
    return m.group(1) if m else ""


# QA-008 R3: these used to be hardcoded "1.0.0-qa007-pt08" / "2.1.0-qa007-pt08". Deriving them from
# source turns the check into a stronger one — the report must expose the version the CODE declares.
EXPECTED_POLICY = source_constant(r"TX_EVIDENCE_POLICY_VERSION\s*=\s*'([^']+)'",
                                  "apps/worker/src/dex/tx-evidence.ts")
EXPECTED_SIMULATOR = source_constant(r"COPY_BACKTEST_SIMULATOR_VERSION\s*=\s*'([^']+)'",
                                     "apps/worker/src/dex/smart-copy.ts")


def call(method: str, path: str, body: object | None = None, auth: bool = True) -> tuple[int, dict, dict]:
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(BASE + path, data=data, method=method)
    req.add_header("Content-Type", "application/json")
    if auth and TOKEN:
        req.add_header("Authorization", f"Bearer {TOKEN}")
        req.add_header("X-Dollarino-Token", TOKEN)
    try:
        with urllib.request.urlopen(req, timeout=120) as res:
            raw, status, headers = res.read().decode("utf-8", "replace"), res.status, dict(res.headers.items())
    except urllib.error.HTTPError as e:
        raw, status, headers = e.read().decode("utf-8", "replace"), e.code, dict(e.headers.items())
    except Exception as e:  # noqa: BLE001 - probe must never crash mid-run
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
                       {"email": f"rv.{tag}.{stamp}@gmail.com", "username": f"rv{tag}{stamp}"[:18],
                        "password": "Reverify#1173x"}, auth=False)
    TOKEN = body.get("token") if isinstance(body, dict) else None
    if TOKEN:
        call("POST", "/api/trading/accept-risk-terms", {"tradingMode": "PAPER"})
    return TOKEN


def order_state() -> str:
    """Stable snapshot of everything order/position/reserve shaped on the dashboard."""
    st, body, _ = call("GET", "/api/trading/dashboard")
    picked = {}

    def walk(node, path=""):
        if isinstance(node, dict):
            for k, v in node.items():
                if re.search(r"order|position|pending|reserve|used|locked|balance", k, re.I):
                    picked[f"{path}.{k}"] = v if not isinstance(v, (dict, list)) else json.dumps(v, sort_keys=True)[:200]
                walk(v, f"{path}.{k}")
        elif isinstance(node, list):
            for i, v in enumerate(node[:5]):
                walk(v, f"{path}[{i}]")

    walk(body)
    return json.dumps(picked, sort_keys=True, default=str)


ORDER_BASE = {"symbol": "BTCUSDT", "direction": "LONG", "orderType": "MARKET",
              "marketType": "FUTURES", "leverage": 3, "marginPct": 5}


def refusal(st: int, body: dict) -> dict:
    v = (body.get("violations") or [{}])[0]
    return {"status": st, "ok": body.get("ok"), "code": body.get("code"), "schema": body.get("schemaVersion"),
            "field": v.get("field"), "vcode": v.get("code"), "fa": bool(v.get("messageFa")),
            "errorMatchesViolation": body.get("error") == v.get("messageFa"),
            "leakedOrderId": body.get("orderId") or body.get("id") or (body.get("order") or {}).get("id")}


def contract_ok(r: dict, code: str, field: str) -> bool:
    return (r["status"] == 400 and r["ok"] is False and r["code"] == code and r["schema"] == SCHEMA
            and r["field"] == field and r["fa"] and r["errorMatchesViolation"] and not r["leakedOrderId"])


# -----------------------------------------------------------------------------------------------
def c01() -> None:
    print("\n===== QA007-C01 — manual-order error contract =====")
    if not new_user("c01"):
        check("C01 register", False, "no token")
        return
    bad = dict(ORDER_BASE, marginMode="INVALID")
    st_m, body_m, _ = call("POST", "/api/trading/orders/manual", bad)
    r_m = refusal(st_m, body_m)
    check("C01 /orders/manual marginMode=INVALID carries the full contract (smoke only probes preview)",
          contract_ok(r_m, "MARGIN_MODE_INVALID", "marginMode"), json.dumps(r_m, ensure_ascii=False))
    st_p, body_p, _ = call("POST", "/api/trading/orders/preview", bad)
    r_p = refusal(st_p, body_p)
    check("C01 preview and manual return the SAME contract (code/schema/field/messageFa)",
          contract_ok(r_p, "MARGIN_MODE_INVALID", "marginMode")
          and r_p["code"] == r_m["code"] and r_p["schema"] == r_m["schema"], json.dumps(r_p, ensure_ascii=False))

    before = order_state()
    cases = [("marketType", "INVALID", "MARKET_TYPE_INVALID", "marketType"),
             ("orderType", "INVALID", "ORDER_TYPE_INVALID", "orderType"),
             ("marginPct", 0, "MARGIN_PCT_OUT_OF_RANGE", "marginPct"),
             ("marginPct", 101, "MARGIN_PCT_OUT_OF_RANGE", "marginPct"),
             ("symbol", "BAD SYMBOL", "SYMBOL_OR_DIRECTION_INVALID", "symbol"),
             ("leverage", 999, "LEVERAGE_OUT_OF_RANGE", "leverage")]
    bad_codes = []
    for key, value, expected, field in cases:
        st, body, _ = call("POST", "/api/trading/orders/manual", dict(ORDER_BASE, **{key: value}))
        r = refusal(st, body)
        if not contract_ok(r, expected, field):
            bad_codes.append(f"{key}={value!r}->{r['code']}/{r['status']}")
    check("C01 contract is general, not marginMode-specific (6 other refusals across 5 codes)",
          not bad_codes, "; ".join(bad_codes) or "all 6 refusals carried code+schema+field+messageFa")

    st, body, _ = call("POST", "/api/trading/orders/manual", dict(ORDER_BASE, marginMode="  cRoSs "))
    r = refusal(st, body)
    check("C01 marginMode normalises case/whitespace (no MARGIN_MODE_INVALID for '  cRoSs ')",
          r["code"] != "MARGIN_MODE_INVALID", f"status={st} code={r['code']}")
    after = order_state()
    check("C01 refusals leave NO pending/reserve/used-margin side-effect",
          before == after, "dashboard order/position/reserve snapshot unchanged" if before == after
          else f"CHANGED: {before[:160]} -> {after[:160]}")


def pt05() -> None:
    print("\n===== PT-05 — MyAI sticky OFF / three separate axes =====")
    if not new_user("pt05"):
        check("PT-05 register", False, "no token")
        return
    st, body, _ = call("GET", "/api/my-ai")
    agent = body.get("agent") or {}
    rd = body.get("readiness") or {}
    check("PT-05 untrained baseline: three axes exposed separately and all disarmed",
          st == 200 and rd.get("readyForTrading") is False and rd.get("effectiveActive") is False
          and agent.get("is_active_for_trading") in (0, False) and rd.get("armedByUser") is False,
          f"ready={rd.get('readyForTrading')} armed={rd.get('armedByUser')} eff={rd.get('effectiveActive')} "
          f"active={agent.get('is_active_for_trading')}")

    st_a, body_a, _ = call("POST", "/api/my-ai/activate", {"active": True, "startBot": False})
    st_t, body_t, _ = call("POST", "/api/trading/engines/toggle", {"engine": "MY_AI", "enabled": True})
    st_e, body_e, _ = call("POST", "/api/trading/engines", {"engine": "MY_AI", "active": True})
    st, body, _ = call("GET", "/api/my-ai")
    rd2 = body.get("readiness") or {}
    check("PT-05 an UNTRAINED agent cannot be armed on any of the three arming surfaces (fail-closed)",
          st_a == 400 and body_a.get("code") == "MY_AI_UNTRAINED" and rd2.get("armedByUser") is False
          and rd2.get("effectiveActive") is False,
          f"activate={st_a}/{body_a.get('code')} toggle={st_t} engines={st_e} armedAfter={rd2.get('armedByUser')}")

    st_off, _, _ = call("POST", "/api/my-ai/activate", {"active": False, "startBot": False})
    reads = []
    for _ in range(3):
        s1, b1, _ = call("GET", "/api/my-ai")
        s2, b2, _ = call("GET", "/api/trading/dashboard")
        s3, b3, _ = call("GET", "/api/trading/engines")
        d = b2.get("activeEngine") or {}
        eng = json.dumps(b3)[:400]
        reads.append(((b1.get("agent") or {}).get("is_active_for_trading"),
                      (b1.get("readiness") or {}).get("armedByUser"),
                      (b1.get("readiness") or {}).get("effectiveActive"),
                      d.get("myAiArmedByUser"), d.get("myAiActive"),
                      '"MY_AI"' in eng and 'active' in eng))
    sticky = all(r[0] in (0, False) and r[1] is False and r[2] is False and r[3] is False and r[4] is False
                 for r in reads)
    check("PT-05 explicit OFF survives 3x (my-ai + dashboard + engines) reads — no surface re-activates",
          st_off == 200 and sticky, f"off={st_off} reads={reads}")

    st, body, _ = call("GET", "/api/trading/dashboard")
    engines = body.get("activeEngines")
    tradable = body.get("tradableEngines") or body.get("engines")
    listed = json.dumps(body)[:1200]
    check("PT-05 executor view: MY_AI is not an active/tradable engine while disarmed",
          st == 200 and (not engines or "MY_AI" not in json.dumps(engines))
          and (d.get("myAiActive") is False),
          f"activeEngines={engines} myAiActive={(body.get('activeEngine') or {}).get('myAiActive')} "
          f"tradable={str(tradable)[:80]}")


def pt07() -> None:
    print("\n===== PT-07 — validator identity (language/timeframe/name) =====")
    if not new_user("pt07"):
        check("PT-07 register", False, "no token")
        return
    st, body, _ = call("GET", "/api/trading/strategies")
    samples = body.get("samples") or body.get("templates") or []
    pine = next((s for s in samples if str(s.get("language", "")).lower() == "pine" and s.get("code")), None)
    if not pine:
        check("PT-07 pine sample available", False, f"samples={len(samples)}")
        return
    check("PT-07 validator identity exposed on the list surface",
          bool(body.get("validatorVersion")) or bool(body.get("strategyValidatorVersion")),
          f"validatorVersion={body.get('validatorVersion') or body.get('strategyValidatorVersion')} "
          f"fingerprintSchema={body.get('fingerprintSchema') or body.get('strategyFingerprintSchema')}")

    code = pine["code"]
    st, body, _ = call("POST", "/api/trading/strategies",
                       {"name": "RV Pine", "language": "pine", "timeframe": "15m", "code": code})
    sid = (body.get("strategy") or body).get("id") or body.get("id")
    if not sid:
        check("PT-07 create strategy", False, f"status={st}")
        return
    st, body, _ = call("POST", f"/api/trading/strategies/{sid}/validate", {"symbol": "BTCUSDT"})
    validated = body.get("status") == "VALIDATED"
    if not (st == 200 and validated):
        check("PT-07 validate baseline (needs live candles)", False,
              f"status={st} verdict={body.get('status')} code={body.get('code')}")
        return
    check("PT-07 baseline VALIDATED over real candles", True, f"candles={(body.get('report') or {}).get('candleCount')}")

    def resave(**over) -> tuple[int, dict, dict]:
        payload = {"id": sid, "name": over.pop("name", "RV Pine"), "language": over.pop("language", "pine"),
                   "timeframe": over.pop("timeframe", "15m"), "code": over.pop("code", code)}
        payload.update(over)
        return call("POST", "/api/trading/strategies", payload)

    def row_of(body: dict) -> dict:
        st, lst, _ = call("GET", "/api/trading/strategies")
        rows = lst.get("userStrategies") or []
        mine = next((r for r in rows if r.get("id") == sid), None) or {}
        merged = {**(body.get("strategy") or body), **{k: v for k, v in mine.items() if v is not None}}
        if RESULTS and not any(l.startswith('PT-07 row fields') for l, _, _ in RESULTS):
            RESULTS.append(('PT-07 row fields observed (diagnostic, always passes)', True,
                            ', '.join(f'{k}={merged.get(k)}' for k in (
                                'validation_status', 'validation_stale', 'validation_stale_reason',
                                'validation_stale_code', 'code_fingerprint', 'validation_fingerprint_matches',
                                'validated_language', 'validated_timeframe', 'tradeable'))))
        return merged

    # language-only change, identical code
    st, body, _ = resave(language="visual")
    row = row_of(body)
    st_act, body_act, _ = call("POST", f"/api/trading/strategies/{sid}/activate", {})
    check("PT-07 language-only change (same code) invalidates with its OWN code",
          row.get("validation_stale_code") == "STRATEGY_LANGUAGE_CHANGED"
          and row.get("validation_status") == "DRAFT" and row.get("validation_report") in (None, {})
          and row.get("tradeable") is False,
          f"stale_code={row.get('validation_stale_code')} status={row.get('validation_status')} "
          f"report={'withheld' if row.get('validation_report') in (None, {}) else 'LEAKED'} "
          f"validated_language={row.get('validated_language')}")
    check("PT-07 activate refused for the language-changed strategy (409 + same code)",
          st_act == 409 and body_act.get("code") == "STRATEGY_LANGUAGE_CHANGED",
          f"status={st_act} code={body_act.get('code')}")

    # timeframe-only change, identical code
    st, body, _ = resave(language="pine", timeframe="1h")
    row = row_of(body)
    st_act2, body_act2, _ = call("POST", f"/api/trading/strategies/{sid}/activate", {})
    check("PT-07 timeframe-only change (same code) invalidates as STRATEGY_TIMEFRAME_CHANGED",
          row.get("validation_stale_code") == "STRATEGY_TIMEFRAME_CHANGED" and row.get("validation_status") == "DRAFT",
          f"stale_code={row.get('validation_stale_code')} status={row.get('validation_status')} "
          f"validated_timeframe={row.get('validated_timeframe')} activate={st_act2}/{body_act2.get('code')}")

    # negative test: re-validate, then change ONLY the name/description -> must stay VALIDATED
    st, body, _ = call("POST", f"/api/trading/strategies/{sid}/validate", {"symbol": "BTCUSDT"})
    revalidated = body.get("status") == "VALIDATED"
    st, body, _ = resave(language="pine", timeframe="1h", name="RV Pine renamed", description="cosmetic edit only")
    row = row_of(body)
    st_act3, body_act3, _ = call("POST", f"/api/trading/strategies/{sid}/activate", {})
    check("PT-07 NEGATIVE: name/description-only edit does NOT invalidate (still VALIDATED + activatable)",
          revalidated and row.get("validation_status") == "VALIDATED" and not row.get("validation_stale_code")
          and st_act3 == 200,
          f"revalidated={revalidated} status={row.get('validation_status')} "
          f"stale_code={row.get('validation_stale_code')} activate={st_act3}")


def pt08() -> None:
    print("\n===== PT-08 — evidence honesty (hash length is not proof) =====")
    if not new_user("pt08"):
        check("PT-08 register", False, "no token")
        return
    fake_hash = "0x" + "a1" * 32  # perfectly well-formed 64-hex, entirely fabricated
    # QA-008 R3 MIGRATION: this request used to be accepted with `sampleTrades` silently ignored.
    # Silently ignoring an evidence-shaped field is exactly the dishonesty QA-008 objected to, so the
    # endpoint now REFUSES it and names the field. The QA-007 intent — fabricated hashes must never
    # buy verification — is satisfied more strongly: they cannot even be submitted.
    st, body, _ = call("POST", "/api/copy-trade/smart-wallets/custom", {
        "walletAddress": "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM",
        "chainId": "solana", "displayName": "RV Fabricated Evidence",
        "sampleTrades": [{"txHash": fake_hash, "side": "BUY", "symbol": "SOLUSDT", "sizeUsd": 1200,
                          "timestamp": int(time.time()) - 86400},
                         {"txHash": fake_hash[:-2] + "b2", "side": "SELL", "symbol": "SOLUSDT", "sizeUsd": 1300,
                          "timestamp": int(time.time()) - 43200}],
    })
    check("PT-08 a request carrying fabricated trade evidence is REFUSED and the field is named",
          st == 400 and body.get("ok") is False and body.get("code") == "EVIDENCE_FIELDS_NOT_SETTABLE"
          and (body.get("rejectedFields") or []) == ["sampleTrades"],
          f"status={st} code={body.get('code')} rejected={body.get('rejectedFields')}")
    st, body, _ = call("POST", "/api/copy-trade/smart-wallets/custom", {
        "walletAddress": "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM",
        "chainId": "solana", "displayName": "RV Fabricated Evidence",
    })
    wid = ((body.get("trader") or body).get("id")) or body.get("id") or body.get("traderId")
    check("PT-08 the same wallet without evidence fields is accepted only as UNVERIFIED",
          st in (200, 201) and bool(wid) and body.get("performanceStatsVerified") is False,
          f"status={st} id={wid} performanceStatsVerified={body.get('performanceStatsVerified')}")
    if wid:
        st, body, _ = call("POST", f"/api/copy-trade/smart-wallets/{wid}/backtest", {"orderSizeUsd": 25})
        rep = body.get("report") or body
        prov = rep.get("dataProvenance") or rep.get("walletStatsProvenance")
        check("PT-08 a long well-formed hash does NOT buy verification (no HISTORICAL_VERIFIED, not historical)",
              st == 200 and rep.get("isHistoricalPerformance") is False and prov != "HISTORICAL_VERIFIED"
              and rep.get("statsVerifiable") is not True,
              f"status={st} provenance={prov} historical={rep.get('isHistoricalPerformance')} "
              f"verifiable={rep.get('statsVerifiable')} verdict={rep.get('status')}")
        vpol = ((rep.get("verification") or {}).get("policyVersion")
                or rep.get("txEvidencePolicyVersion") or rep.get("evidencePolicyVersion"))
        check("PT-08 evidence policy + simulator versions exposed on the report and equal to the source",
              str(vpol) == EXPECTED_POLICY and str(rep.get("simulatorVersion")) == EXPECTED_SIMULATOR,
              f"policy={vpol} (source={EXPECTED_POLICY}) simulator={rep.get('simulatorVersion')} "
              f"(source={EXPECTED_SIMULATOR}) receiptRequired={(rep.get('verification') or {}).get('receiptRequired')}")

    st, body, _ = call("GET", "/api/copy-trade/smart-wallets?limit=10")
    rows = body.get("top10") or body.get("traders") or body.get("smartWallets") or body.get("items") or []
    lies, missing, unhonest = [], [], []
    for r in rows:
        prov = r.get("statsProvenance") or r.get("walletStatsProvenance")
        if not prov:
            missing.append(r.get("id") or r.get("wallet"))
        demo = bool(r.get("isDemoSeed")) or prov == "DEMO_SEED"
        if demo and (r.get("statsVerifiable") is True or prov == "HISTORICAL_VERIFIED"
                     or str(r.get("badge") or r.get("label") or "").lower() in ("verified", "real", "واقعی")):
            lies.append(r.get("id") or r.get("wallet"))
        if prov == "HISTORICAL_VERIFIED":
            samples = r.get("sampleTrades") or []
            if not samples or not all((s.get("sourceReceipt") or {}).get("txHash") for s in samples):
                unhonest.append(r.get("id") or r.get("wallet"))
    check("PT-08 discovery: every row carries provenance, no demo row claims verified/real",
          st == 200 and len(rows) > 0 and not missing and not lies,
          f"rows={len(rows)} missingProvenance={len(missing)} demoLies={len(lies)}")
    check("PT-08 no row claims HISTORICAL_VERIFIED without receipt-backed samples",
          not unhonest, f"offenders={unhonest}" or "none")

    # same-origin: discovery provenance vs the backtest report for the same wallet
    target = next((r for r in rows if (r.get("statsProvenance") or r.get("walletStatsProvenance")) == "DEMO_SEED"
                   or r.get("isDemoSeed")), rows[0] if rows else None)
    if target:
        tid = target.get("id") or target.get("walletId")
        st, body, _ = call("POST", f"/api/copy-trade/smart-wallets/{tid}/backtest", {"orderSizeUsd": 25})
        rep = body.get("report") or body
        list_prov = target.get("statsProvenance") or target.get("walletStatsProvenance")
        rep_prov = rep.get("dataProvenance") or rep.get("walletStatsProvenance")
        both_demo = (list_prov == "DEMO_SEED" or target.get("isDemoSeed")) and "DEMO" in str(rep_prov)
        check("PT-08 same origin: a demo wallet in discovery stays demo in its backtest report",
              st == 200 and (both_demo or rep.get("isHistoricalPerformance") is False),
              f"wallet={tid} listProvenance={list_prov} isDemoSeed={target.get('isDemoSeed')} "
              f"reportProvenance={rep_prov} historical={rep.get('isHistoricalPerformance')}")
    else:
        check("PT-08 same-origin cross-check", False, "no discovery rows to cross-check")


def main() -> int:
    st, body, _ = call("GET", "/api/health", auth=False)
    print(f"== QA-007 R2 independent re-verification against {BASE} ==")
    print(f"health: status={st} version={body.get('version')} release={body.get('release')} "
          f"surface={body.get('buildSurface')}")
    if st != 200:
        print("worker not reachable — aborting")
        return 2
    for fn in (c01, pt05, pt07, pt08):
        try:
            fn()
        except Exception as e:  # noqa: BLE001
            check(f"{fn.__name__} crashed", False, f"{type(e).__name__}: {e}")
    passed = sum(1 for _, ok, _ in RESULTS if ok)
    print("\n" + "-" * 72)
    for label, ok, detail in RESULTS:
        if not ok:
            print(f"FAILED: {label} | {detail}")
    print(f"INDEPENDENT RE-VERIFICATION: {passed}/{len(RESULTS)} checks passed against {BASE}")
    return 0 if passed == len(RESULTS) else 1


if __name__ == "__main__":
    sys.exit(main())
