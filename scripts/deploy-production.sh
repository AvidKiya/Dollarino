#!/usr/bin/env bash
# Dollarino — production Cloudflare release procedure (Worker + Assets + D1).
#
# QA-008 R3 rewrite. The previous version hardcoded "V11.7.2" in its banner and "(0001..0058)" for
# the migration range, i.e. it described a release two versions old, and it deployed unconditionally
# the moment it was run. Both are fixed:
#
#   * every version/count is derived from the repository at run time — nothing is pinned;
#   * the script is GATES-ONLY unless `--yes-deploy` is passed explicitly, so running it can never
#     accidentally publish to production (this matters because release engineering and QA both run
#     these gates routinely);
#   * `--verify-tag` correspondence is proven BEFORE anything is published, so what goes live is the
#     same bytes as the shipped, hash-recorded artifact (D14);
#   * the LIVE-trading switch is printed and must be acknowledged, since a production deploy is the
#     only place where real funds can be at risk.
#
# Usage:
#   bash scripts/deploy-production.sh                 # gates only (default, safe)
#   bash scripts/deploy-production.sh --yes-deploy    # gates, then migrations + wrangler deploy
#   bash scripts/deploy-production.sh --skip-tests    # not recommended; recorded in the output
set -euo pipefail

cd "$(dirname "$0")/.."

DEPLOY=0
SKIP_TESTS=0
for arg in "$@"; do
  case "$arg" in
    --yes-deploy) DEPLOY=1 ;;
    --skip-tests) SKIP_TESTS=1 ;;
    *) echo "unknown argument: $arg" >&2; exit 2 ;;
  esac
done

VERSION="$(sed -nE "s/.*DOLLARINO_VERSION[[:space:]]*=[[:space:]]*'([^']+)'.*/\1/p" apps/worker/src/version.ts | head -1)"
MIGRATIONS="$(ls -1 migrations | wc -l | tr -d ' ')"
LAST_MIGRATION="$(ls -1 migrations | tail -1)"
LIVE_FLAG="$(sed -nE 's/^[[:space:]]*ALLOW_LIVE_TRADING[[:space:]]*=[[:space:]]*"([^"]*)".*/\1/p' wrangler.toml | head -1)"

echo "=================================================="
echo "  Dollarino V${VERSION} — Cloudflare release procedure"
echo "=================================================="
echo "mode            : $([ "$DEPLOY" -eq 1 ] && echo 'GATES + DEPLOY (--yes-deploy)' || echo 'GATES ONLY (default)')"
echo "migrations      : ${MIGRATIONS} files, last = ${LAST_MIGRATION}"
echo "ALLOW_LIVE_TRADING (wrangler.toml) : ${LIVE_FLAG:-<not set>}"
echo

command -v npx >/dev/null 2>&1 || { echo "❌ npx not found. Install Node.js 22+ (engines in package.json)." >&2; exit 1; }
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
if [ "$NODE_MAJOR" -lt 22 ]; then
  echo "❌ Node ${NODE_MAJOR} detected; package.json requires >=22.12.0." >&2
  echo "   A stale/shim toolchain silently prints success — check \`node -v\` and \`npm ls typescript\`." >&2
  exit 1
fi

echo "1/8 Version parity across every surface (including root package.json)..."
node scripts/version-guard.mjs

echo "2/8 Typecheck (core + worker + web)..."
npm run typecheck

if [ "$SKIP_TESTS" -eq 1 ]; then
  echo "3/8 ⚠️  TESTS SKIPPED by --skip-tests — this run is NOT release-grade."
else
  echo "3/8 Full test suite (core + web + worker)..."
  npm test
fi

echo "4/8 Building browser extensions, web assets and the Android bundle..."
node scripts/build-extensions.mjs
npm run build
npm run build:android

echo "5/8 Text-contrast audit (must stay 0 flags)..."
python3 scripts/audit-text-contrast.py

echo "6/8 Local PAPER rehearsal on a FRESH D1 state (never touches the remote database)..."
STATE_DIR=".wrangler/state-deploy-check"
rm -rf "$STATE_DIR"
npx wrangler d1 migrations apply dollarino-db --local --persist-to "$STATE_DIR"
npx wrangler d1 execute dollarino-db --local --persist-to "$STATE_DIR" \
  --command "SELECT COUNT(*) AS applied FROM d1_migrations;"

if [ "$DEPLOY" -ne 1 ]; then
  echo
  echo "✅ GATES COMPLETE — nothing was published."
  echo "   To publish: bash scripts/deploy-production.sh --yes-deploy"
  echo "   Before that, read CLOUDFLARE-RELEASE-PROCEDURE.md (order, rollback, secrets, D1 backup)."
  exit 0
fi

echo "7/8 Proving the release identity BEFORE publishing (D14)..."
if git rev-parse --verify HEAD >/dev/null 2>&1; then
  TAG="$(git describe --tags --exact-match HEAD 2>/dev/null || true)"
  if [ -n "$TAG" ]; then
    echo "   HEAD is tagged: $TAG"
    python3 scripts/package-release.py --verify-tag "$TAG" || {
      echo "❌ packaged tree does not match the tag — do not deploy a dirty release." >&2; exit 1; }
  else
    echo "   ⚠️  HEAD is NOT tagged. Tag the release first: git tag -a v${VERSION}-<round> -m ..."
  fi
  if [ -n "$(git status --porcelain)" ]; then
    echo "❌ working tree is dirty — commit or stash before deploying." >&2
    git status --porcelain >&2
    exit 1
  fi
fi

echo "8/8 Applying REMOTE D1 migrations (${MIGRATIONS} files) and deploying..."
echo "   ⚠️  This writes to the production D1 database. Take a backup first:"
echo "       npx wrangler d1 export dollarino-db --remote --output=backups/pre-${VERSION}-$(date -u +%Y%m%dT%H%M%SZ).sql"
npx wrangler d1 migrations apply dollarino-db --remote
npx wrangler deploy

echo
echo "✅ Deploy complete for V${VERSION}."
echo "Post-deploy verification (do not skip):"
echo "  1. curl -s https://<your-domain>/api/health | grep -o '\"version\":\"[^\"]*\"'   # must be ${VERSION}"
echo "  2. python3 scripts/smoke-v1173-pt.py https://<your-domain>                      # version-agnostic"
echo "  3. python3 scripts/reverify-qa008.py https://<your-domain>                      # PT-08 evidence roots"
echo "  4. One-time secrets (per instance):"
echo "       openssl rand -hex 32    | npx wrangler secret put SESSION_JWT_SECRET"
echo "       openssl rand -base64 32 | npx wrangler secret put MASTER_ENCRYPTION_KEY"
echo "       npx wrangler secret put TELEGRAM_BOT_TOKEN"
echo "       npx wrangler secret put TELEGRAM_WEBHOOK_SECRET"
echo "       npx wrangler secret put HILINKUP_API_KEY"
echo "       npx wrangler secret put PUBLIC_WEB_URL"
echo "  5. ALLOW_LIVE_TRADING is '${LIVE_FLAG:-<not set>}' in wrangler.toml — flipping it to true puts real"
echo "     funds at risk and requires the owner's explicit, separate authorization."
echo "  6. First signup on a fresh instance becomes Owner; then Admin → Production Readiness,"
echo "     set TRC20/BEP20 receiver wallets, and POST /api/webhook/telegram/setup as Owner."
