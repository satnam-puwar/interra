#!/usr/bin/env bash
# All-in-one Proximity Alerts test runner
#
# This script orchestrates:
#  1) Unit tests (Vitest)
#  2) Local harness (no Event Hub trigger)
#  3) Event Hub E2E (optional; requires --eh-conn)
#
# Usage:
#   ./scripts/test-proximity-all.sh \
#     [--no-install] \
#     [--fast] \
#     [--eh-conn "Endpoint=sb://..."] [--eh-hub locations-eh] [--user <uuid>] \
#     [--lat 40.7589] [--lon -73.9851] [--proximityKm 2] \
#     [--use-cosmos] [--verify-cosmos-jobs] \
#     [--skip-migrations]
#
# Notes:
# - If --eh-conn is omitted, the Event Hub E2E stage is skipped.
# - This script delegates to existing scripts for infra & E2E:
#     scripts/test-proximity-af2.sh
#     scripts/test-proximity-af2-eventhub.sh

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

NO_INSTALL=false
FAST=false
EH_CONN="${EH_CONN:-}"
EH_HUB="${EH_LOCATIONS:-locations-eh}"
USER_ID="11111111-1111-1111-1111-111111111111"
LAT=40.7589
LON=-73.9851
PROXIMITY_KM=2
USE_COSMOS=false
VERIFY_COSMOS_JOBS=false
SKIP_MIGRATIONS=false

while [[ $# -gt 0 ]]; do
  case "$1" in
    --no-install) NO_INSTALL=true; shift ;;
    --fast) FAST=true; shift ;;
    --eh-conn) EH_CONN="$2"; shift 2 ;;
    --eh-hub) EH_HUB="$2"; shift 2 ;;
    --user) USER_ID="$2"; shift 2 ;;
    --lat) LAT="$2"; shift 2 ;;
    --lon) LON="$2"; shift 2 ;;
    --proximityKm) PROXIMITY_KM="$2"; shift 2 ;;
    --use-cosmos) USE_COSMOS=true; shift ;;
    --verify-cosmos-jobs) VERIFY_COSMOS_JOBS=true; USE_COSMOS=true; shift ;;
    --skip-migrations) SKIP_MIGRATIONS=true; shift ;;
    --) shift; break ;;
    *) echo "[error] Unknown arg: $1" >&2; exit 1 ;;
  esac
done

echo "[info] Working directory: $ROOT_DIR"

command -v pnpm >/dev/null 2>&1 || { echo "[error] pnpm not found in PATH" >&2; exit 1; }

if [[ "$NO_INSTALL" == false ]]; then
  echo "[step] Installing dependencies (pnpm install)"
  pnpm install || pnpm install --no-frozen-lockfile
else
  echo "[skip] Skipping pnpm install (--no-install)"
fi

echo "[step] Running unit tests (Vitest)"
pnpm -w test

if [[ "$FAST" == true ]]; then
  echo "[skip] Skipping local harness and E2E (--fast)"
  echo "[done] Completed unit tests only."
  exit 0
fi

echo "[step] Running local harness (no Event Hub trigger)"
./scripts/test-proximity-af2.sh --no-install || {
  echo "[warn] Local harness failed; continuing to E2E if configured" >&2
}

if [[ -n "$EH_CONN" ]]; then
  command -v func >/dev/null 2>&1 || { echo "[error] Azure Functions Core Tools (func) required for E2E" >&2; exit 1; }

  echo "[step] Running Event Hub E2E (AF2)"
  EH_ARGS=(
    --eh-conn "$EH_CONN"
    --eh-hub "$EH_HUB"
    --user "$USER_ID"
    --lat "$LAT"
    --lon "$LON"
    --proximityKm "$PROXIMITY_KM"
    --require-consume
    --seed-incident
  )
  if [[ "$USE_COSMOS" == true ]]; then EH_ARGS+=( --use-cosmos ); fi
  if [[ "$VERIFY_COSMOS_JOBS" == true ]]; then EH_ARGS+=( --verify-cosmos-jobs ); fi
  if [[ "$SKIP_MIGRATIONS" == true ]]; then EH_ARGS+=( --skip-migrations ); fi

  ./scripts/test-proximity-af2-eventhub.sh "${EH_ARGS[@]}"
else
  echo "[skip] Skipping Event Hub E2E (no --eh-conn provided)"
fi

echo "[done] All-in-one test run complete."
