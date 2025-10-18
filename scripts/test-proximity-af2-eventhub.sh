#!/usr/bin/env bash
# End-to-end Event Hub trigger test for Proximity Alerts AF2
#
# This script starts local infra (Postgres, Redis, migrations), enables the Event Hub trigger,
# launches the Functions host, publishes a sample location event to the configured Event Hub,
# waits for processing logs, then performs basic verification queries.
#
# Requirements:
#  - bash, docker, docker compose
#  - pnpm (workspace install performed unless --no-install)
#  - Azure Functions Core Tools (func) available in PATH
#  - An Event Hub namespace + hub (or a dev namespace) and a connection string with Send+Listen
#  - Azurite running on localhost:10000 OR set a real Azure Storage connection string in local.settings.json
#    (Event Hub triggers require AzureWebJobsStorage for checkpointing)
#  - The helper publish script relies on EH_CONN + EH_LOCATIONS env vars
#
# Usage:
#   ./scripts/test-proximity-af2-eventhub.sh \
#       --eh-conn "Endpoint=sb://..." \
#       [--eh-hub locations-eh] [--user <uuid>] [--lat 40.7589] [--lon -73.9851] \
#       [--proximityKm 2] [--no-install] [--keep-host] [--skip-migrations] \
#       [--seed-incident] [--require-consume] [--use-cosmos] [--verify-cosmos-jobs]
#
# Flags:
#   --use-cosmos          Start Cosmos DB Emulator and enable real notification job creation
#   --verify-cosmos-jobs  Query Cosmos DB for notification jobs/history (implies --use-cosmos)
#   --seed-incident       Insert synthetic incident near test coordinates for guaranteed match
#   --require-consume     Fail test if no perimeter state rows created
#   --debug-host          Print full function host log at end
#   --host-wait N         Wait up to N seconds for host startup (default: 45)
#   --consume-wait N      Wait N seconds after publishing event (default: 12)
#
# Notes:
#  - By default removes the disable flag (AzureWebJobs.locationProcessor.Disabled) so the trigger runs.
#  - By default adds SKIP_COSMOS_VERIFY=true to speed local startup (skips notification job creation).
#  - Use --use-cosmos to test real notification job creation with Cosmos DB Emulator.
#  - Stops the Functions host after verification unless --keep-host is provided.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

# Defaults
EH_CONN_ENV="${EH_CONN:-}"
EH_HUB="${EH_LOCATIONS:-locations-eh}"
# Default consumer group to the Event Hubs built-in "$Default" unless explicitly provided
EH_CONSUMER_GROUP="${EH_CONSUMER_GROUP:-\$Default}"
USER_ID="11111111-1111-1111-1111-111111111111"
LAT=40.7589
LON=-73.9851
PROXIMITY_KM=2
NO_INSTALL=false
KEEP_HOST=false
SKIP_MIGRATIONS=false
REQUIRE_CONSUME=false
SEED_INCIDENT=false
DEBUG_HOST=false
HOST_WAIT_SECONDS=45
CONSUME_WAIT_SECONDS=12
USE_COSMOS=false
VERIFY_COSMOS_JOBS=false

while [[ $# -gt 0 ]]; do
  case "$1" in
    --) # argument separator inserted by package managers (pnpm run script -- ...)
      shift
      continue
      ;;
    --eh-conn) EH_CONN_ENV="$2"; shift 2 ;;
  --eh-hub) EH_HUB="$2"; shift 2 ;;
  --eh-consumer-group) EH_CONSUMER_GROUP="$2"; shift 2 ;;
    --user) USER_ID="$2"; shift 2 ;;
    --lat) LAT="$2"; shift 2 ;;
    --lon) LON="$2"; shift 2 ;;
    --proximityKm) PROXIMITY_KM="$2"; shift 2 ;;
    --no-install) NO_INSTALL=true; shift ;;
    --keep-host) KEEP_HOST=true; shift ;;
    --skip-migrations) SKIP_MIGRATIONS=true; shift ;;
  --require-consume) REQUIRE_CONSUME=true; shift ;;
  --seed-incident) SEED_INCIDENT=true; shift ;;
  --debug-host) DEBUG_HOST=true; shift ;;
  --host-wait) HOST_WAIT_SECONDS="$2"; shift 2 ;;
  --consume-wait) CONSUME_WAIT_SECONDS="$2"; shift 2 ;;
  --use-cosmos) USE_COSMOS=true; shift ;;
  --verify-cosmos-jobs) VERIFY_COSMOS_JOBS=true; USE_COSMOS=true; shift ;;
    *) echo "[error] Unknown argument: $1" >&2; exit 1 ;;
  esac
done

if [[ -z "$EH_CONN_ENV" ]]; then
  echo "[error] --eh-conn (or EH_CONN env) is required" >&2
  exit 1
fi

command -v pnpm >/dev/null 2>&1 || { echo "[error] pnpm not found" >&2; exit 1; }
command -v func >/dev/null 2>&1 || { echo "[error] Azure Functions Core Tools (func) not found in PATH" >&2; exit 1; }

echo "[cleanup] Killing any stale func host processes from previous runs"
pkill -f "func start" 2>/dev/null || true
sleep 1

echo "[info] Using Event Hub: hub=$EH_HUB consumerGroup=$EH_CONSUMER_GROUP"
echo "[info] User: $USER_ID  lat=$LAT lon=$LON proximityKm=$PROXIMITY_KM"

if [[ "$NO_INSTALL" == false ]]; then
  echo "[step] pnpm install (workspace)"
  pnpm install --frozen-lockfile || pnpm install
else
  echo "[skip] Skipping dependency install"
fi

echo "[step] Starting Postgres + Redis containers"
docker compose --profile migrations --profile proximity-alerts up -d dev-pg-1 dev-pg-1-create-databases dev-redis-1

if [[ "$USE_COSMOS" == true ]]; then
  echo "[info] Cosmos DB enabled - will use connection from local.settings.json"
fi

echo "[wait] Waiting for Postgres readiness"
for i in {1..30}; do
  if docker exec horizon-platform-dev-pg-1 pg_isready -q -U local-admin -d postgres; then
    break
  fi
  sleep 1
  if [[ $i -eq 30 ]]; then
    echo "[error] Postgres not ready in time" >&2
    exit 1
  fi
done

if [[ "$SKIP_MIGRATIONS" == false ]]; then
  echo "[step] Repairing proximity-alerts migrations (to fix checksum mismatches in dev)"
  # Attempt a Flyway repair to handle checksum drift in local dev DBs
  docker compose --profile migrations run --rm proximity-alerts-migrate repair || true
  echo "[step] Running proximity-alerts migrations"
  docker compose --profile migrations up proximity-alerts-migrate
else
  echo "[skip] Skipping migrations (caller responsibility)"
fi

AF2_DIR="services/proximity-alerts/adapters/azure-functions/af2-location-processor"
SETTINGS_FILE="$AF2_DIR/local.settings.json"
if [[ ! -f "$SETTINGS_FILE" ]]; then
  cp "$AF2_DIR/local.settings.sample.json" "$SETTINGS_FILE"
  echo "[info] Created local.settings.json from sample"
fi

# Make EH consumer group available to the Node helper that updates local.settings.json
export EH_CONSUMER_GROUP

if [[ "$USE_COSMOS" == true ]]; then
  echo "[step] Updating local.settings.json (enable trigger, set EH vars, ENABLE Cosmos DB)"
  # Use existing Azure Cosmos DB connection from local.settings.json
  node - "$SETTINGS_FILE" "$EH_CONN_ENV" "$EH_HUB" <<'EOF'
const fs = require('fs');
const [,, file, ehConn, hub] = process.argv;
const json = JSON.parse(fs.readFileSync(file, 'utf8'));
json.Values ||= {};
json.Values.EH_CONN = ehConn;
json.Values.EH_LOCATIONS = hub;
json.Values.EH_CONSUMER_GROUP = process.env.EH_CONSUMER_GROUP || json.Values.EH_CONSUMER_GROUP || '$Default';
json.Values['AzureWebJobs.locationProcessor.Disabled'] && delete json.Values['AzureWebJobs.locationProcessor.Disabled'];

// Enable Cosmos - use existing Azure connection
delete json.Values.SKIP_COSMOS_VERIFY;

// Parse connection string to extract endpoint/key if available
if (json.Values.COSMOS_CONNECTION_STRING && !json.Values.COSMOS_CONNECTION_STRING.includes('dummy')) {
  console.log('[info] Using Azure Cosmos DB from COSMOS_CONNECTION_STRING');
  const connStr = json.Values.COSMOS_CONNECTION_STRING;
  const parts = connStr.split(';').reduce((acc, part) => {
    const [k, ...vParts] = part.split('=');
    if (k && vParts.length > 0) acc[k.trim()] = vParts.join('=').trim();
    return acc;
  }, {});
  if (parts.AccountEndpoint) json.Values.COSMOS_ENDPOINT = parts.AccountEndpoint;
  if (parts.AccountKey) json.Values.COSMOS_KEY = parts.AccountKey;
  json.Values.COSMOS_DB = json.Values.COSMOS_DB || 'cosnodb-pub';
  json.Values.COSMOS_AUTO_PROVISION = json.Values.COSMOS_AUTO_PROVISION || 'false';
} else {
  console.log('[warn] No valid COSMOS_CONNECTION_STRING found in local.settings.json');
  console.log('[warn] Cosmos DB interaction will fail. Add valid Azure Cosmos connection to local.settings.json');
}

// Ensure AzureWebJobsStorage is set (required for Event Hub triggers)
json.Values.AzureWebJobsStorage = json.Values.AzureWebJobsStorage || 'UseDevelopmentStorage=true';
fs.writeFileSync(file, JSON.stringify(json, null, 2));
EOF
else
  echo "[step] Updating local.settings.json (enable trigger, set EH vars, skip cosmos verify)"
  node - "$SETTINGS_FILE" "$EH_CONN_ENV" "$EH_HUB" <<'EOF'
const fs = require('fs');
const [,, file, ehConn, hub] = process.argv;
const json = JSON.parse(fs.readFileSync(file, 'utf8'));
json.Values ||= {};
json.Values.EH_CONN = ehConn;
json.Values.EH_LOCATIONS = hub;
json.Values.EH_CONSUMER_GROUP = process.env.EH_CONSUMER_GROUP || json.Values.EH_CONSUMER_GROUP || '$Default';
json.Values['AzureWebJobs.locationProcessor.Disabled'] && delete json.Values['AzureWebJobs.locationProcessor.Disabled'];
json.Values.SKIP_COSMOS_VERIFY = 'true';
// Provide dummy Cosmos settings so DI validation passes when skipping verification
json.Values.COSMOS_ENDPOINT = json.Values.COSMOS_ENDPOINT || 'https://dummy.documents.azure.com:443/';
json.Values.COSMOS_KEY = json.Values.COSMOS_KEY || 'dummy-key';
json.Values.COSMOS_DB = json.Values.COSMOS_DB || 'dummy-db';
// Ensure AzureWebJobsStorage is set (required for Event Hub triggers)
json.Values.AzureWebJobsStorage = json.Values.AzureWebJobsStorage || 'UseDevelopmentStorage=true';
fs.writeFileSync(file, JSON.stringify(json, null, 2));
EOF
fi

# If using Azurite for storage, ensure it's running (Event Hub trigger requires Blob checkpointing)
USE_AZURITE=$(node -e "const f=require('fs');const j=JSON.parse(f.readFileSync('$SETTINGS_FILE','utf8'));console.log((j.Values.AzureWebJobsStorage||'').includes('UseDevelopmentStorage=true')?'true':'false')")
if [[ "$USE_AZURITE" == "true" ]]; then
  if ! nc -z 127.0.0.1 10000 >/dev/null 2>&1; then
    echo "[step] Starting Azurite (Blob/Queue/Table) on ports 10000-10002"
    # Try to start existing container; if absent, run a new one
    if docker ps -a --format '{{.Names}}' | grep -q '^horizon-platform-dev-azurite$'; then
      docker start horizon-platform-dev-azurite >/dev/null || true
    else
      docker run -d --name horizon-platform-dev-azurite \
        -p 10000:10000 -p 10001:10001 -p 10002:10002 \
        mcr.microsoft.com/azure-storage/azurite >/dev/null
    fi
    # Wait briefly for Azurite to be ready
    for i in {1..10}; do
      if nc -z 127.0.0.1 10000 >/dev/null 2>&1; then break; fi
      sleep 1
    done
  else
    echo "[info] Azurite already running on 10000"
  fi
fi

echo "[step] Building DI bundle"
pnpm run build:af2-di

echo "[step] Building function entrypoint (index.js)"
# Ensure the code-first function is compiled to CommonJS for the host
pnpm run build:af2-func

# Sanity check: index.js should exist next to the function app
if [[ ! -f "$AF2_DIR/index.js" ]]; then
  echo "[error] Function entrypoint not found at $AF2_DIR/index.js after build. Aborting." >&2
  exit 1
fi

echo "[step] Checking for port conflicts and cleaning up stale func processes"
# Kill any stale func processes from previous runs
pkill -f "func start.*7072" 2>/dev/null || true
sleep 2

# Find an available port if 7072 is still busy
FUNC_PORT=7072
if lsof -ti:$FUNC_PORT >/dev/null 2>&1; then
  echo "[warn] Port $FUNC_PORT still busy; finding available port..."
  FUNC_PORT=$(python3 -c "import socket; s=socket.socket(); s.bind(('',0)); print(s.getsockname()[1]); s.close()")
  echo "[info] Using port $FUNC_PORT"
fi

echo "[step] Starting Functions host (background, verbose, port $FUNC_PORT)"
pushd "$AF2_DIR" >/dev/null
FUNC_LOG="$(mktemp)"
func start --port "$FUNC_PORT" --verbose >"$FUNC_LOG" 2>&1 &
FUNC_PID=$!
popd >/dev/null

echo "[wait] Waiting for host to initialize (up to ${HOST_WAIT_SECONDS}s)"
for ((i=1;i<=HOST_WAIT_SECONDS;i++)); do
  if grep -qi "Job host started" "$FUNC_LOG" 2>/dev/null; then
    break
  fi
  # Check for fatal errors early
  if grep -qi "Port.*is unavailable" "$FUNC_LOG" 2>/dev/null; then
    echo "[error] Port conflict detected even after cleanup. Host log:"
    cat "$FUNC_LOG"
    kill "$FUNC_PID" 2>/dev/null || true
    exit 1
  fi
  sleep 1
done || true

# Diagnose host startup
if grep -qi "Incompatible Node.js version" "$FUNC_LOG"; then
  echo "[error] Functions host failed due to incompatible Node.js version."
  echo "        Install / switch to a supported Node.js LTS (e.g. 20.x) via nvm, volta, or asdf, then re-run."
  echo "        Example: nvm install 20 && nvm use 20"
  echo "[log] Full recent host log:" && tail -n 80 "$FUNC_LOG"
  kill "$FUNC_PID" 2>/dev/null || true
  exit 1
fi

if grep -qi "Port.*is unavailable" "$FUNC_LOG" 2>/dev/null; then
  echo "[error] Host failed to start due to port conflict. Ensure no other func host is running."
  echo "[log] Host log:" && cat "$FUNC_LOG"
  kill "$FUNC_PID" 2>/dev/null || true
  exit 1
fi

if ! grep -qi "Job host started" "$FUNC_LOG" 2>/dev/null; then
  echo "[warn] Host did not report 'Job host started' within wait window; continuing but consumption may fail."
fi

echo "[diag] First 40 lines of host log:" && head -n 40 "$FUNC_LOG" || true
echo "[diag] Last 40 lines of host log:" && tail -n 40 "$FUNC_LOG" || true

if [[ "$SEED_INCIDENT" == true ]]; then
  echo "[seed] Inserting synthetic incident near lat=$LAT lon=$LON (radius 750m)"
  docker exec -i horizon-platform-dev-pg-1 psql -U local-admin -d proximity -c "INSERT INTO proximity.incidents (tenant_id, name, description, location, radius_meters, status, metadata) VALUES (gen_random_uuid(), 'Seed Incident', 'Synthetic incident for test user proximity', ST_GeogFromText('SRID=4326;POINT(${LON} ${LAT})'), 750, 'active', '{\"seed\":true}');" || true
fi

echo "[step] Publishing location event to Event Hub"
export EH_CONN="$EH_CONN_ENV"
export EH_LOCATIONS="$EH_HUB"
export EH_CONSUMER_GROUP="$EH_CONSUMER_GROUP"
pnpm tsx "$AF2_DIR/scripts/publish-location-event.ts" \
  --user "$USER_ID" --lat "$LAT" --lon "$LON" --proximityKm "$PROXIMITY_KM"

echo "[wait] Allowing processor to consume (${CONSUME_WAIT_SECONDS}s)"
sleep "${CONSUME_WAIT_SECONDS}"

echo "[verify] Recent perimeter state rows (if any)"
docker exec -i horizon-platform-dev-pg-1 psql -U local-admin -d proximity -c "SELECT user_id, incident_id, is_inside, distance_meters, entered_at, last_notified_at FROM proximity.user_perimeter_state ORDER BY updated_at DESC LIMIT 5;" || true

echo "[verify] Redis user location key (if set)"
docker exec -i horizon-platform-dev-redis-1 redis-cli HGETALL user:location:$USER_ID || true

echo "[verify] Perimeter state rows for test user (if any)"
docker exec -i horizon-platform-dev-pg-1 psql -U local-admin -d proximity -c "SELECT user_id, incident_id, is_inside, distance_meters, entered_at, last_notified_at FROM proximity.user_perimeter_state WHERE user_id = '$USER_ID' ORDER BY updated_at DESC LIMIT 3;" || true

echo "[verify] Function invocation log lines (locationProcessor)"
grep -i "locationProcessor" "$FUNC_LOG" | tail -n 15 || true

if [[ "$VERIFY_COSMOS_JOBS" == true ]]; then
  echo "[verify] Cosmos DB notification jobs and history"
  
  # Read Cosmos config from local.settings.json
  COSMOS_CONFIG=$(node -e "
    const fs = require('fs');
    const json = JSON.parse(fs.readFileSync('$SETTINGS_FILE', 'utf8'));
    console.log(JSON.stringify({
      connectionString: json.Values.COSMOS_CONNECTION_STRING || '',
      endpoint: json.Values.COSMOS_ENDPOINT || '',
      key: json.Values.COSMOS_KEY || '',
      db: json.Values.COSMOS_DB || 'prox'
    }));
  ")
  
  export COSMOS_CONNECTION_STRING=$(echo "$COSMOS_CONFIG" | node -e "console.log(JSON.parse(require('fs').readFileSync(0, 'utf-8')).connectionString)")
  export COSMOS_ENDPOINT=$(echo "$COSMOS_CONFIG" | node -e "console.log(JSON.parse(require('fs').readFileSync(0, 'utf-8')).endpoint)")
  export COSMOS_KEY=$(echo "$COSMOS_CONFIG" | node -e "console.log(JSON.parse(require('fs').readFileSync(0, 'utf-8')).key)")
  export COSMOS_DB=$(echo "$COSMOS_CONFIG" | node -e "console.log(JSON.parse(require('fs').readFileSync(0, 'utf-8')).db)")
  
  echo "[info] Querying Cosmos DB: $(echo $COSMOS_ENDPOINT | sed 's/https:\/\///' | cut -d':' -f1) / database: $COSMOS_DB"
  
  # Query jobs for test user
  pnpm tsx "$AF2_DIR/scripts/query-cosmos-jobs.ts" --user="$USER_ID" || echo "[warn] Cosmos query failed"
  
  # List all jobs
  echo ""
  echo "[verify] All notification jobs in Cosmos DB"
  pnpm tsx "$AF2_DIR/scripts/query-cosmos-jobs.ts" --list-all || true
  
  # List history
  echo ""
  echo "[verify] All notification history in Cosmos DB"
  pnpm tsx "$AF2_DIR/scripts/query-cosmos-jobs.ts" --list-history || true
fi

if [[ "$REQUIRE_CONSUME" == true ]]; then
  echo "[assert] Checking that at least one perimeter state row exists for user $USER_ID"
  COUNT=$(docker exec -i horizon-platform-dev-pg-1 psql -U local-admin -t -d proximity -c "SELECT COUNT(*) FROM proximity.user_perimeter_state WHERE user_id = '$USER_ID';" | tr -d '[:space:]') || COUNT=0
  if [[ -z "$COUNT" || "$COUNT" == "0" ]]; then
    # Allow success if function log shows successful processing
    if grep -qi "Successfully processed location events" "$FUNC_LOG"; then
      echo "[pass] Function processed events (log confirmed) but no perimeter state row for user (likely no matching incident)."
    else
      echo "[diag] Searching for execution attempts and errors..."
      grep -i "Executing 'Functions.locationProcessor'" "$FUNC_LOG" | tail -n 5 || true
      grep -i "Failed" "$FUNC_LOG" | tail -n 5 || true
      echo "[log] Last 120 lines of host log:" && tail -n 120 "$FUNC_LOG" || true
      echo "[error] No perimeter state row for user and success log not found; event may not have been consumed." >&2
      echo "        Review function log (grep locationProcessor) for errors." >&2
      kill "$FUNC_PID" 2>/dev/null || true
      exit 2
    fi
  else
    echo "[pass] Consumption confirmed ($COUNT row(s) for user)."
  fi
fi

echo "[info] Tail of function host log:" && tail -n 40 "$FUNC_LOG"

if [[ "$KEEP_HOST" == false ]]; then
  echo "[cleanup] Stopping Functions host (PID $FUNC_PID)"
  kill "$FUNC_PID" 2>/dev/null || true
else
  echo "[keep] Leaving Functions host running (PID $FUNC_PID)"
  echo "       Log file: $FUNC_LOG"
fi

if [[ "$DEBUG_HOST" == true ]]; then
  echo "[debug] Full host log follows:" && cat "$FUNC_LOG"
fi

echo "[done] Event Hub trigger test complete"
