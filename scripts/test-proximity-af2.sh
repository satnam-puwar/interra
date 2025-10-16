#!/usr/bin/env bash
# Helper script: spin up required infra & run the proximity alerts AF2 location processor harness locally.
# Usage: ./scripts/test-proximity-af2.sh [--no-install] [--rebuild] [--keep-containers]
#
# Steps:
#  1. (Optional) pnpm install
#  2. Start postgres + create databases + redis + run proximity migrations
#  3. Ensure local.settings.json exists
#  4. Build DI bundle & run harness (pnpm run run:location-processor)
#  5. Print verification tips
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

NO_INSTALL=false
REBUILD=false
KEEP_CONTAINERS=false

while [[ $# -gt 0 ]]; do
  case "$1" in
    --no-install) NO_INSTALL=true; shift ;;
    --rebuild) REBUILD=true; shift ;;
    --keep-containers) KEEP_CONTAINERS=true; shift ;;
    *) echo "Unknown arg: $1"; exit 1 ;;
  esac
done

echo "[info] Working directory: $ROOT_DIR"

if ! command -v pnpm >/dev/null 2>&1; then
  echo "[error] pnpm not found. Install Node + corepack (e.g. 'corepack enable')." >&2
  exit 1
fi

if [[ "$NO_INSTALL" == false ]]; then
  echo "[step] Installing workspace dependencies (pnpm install)"
  pnpm install
else
  echo "[skip] Skipping pnpm install (--no-install)"
fi

echo "[step] Starting Postgres + create-databases + Redis (detached)"
# Start base DB and create databases
DOCKER_PROFILES="--profile migrations --profile proximity-alerts"
if [[ "$REBUILD" == true ]]; then
  docker compose $DOCKER_PROFILES up --build -d dev-pg-1 dev-pg-1-create-databases dev-redis-1 || true
else
  docker compose $DOCKER_PROFILES up -d dev-pg-1 dev-pg-1-create-databases dev-redis-1 || true
fi

echo "[wait] Waiting for Postgres health (may take a few seconds)"
# Simple wait loop (compose has healthcheck but ensure readiness)
for i in {1..30}; do
  if docker exec horizon-platform-dev-pg-1 pg_isready -q -U local-admin -d postgres; then
    break
  fi
  sleep 1
  if [[ $i -eq 30 ]]; then
    echo "[error] Postgres did not report ready in time" >&2
    exit 1
  fi
done

echo "[step] Running proximity-alerts migrations"
if [[ "$REBUILD" == true ]]; then
  docker compose --profile migrations up --build proximity-alerts-migrate
else
  docker compose --profile migrations up proximity-alerts-migrate
fi

echo "[step] Ensuring local.settings.json exists"
AF2_DIR="services/proximity-alerts/adapters/azure-functions/af2-location-processor"
if [[ ! -f "$AF2_DIR/local.settings.json" ]]; then
  cp "$AF2_DIR/local.settings.sample.json" "$AF2_DIR/local.settings.json"
  echo "[info] Created local.settings.json from sample"
fi

# Ensure Event Hub trigger is disabled for harness unless user enabled it manually
if ! grep -q 'AzureWebJobs.locationProcessor.Disabled' "$AF2_DIR/local.settings.json"; then
  # Insert the disable flag if not present
  tmpFile=$(mktemp)
  node - <<'EOF' "$AF2_DIR/local.settings.json" "$tmpFile"
const fs = require('fs');
const [,, inPath, outPath] = process.argv;
const json = JSON.parse(fs.readFileSync(inPath, 'utf8'));
json.Values ||= {};
json.Values['AzureWebJobs.locationProcessor.Disabled'] = 'true';
fs.writeFileSync(outPath, JSON.stringify(json, null, 2));
EOF
  mv "$tmpFile" "$AF2_DIR/local.settings.json"
  echo "[info] Injected AzureWebJobs.locationProcessor.Disabled=true"
fi

# Build & run harness
echo "[step] Running location processor harness (build + process sample events)"
PNPM_FILTER="pnpm run run:location-processor"
if ! $PNPM_FILTER; then
  echo "[error] Harness execution failed" >&2
  exit 1
fi

echo "[verify] Quick verification commands (optional):"
echo "  docker exec -it horizon-platform-dev-pg-1 psql -U local-admin -d proximity -c \"SELECT * FROM proximity.user_perimeter_state ORDER BY updated_at DESC LIMIT 5;\""
echo "  docker exec -it horizon-platform-dev-redis-1 redis-cli KEYS user:perimeter:* | head"

echo "[done] Local AF2 harness completed successfully."

if [[ "$KEEP_CONTAINERS" == false ]]; then
  echo "[cleanup] (Skipping container teardown; pass --keep-containers to leave them running)"
fi
