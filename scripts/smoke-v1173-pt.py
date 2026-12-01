#!/usr/bin/env python3
"""Live HTTP smoke for release V11.7.3 (Pro-Trader data-honesty work PT-01..PT-13).

Runs against a local `wrangler dev --local` Worker (default http://127.0.0.1:8787)
with all 60 D1 migrations applied from scratch. Every check asserts the *contract*
that the PT fixes introduced, not just a 200 status:

  PT-05  My AI readiness invariant + blocked engine toggle (400, machine-readable)
  PT-06  candle provenance / repair report on GET /market/klines + timeframe allow-list
  PT-07  custom-strategy validation lifecycle (DRAFT -> VALIDATED -> stale on edit -> 409)
  PT-08/09 copy backtest provenance (unverified wallet => never "historical performance")
  PT-12  order geometry refusal carrying code + per-field violations + schemaVersion
  PT-13  sniper config strictness (422 + fieldErrors, no silent clamping)

Usage:  python3 scripts/smoke-v1173-pt.py [BASE_URL]
Exit code 0 only when every check passed.
"""
from __future__ import annotations

import json
import pathlib
import re
import sys
import time
import urllib.error
import urllib.request

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8787").rstrip("/")
# QA-008 R3: the release version used to be pinned to "11.7.3" here, which silently turns this whole
# smoke into a false FAIL on the next bump. It is now read from the shipped source, so the filename
# stays a historical label while the check stays correct for every release.
_ROOT = pathlib.Path(__file__).resolve().parent.parent
_m = re.search(r"DOLLARINO_VERSION\s*=\s*'([^']+)'",
               (_ROOT / "apps/worker/src/version.ts").read_text(encoding="utf-8"))
RELEASE_VERSION = _m.group(1) if _m else ""
ORDER_SCHEMA_VERSION = "2.0.0-pt12"

RESULTS: list[tuple[str, bool, str]] = []
TOKEN: str | None = None


def call(method: str, path: str, body: object | None = None, auth: bool = True) -> tuple[int, dict, dict]:
    """Returns (status, json_body, headers). Never raises on HTTP errors."""
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(BASE + path, data=data, method=method)
    req.add_header("Content-Type", "application/json")
    if auth and TOKEN:
        req.add_header("Authorization", f"Bearer {TOKEN}")
        req.add_header("X-Dollarino-Token", TOKEN)
    try:
        with urllib.request.urlopen(req, timeout=90) as res:
            raw = res.read().decode("utf-8", "replace")
            status, headers = res.status, dict(res.headers.items())
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8", "replace")
        status, headers = e.code, dict(e.headers.items())
    try:
        parsed = json.loads(raw) if raw.strip() else {}
    except json.JSONDecodeError:
        parsed = {"_raw": raw[:400]}
    if not isinstance(parsed, dict):
        parsed = {"_value": parsed}
    return status, parsed, headers


def check(label: str, ok: bool, detail: str = "") -> bool:
    RESULTS.append((label, bool(ok), detail))
    print(f"{'PASS' if ok else 'FAIL'} | {label}" + (f" | {detail}" if detail else ""))
    return bool(ok)


def main() -> int:
    global TOKEN

    # ---------------------------------------------------------------- health / version
    st, body, _ = call("GET", "/api/health", auth=False)
    check("health: 200 + release version", st == 200 and body.get("version") == RELEASE_VERSION,
          f"status={st} version={body.get('version')}")

    st, body, _ = call("GET", "/api/definitely-not-a-route", auth=False)
    check("unknown API route: 404 discloses running version",
          st == 404 and RELEASE_VERSION in json.dumps(body), f"status={st} body={json.dumps(body)[:120]}")

    st, body, _ = call("GET", "/api/trading/dashboard", auth=False)
    check("dashboard without token: 401", st == 401, f"status={st}")

    # ---------------------------------------------------------------- onboarding
    email = f"pt.smoke.{int(time.time())}@gmail.com"
    st, body, _ = call("POST", "/api/auth/register",
                       {"email": email, "username": f"ptsmoke{int(time.time()) % 100000}",
                        "password": "Smoke#1173x"}, auth=False)
    TOKEN = body.get("token") if isinstance(body, dict) else None
    check("register: 201 + session token", st == 201 and bool(TOKEN), f"status={st}")
    if not TOKEN:
        return summarize()

    st, body, _ = call("POST", "/api/trading/accept-risk-terms", {"tradingMode": "PAPER"})
    check("accept-risk-terms (PAPER): gate satisfied", st == 200 and body.get("ok") is not False,
          f"status={st} code={body.get('code')}")

    st, body, headers = call("GET", "/api/trading/dashboard")
    cache = headers.get("Cache-Control") or headers.get("cache-control") or ""
    check("dashboard: 200 + no-store", st == 200 and "no-store" in cache, f"status={st} cache-control={cache}")

    # ---------------------------------------------------------------- PT-05 My AI readiness
    st, body, _ = call("GET", "/api/my-ai")
    rd = body.get("readiness") or {}
    check("PT-05 GET /my-ai: readiness present + untrained blocked",
          st == 200 and rd.get("readyForTrading") is False and rd.get("blockedCode") == "MY_AI_UNTRAINED",
          f"status={st} readyForTrading={rd.get('readyForTrading')} blockedCode={rd.get('blockedCode')}")

    st, body, _ = call("POST", "/api/trading/engines/toggle", {"engine": "MY_AI", "enabled": True})
    blocked = body.get("blockedEngines") or []
    rdy = body.get("myAiReadiness") or {}
    check("PT-05 toggle MY_AI untrained: 400 MY_AI_UNTRAINED + selectedButNotReady",
          st == 400 and body.get("code") == "MY_AI_UNTRAINED"
          and any(b.get("engine") == "MY_AI" for b in blocked)
          and rdy.get("selectedButNotReady") is True,
          f"status={st} code={body.get('code')} selectedButNotReady={rdy.get('selectedButNotReady')}")

    st, body, _ = call("GET", "/api/trading/dashboard")
    eng = body.get("activeEngine") or {}
    active = eng.get("activeEngines") or []
    check("PT-05 dashboard: MY_AI excluded from tradable engines + readiness mirrored",
          st == 200 and "MY_AI" not in active and eng.get("myAiReadyForTrading") is False
          and eng.get("myAiBlockedCode") == "MY_AI_UNTRAINED",
          f"status={st} activeEngines={active} ready={eng.get('myAiReadyForTrading')} "
          f"blockedCode={eng.get('myAiBlockedCode')}")

    # ---------------------------------------------------------------- PT-13 sniper strictness
    st, body, _ = call("POST", "/api/trading/sniper", {"maxOpenPositions": 100})
    fields = [e.get("field") for e in (body.get("fieldErrors") or [])]
    check("PT-13 sniper maxOpenPositions=100: 422 SNIPER_CONFIG_INVALID + fieldErrors (no clamping)",
          st == 422 and body.get("code") == "SNIPER_CONFIG_INVALID" and "maxOpenPositions" in fields,
          f"status={st} code={body.get('code')} fieldErrors={fields}")

    st, body, _ = call("POST", "/api/trading/sniper", {"maxOpenPositions": 25, "chains": ["sol", "bnb", "arb"]})
    cfg = body.get("settings") or body.get("config") or body
    nets = cfg.get("networks") or cfg.get("chains")
    check("PT-13 sniper valid payload: 200 + normalized networks",
          st == 200 and isinstance(nets, list) and set(nets) >= {"solana", "bsc", "arbitrum"},
          f"status={st} networks={nets}")

    # ---------------------------------------------------------------- PT-12 order geometry
    st, body, _ = call("POST", "/api/trading/orders/preview", {
        "symbol": "BTCUSDT", "direction": "LONG", "orderType": "MARKET", "marketType": "FUTURES",
        "marginPct": 5, "leverage": 3, "stopLoss": "999999", "tp1": "120000", "tp2": "130000", "tp3": "140000",
    })
    violations = body.get("violations") or []
    codes = [v.get("code") for v in violations]
    check("PT-12 preview with SL on the wrong side: refusal carries code + violations + schemaVersion",
          st >= 400 and bool(body.get("code")) and body.get("schemaVersion") == ORDER_SCHEMA_VERSION
          and any(c in ("SL_ON_WRONG_SIDE", "SL_CROSSES_TP1") for c in codes),
          f"status={st} code={body.get('code')} violations={codes} schemaVersion={body.get('schemaVersion')}")

    # ---------------------------------------------------------------- PT-06 candle provenance
    st, body, _ = call("GET", "/api/trading/market/klines?symbol=BTCUSDT&timeframe=1h&limit=60")
    dq = body.get("dataQuality") or {}
    candles = body.get("candles") or []
    check("PT-06 klines: 200 + dataQuality provenance report",
          st == 200 and bool(dq.get("source")) and "validCount" in dq,
          f"status={st} source={dq.get('source')} valid={dq.get('validCount')} candles={len(candles)} "
          f"repaired={dq.get('repairedCount')} dropped={dq.get('droppedCount')} dup={dq.get('duplicateCount')}")

    # 3m IS in the allow-list (1m,3m,5m,15m,30m,1h,2h,4h,1d,1w) -> probe a value outside it.
    st, body, _ = call("GET", "/api/trading/market/klines?symbol=BTCUSDT&timeframe=7m&limit=60")
    check("PT-06 klines unsupported timeframe: 400", st == 400, f"status={st} error={str(body.get('error'))[:80]}")

    # ---------------------------------------------------------------- PT-07 strategy lifecycle
    st, body, _ = call("GET", "/api/trading/strategies")
    samples = body.get("samples") or []
    pine = next((s for s in samples if s.get("language") == "pine"), None)
    check("PT-07 GET /strategies: samples + validatorVersion exposed",
          st == 200 and bool(pine) and bool(body.get("validatorVersion")),
          f"status={st} samples={len(samples)} validator={body.get('validatorVersion')}")

    sid = None
    if pine:
        st, body, _ = call("POST", "/api/trading/strategies", {
            "name": "PT Smoke Pine", "language": "pine", "timeframe": "15m", "code": pine.get("code"),
        })
        sid = (body.get("strategy") or body).get("id") or body.get("id")
        status0 = (body.get("strategy") or body).get("validation_status") or body.get("validation_status")
        check("PT-07 create strategy: saved as DRAFT (never silently VALIDATED)",
              st in (200, 201) and bool(sid) and status0 in (None, "DRAFT"),
              f"status={st} id={sid} validation_status={status0}")

    validated = False
    if sid:
        st, body, _ = call("POST", f"/api/trading/strategies/{sid}/validate", {"symbol": "BTCUSDT"})
        rep = body.get("report") or {}
        validated = body.get("status") == "VALIDATED"
        check("PT-07 validate: VALIDATED over real candles, else honest 503 STRATEGY_VALIDATION_UNAVAILABLE",
              (st == 200 and validated and rep.get("candleCount", 0) >= 40 and not rep.get("errors"))
              or (st == 503 and body.get("code") == "STRATEGY_VALIDATION_UNAVAILABLE"),
              f"status={st} verdict={body.get('status')} candles={rep.get('candleCount')} errors={len(rep.get('errors') or [])}")

        if validated:
            st, body, _ = call("POST", f"/api/trading/strategies/{sid}/activate", {})
            check("PT-07 activate VALIDATED strategy: 200", st == 200 and body.get("ok") is not False,
                  f"status={st} code={body.get('code')}")

            st, body, _ = call("POST", "/api/trading/strategies", {
                "id": sid, "name": "PT Smoke Pine", "language": "pine", "timeframe": "15m",
                "code": (pine.get("code") or "") + "\n// edited after validation\n",
            })
            row = body.get("strategy") or body
            stale = row.get("validation_stale")
            check("PT-07 edit after validation: marked stale / back to DRAFT",
                  stale is True or row.get("validation_status") == "DRAFT",
                  f"status={st} validation_status={row.get('validation_status')} validation_stale={stale}")

            st, body, _ = call("POST", f"/api/trading/strategies/{sid}/activate", {})
            check("PT-07 activate edited strategy: 409 STRATEGY_CODE_CHANGED (disarmed)",
                  st == 409 and body.get("code") == "STRATEGY_CODE_CHANGED",
                  f"status={st} code={body.get('code')}")

            st, body, _ = call("GET", "/api/trading/strategies")
            rows = body.get("userStrategies") or []
            mine = next((r for r in rows if r.get("id") == sid), None) or {}
            check("PT-07 list: stale report withheld + tradeable false",
                  mine.get("validation_report") in (None, {}) and mine.get("tradeable") is False,
                  f"validation_report={mine.get('validation_report')} tradeable={mine.get('tradeable')} "
                  f"status={mine.get('validation_status')}")

    # ---------------------------------------------------------------- PT-08/09 copy provenance
    st, body, _ = call("POST", "/api/copy-trade/smart-wallets/custom", {
        "walletAddress": "7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU",
        "chainId": "solana", "displayName": "PT Smoke Wallet",
    })
    wid = ((body.get("trader") or body).get("id")) or body.get("id") or body.get("traderId")
    check("PT-08 add custom (unverified) wallet", st in (200, 201) and bool(wid), f"status={st} id={wid}")

    if wid:
        st, body, _ = call("POST", f"/api/copy-trade/smart-wallets/{wid}/backtest", {"orderSizeUsd": 25})
        rep = body.get("report") or {}
        check("PT-08/09 copy backtest: never sold as historical performance without verified history",
              st == 200 and rep.get("isHistoricalPerformance") is False
              and rep.get("status") in ("INSUFFICIENT_HISTORY", "OK_UNVERIFIED")
              and bool(rep.get("dataProvenance")) and bool(rep.get("simulatorVersion")),
              f"status={st} verdict={rep.get('status')} provenance={rep.get('dataProvenance')} "
              f"historical={rep.get('isHistoricalPerformance')} simulator={rep.get('simulatorVersion')} "
              f"warnings={len(rep.get('warnings') or [])}")

    # --- QA-007 round: the three remainders must hold over plain HTTP too -----------------
    st, body, _ = call("POST", "/api/trading/orders/preview", {
        "symbol": "BTCUSDT", "direction": "LONG", "orderType": "MARKET",
        "marketType": "FUTURES", "leverage": 5, "marginPct": 10, "marginMode": "INVALID",
    })
    viols = body.get("violations") or []
    check("QA007-C01 marginMode=INVALID: shared error contract (code/schemaVersion/violations)",
          st == 400 and body.get("code") == "MARGIN_MODE_INVALID"
          and body.get("schemaVersion") == "2.0.0-pt12"
          and len(viols) >= 1 and viols[0].get("field") == "marginMode"
          and body.get("error") == viols[0].get("messageFa"),
          f"status={st} code={body.get('code')} schema={body.get('schemaVersion')} "
          f"field={viols[0].get('field') if viols else None}")

    # (an UNTRAINED agent refuses arming with 400 — that is the PT-05 fail-closed contract)
    st_on, body_on, _ = call("POST", "/api/my-ai/activate", {"active": True, "startBot": False})
    st_off, body_off, _ = call("POST", "/api/my-ai/activate", {"active": False, "startBot": False})
    reads = [call("GET", "/api/my-ai") for _ in range(2)]
    flags = [(r[1].get("agent") or {}).get("is_active_for_trading") for r in reads]
    eff = [(r[1].get("readiness") or {}).get("effectiveActive") for r in reads]
    st_dash, body_dash, _ = call("GET", "/api/trading/dashboard")
    dash = body_dash.get("activeEngine") or {}
    check("QA007-PT05 explicit OFF survives two GETs + dashboard (readiness != armed)",
          st_on in (200, 400) and st_off == 200 and flags == [0, 0] and eff == [False, False]
          and dash.get("myAiActive") is False and dash.get("myAiArmedByUser") is False,
          f"off={st_off} reads={flags} effective={eff} dashActive={dash.get('myAiActive')} "
          f"dashReady={dash.get('myAiReadyForTrading')}")

    st_top, body_top, _ = call("GET", "/api/copy-trade/smart-wallets?limit=10")
    rows = (body_top.get("top10") or body_top.get("traders") or body_top.get("smartWallets")
            or body_top.get("items") or [])
    demo_lies = [r for r in rows
                 if (r.get("isDemoSeed") or r.get("statsProvenance") == "DEMO_SEED")
                 and (r.get("statsVerifiable") is True)]
    missing_prov = [r for r in rows if not r.get("statsProvenance")]
    check("QA007-PT08 discovery rows carry honest provenance (demo never 'verified')",
          st_top == 200 and len(rows) > 0 and not demo_lies and not missing_prov,
          f"status={st_top} rows={len(rows)} demoLies={len(demo_lies)} missingProvenance={len(missing_prov)}")

    return summarize()


def summarize() -> int:
    passed = sum(1 for _, ok, _ in RESULTS if ok)
    total = len(RESULTS)
    print("-" * 72)
    print(f"SMOKE {RELEASE_VERSION}: {passed}/{total} checks passed against {BASE}")
    for label, ok, detail in RESULTS:
        if not ok:
            print(f"  FAILED: {label} | {detail}")
    return 0 if passed == total else 1


if __name__ == "__main__":
    sys.exit(main())
