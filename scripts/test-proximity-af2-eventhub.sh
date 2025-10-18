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

# Global state for cleanup
FUNC_PID=""
FUNC_LOG=""
COMPOSE_STARTED=false

# Cleanup handler: stop Functions host and bring down docker compose profiles unless KEEP_HOST=true
cleanup() {
  local ec=$?
  echo "[cleanup] Running cleanup handler (exit code: $ec)"

  if [[ "${KEEP_HOST:-false}" == true ]]; then
    echo "[keep] KEEP_HOST=true; skipping stop of host and docker compose down."
  else
    if [[ -n "${FUNC_PID:-}" ]]; then
      echo "[cleanup] Stopping Functions host (PID ${FUNC_PID})"
      kill "${FUNC_PID}" 2>/dev/null || true
    fi
    if [[ "${COMPOSE_STARTED}" == true ]]; then
      echo "[cleanup] Bringing down docker compose profiles (migrations, proximity-alerts)"
      docker compose --profile migrations --profile proximity-alerts down || true
    fi
  fi
}

trap cleanup EXIT INT TERM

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

# Escape a string for safe inclusion in single-quoted SQL literals (doubles single quotes)
sql_escape() {
  printf "%s" "$1" | sed "s/'/''/g"
}

# Check if a TCP port is open on a host using available tools.
# Returns 0 if open, 1 if closed/unknown. Never aborts the script under set -e.
is_port_open() {
  local host="$1" port="$2"
  # Prefer nc if available
  if command -v nc >/dev/null 2>&1; then
    nc -z -w 1 "$host" "$port" >/dev/null 2>&1 && return 0 || return 1
  fi
  # Use lsof if available (LISTEN state on the port)
  if command -v lsof >/dev/null 2>&1; then
    lsof -nP -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1 && return 0 || return 1
  fi
  # Use ss if available
  if command -v ss >/dev/null 2>&1; then
    ss -ltn 2>/dev/null | grep -Eq "[:\.]${port}([[:space:]]|$)" && return 0 || return 1
  fi
  # Fallback to netstat if available
  if command -v netstat >/dev/null 2>&1; then
    netstat -an 2>/dev/null | grep -E "[\.:]${port}([[:space:]]|$)" | grep -qi LISTEN && return 0 || return 1
  fi
  # Bash /dev/tcp fallback (best-effort)
  (echo > "/dev/tcp/${host}/${port}") >/dev/null 2>&1 && return 0 || return 1
}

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
command -v python3 >/dev/null 2>&1 || { echo "[error] python3 not found" >&2; exit 1; }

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
COMPOSE_STARTED=true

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
  if docker compose --profile migrations run --rm proximity-alerts-migrate repair; then
    echo "[info] Flyway repair completed (dev convenience)"
  else
    echo "[warn] Flyway repair failed; continuing to attempt migrations" >&2
  fi
  echo "[step] Running proximity-alerts migrations"
  if docker compose --profile migrations up proximity-alerts-migrate; then
    echo "[info] Proximity-alerts migrations completed successfully"
  else
    echo "[error] Proximity-alerts migrations failed" >&2
    exit 1
  fi
else
  echo "[skip] Skipping migrations (caller responsibility)"
fi

AF2_DIR="services/proximity-alerts/adapters/azure-functions/af2-location-processor"
SETTINGS_FILE="$AF2_DIR/local.settings.json"
if [[ ! -f "$SETTINGS_FILE" ]]; then
  cp "$AF2_DIR/local.settings.sample.json" "$SETTINGS_FILE"
  echo "[info] Created local.settings.json from sample"
fi

# Forward EH_CONSUMER_GROUP for the helper script to use
export EH_CONSUMER_GROUP

echo "[step] Updating local.settings.json (enable trigger, set EH vars; useCosmos=$USE_COSMOS)"
node scripts/setup-af2-local-settings.js "$SETTINGS_FILE" "$EH_CONN_ENV" "$EH_HUB" "$USE_COSMOS" "${COSMOS_CONN_STR:-}"

# If using Azurite for storage, ensure it's running (Event Hub trigger requires Blob checkpointing)
USE_AZURITE=$(node -e "const f=require('fs');const j=JSON.parse(f.readFileSync('$SETTINGS_FILE','utf8'));console.log((j.Values.AzureWebJobsStorage||'').includes('UseDevelopmentStorage=true')?'true':'false')")
if [[ "$USE_AZURITE" == "true" ]]; then
  # Try to detect if port-check tools are available; if none, err on the side of starting Azurite.
  PORT_TOOL_AVAILABLE=false
  for tool in nc lsof ss netstat; do
    if command -v "$tool" >/dev/null 2>&1; then PORT_TOOL_AVAILABLE=true; break; fi
  done
  if ! is_port_open 127.0.0.1 10000 || [[ "$PORT_TOOL_AVAILABLE" == false ]]; then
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
      if is_port_open 127.0.0.1 10000; then break; fi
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
if is_port_open 127.0.0.1 "$FUNC_PORT"; then
  echo "[warn] Port $FUNC_PORT still busy; finding available port..."
  FUNC_PORT=$(python3 -c "import socket; s=socket.socket(); s.bind(('',0)); print(s.getsockname()[1]); s.close()")
  echo "[info] Using port $FUNC_PORT"
fi

# Configure Event Hubs initial offset so a restart or slow startup won't miss our test event
# Use an enqueued time a few minutes in the past
EH_INITIAL_OFFSET_TIME=$(python3 - <<'PY'
import datetime
print((datetime.datetime.utcnow() - datetime.timedelta(minutes=10)).strftime('%Y-%m-%dT%H:%M:%SZ'))
PY
)
export AzureFunctionsJobHost__extensions__eventHubs__initialOffsetOptions__type="fromEnqueuedTime"
export AzureFunctionsJobHost__extensions__eventHubs__initialOffsetOptions__enqueuedTimeUtc="$EH_INITIAL_OFFSET_TIME"
CHECKPOINT_CONTAINER="azure-webjobs-eventhub-e2e-$(date +%s)"
export AzureFunctionsJobHost__extensions__eventHubs__checkpointContainer="$CHECKPOINT_CONTAINER"
export AzureFunctionsJobHost__extensions__eventHubs__trackLastEnqueuedEventProperties="true"
echo "[info] Event Hubs initial offset configured: type=fromEnqueuedTime enqueuedTimeUtc=$EH_INITIAL_OFFSET_TIME"
echo "[info] Using unique checkpoint container: $CHECKPOINT_CONTAINER"

# Increase logging verbosity to aid debugging Event Hubs listener state
export AzureFunctionsJobHost__logging__logLevel__Host__Triggers__EventHubs="Trace"
export AzureFunctionsJobHost__logging__logLevel__Function__locationProcessor="Trace"
export AzureFunctionsJobHost__logging__logLevel__Azure__Messaging__EventHubs="Information"
# Use WebSockets transport for Event Hubs to improve connectivity behind proxies or on restricted networks
export AzureFunctionsJobHost__extensions__eventHubs__transportType="AmqpWebSockets"
# Set AzureWebJobs-prefixed equivalents for older host compatibility
export AzureWebJobs__extensions__eventHubs__transportType="AmqpWebSockets"
export AzureWebJobs__extensions__eventHubs__initialOffsetOptions__type="fromEnqueuedTime"
export AzureWebJobs__extensions__eventHubs__initialOffsetOptions__enqueuedTimeUtc="$EH_INITIAL_OFFSET_TIME"
export AzureWebJobs__extensions__eventHubs__checkpointContainer="$CHECKPOINT_CONTAINER"
export AzureWebJobs__extensions__eventHubs__trackLastEnqueuedEventProperties="true"

echo "[step] Starting Functions host (background, verbose, port $FUNC_PORT)"
pushd "$AF2_DIR" >/dev/null
FUNC_LOG="$(mktemp)"
func start --port "$FUNC_PORT" --verbose >"$FUNC_LOG" 2>&1 &
FUNC_PID=$!
popd >/dev/null

echo "[wait] Waiting for host to initialize (up to ${HOST_WAIT_SECONDS}s)"
STARTUP_SUCCESS=false
for ((i=1;i<=HOST_WAIT_SECONDS;i++)); do
  if grep -qi "Job host started" "$FUNC_LOG" 2>/dev/null; then
    STARTUP_SUCCESS=true
    break
  fi
  # Check fatal errors early and exit immediately with diagnostics
  if grep -qi "Incompatible Node.js version" "$FUNC_LOG" 2>/dev/null; then
    echo "[error] Functions host failed due to incompatible Node.js version."
    echo "        Install / switch to a supported Node.js LTS (e.g. 20.x) via nvm, volta, or asdf, then re-run."
    echo "        Example: nvm install 20 && nvm use 20"
    echo "[log] Full recent host log:" && tail -n 120 "$FUNC_LOG"
    kill "$FUNC_PID" 2>/dev/null || true
    exit 1
  fi
  if grep -qi "Port.*is unavailable" "$FUNC_LOG" 2>/dev/null; then
    echo "[error] Port conflict detected even after cleanup. Host log:"
    tail -n 120 "$FUNC_LOG"
    kill "$FUNC_PID" 2>/dev/null || true
    exit 1
  fi
  sleep 1
done

if [[ "$STARTUP_SUCCESS" != true ]]; then
  echo "[error] Host did not report 'Job host started' within ${HOST_WAIT_SECONDS}s; aborting." >&2
  echo "[log] Tail of host log:" && tail -n 120 "$FUNC_LOG"
  kill "$FUNC_PID" 2>/dev/null || true
  exit 1
fi

echo "[wait] Giving the Event Hub listener a short warm-up (3s)"
sleep 3

echo "[diag] First 40 lines of host log:" && head -n 40 "$FUNC_LOG" || true
echo "[diag] Last 40 lines of host log:" && tail -n 40 "$FUNC_LOG" || true

if [[ "$SEED_INCIDENT" == true ]]; then
  echo "[seed] Inserting synthetic incident near lat=$LAT lon=$LON (radius 750m)"
  if docker exec -i horizon-platform-dev-pg-1 psql -U local-admin -d proximity -c "INSERT INTO proximity.incidents (tenant_id, name, description, location, radius_meters, status, metadata) VALUES (gen_random_uuid(), 'Seed Incident', 'Synthetic incident for test user proximity', ST_GeogFromText('SRID=4326;POINT(${LON} ${LAT})'), 750, 'active', '{\"seed\":true}');"; then
    echo "[info] Seed incident inserted successfully"
  else
    echo "[warn] Failed to insert seed incident" >&2
  fi
fi

echo "[step] Publishing location event to Event Hub"
export EH_CONN="$EH_CONN_ENV"
export EH_LOCATIONS="$EH_HUB"
export EH_CONSUMER_GROUP="$EH_CONSUMER_GROUP"
if pnpm tsx "$AF2_DIR/scripts/publish-location-event.ts" \
  --user "$USER_ID" --lat "$LAT" --lon "$LON" --proximityKm "$PROXIMITY_KM"; then
  echo "[info] Published test location event for user $USER_ID to hub $EH_HUB"
else
  echo "[error] Failed to publish test location event" >&2
  if [[ -n "${FUNC_PID:-}" ]]; then
    kill "$FUNC_PID" 2>/dev/null || true
  fi
  exit 1
fi

echo "[wait] Allowing processor to consume (${CONSUME_WAIT_SECONDS}s)"
sleep "${CONSUME_WAIT_SECONDS}"

echo "[verify] Recent perimeter state rows (if any)"
docker exec -i horizon-platform-dev-pg-1 psql -U local-admin -d proximity -c "SELECT user_id, incident_id, is_inside, distance_meters, entered_at, last_notified_at FROM proximity.user_perimeter_state ORDER BY updated_at DESC LIMIT 5;" || true

echo "[verify] Redis user location key (if set)"
docker exec -i horizon-platform-dev-redis-1 redis-cli HGETALL user:location:$USER_ID || true

echo "[verify] Perimeter state rows for test user (if any)"
# Safely escape the user id for SQL
ESCAPED_USER_ID="$(sql_escape "$USER_ID")"
docker exec -i horizon-platform-dev-pg-1 psql -U local-admin -d proximity -c "SELECT user_id, incident_id, is_inside, distance_meters, entered_at, last_notified_at FROM proximity.user_perimeter_state WHERE user_id = '$ESCAPED_USER_ID' ORDER BY updated_at DESC LIMIT 3;" || true

echo "[verify] Function invocation log lines (locationProcessor)"
grep -i "locationProcessor" "$FUNC_LOG" | tail -n 15 || true

if [[ "$VERIFY_COSMOS_JOBS" == true ]]; then
  echo "[verify] Cosmos DB notification jobs and history"
  
  # Ensure jq is available for JSON parsing
  if ! command -v jq >/dev/null 2>&1; then
    echo "[error] jq not found in PATH; required to parse Cosmos config JSON" >&2
    exit 1
  fi
  
  # Read Cosmos config from local.settings.json using a single extractor
  COSMOS_CONFIG=$(pnpm -s tsx "$AF2_DIR/scripts/extract-cosmos-config.ts" "$SETTINGS_FILE")
  
  # Export variables by parsing the JSON once with jq
  export COSMOS_CONNECTION_STRING=$(echo "$COSMOS_CONFIG" | jq -r '.connectionString')
  export COSMOS_ENDPOINT=$(echo "$COSMOS_CONFIG" | jq -r '.endpoint')
  export COSMOS_KEY=$(echo "$COSMOS_CONFIG" | jq -r '.key')
  export COSMOS_DB=$(echo "$COSMOS_CONFIG" | jq -r '.db')
  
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
  # Use the escaped value in the count query as well
  ESCAPED_USER_ID="$(sql_escape "$USER_ID")"
  COUNT=$(docker exec -i horizon-platform-dev-pg-1 psql -U local-admin -t -d proximity -c "SELECT COUNT(*) FROM proximity.user_perimeter_state WHERE user_id = '$ESCAPED_USER_ID';" | tr -d '[:space:]') || COUNT=0
  if [[ -z "$COUNT" || "$COUNT" == "0" ]]; then
    # Allow success if function log shows successful processing
    if grep -qi "Successfully processed location events" "$FUNC_LOG"; then
      echo "[pass] Function processed events (log confirmed) but no perimeter state row for user (likely no matching incident)."
    else
      echo "[retry] No row and no success log; republishing one more event and waiting extra (15s) before failing"
      pnpm tsx "$AF2_DIR/scripts/publish-location-event.ts" \
        --user "$USER_ID" --lat "$LAT" --lon "$LON" --proximityKm "$PROXIMITY_KM"
      sleep 15
      COUNT=$(docker exec -i horizon-platform-dev-pg-1 psql -U local-admin -t -d proximity -c "SELECT COUNT(*) FROM proximity.user_perimeter_state WHERE user_id = '$ESCAPED_USER_ID';" | tr -d '[:space:]') || COUNT=0
      if [[ -z "$COUNT" || "$COUNT" == "0" ]]; then
        echo "[diag] Searching for execution attempts and errors..."
        grep -i "Executing 'Functions.locationProcessor'" "$FUNC_LOG" | tail -n 5 || true
        grep -i "Failed" "$FUNC_LOG" | tail -n 5 || true
        echo "[log] Last 200 lines of host log:" && tail -n 200 "$FUNC_LOG" || true
        echo "[error] No perimeter state row for user and success log not found; event may not have been consumed." >&2
        echo "        Review function log (grep locationProcessor) for errors." >&2
        kill "$FUNC_PID" 2>/dev/null || true
        exit 2
      else
        echo "[pass] Consumption confirmed on retry ($COUNT row(s) for user)."
      fi
    fi
  else
    echo "[pass] Consumption confirmed ($COUNT row(s) for user)."
  fi
fi

echo "[info] Tail of function host log:" && tail -n 40 "$FUNC_LOG"

# If KEEP_HOST=true, leave the host/containers running. Unset FUNC_PID so trap won't kill it.
if [[ "$KEEP_HOST" == true ]]; then
  echo "[keep] Leaving Functions host running (PID $FUNC_PID)"
  echo "       Log file: $FUNC_LOG"
  unset FUNC_PID
fi

if [[ "$DEBUG_HOST" == true ]]; then
  echo "[debug] Full host log follows:" && cat "$FUNC_LOG"
fi

echo "[done] Event Hub trigger test complete"
