# Proximity Alerts - AF2 Location Processor

This service provides the AF2 Azure Function to process user location events and drive proximity notifications using PostGIS, Redis, Cosmos DB, and Event Hubs. It includes **Static Incident Perimeter Check** functionality to detect when users enter or exit incident perimeters and send appropriate notifications.

AF1 is intentionally skipped per project scope.

## Features

### Static Incident Perimeter Check
- **Entry Detection**: Automatically detects when users enter incident perimeters based on their location updates
- **Exit Detection**: Tracks when users leave incident perimeters (for state management)
- **Periodic Reminders**: Sends periodic notifications to users while they remain inside incident perimeters
- **Multi-Incident Support**: Handles multiple incidents independently for each user
- **State Persistence**: Maintains user perimeter state in both PostgreSQL (source of truth) and Redis (fast access)
- **Configurable Reminders**: Customizable reminder intervals (default: 30 minutes)

### Dynamic Catch-Up Guardrail
- Prevents excessive PostGIS queries by only running a targeted catch-up when either:
  - The user moved a significant distance since the last catch-up
  - Or sufficient time has elapsed since the last catch-up
- Runs an `ST_DWithin` query scoped to incidents created after the last catch-up timestamp

### Geohash-Sharded User Location Storage
- Writes user locations to sharded Redis GeoSets by geohash prefix: `user_locations:{geohashPrefix}`
- Replaces the previous global `user:locations` GeoSet for better scalability

### RGI Lookup on LOI Update
- On LOI upsert/enable, fetches precomputed incident candidates from `reverse_geofence_index`
- Hydrates and evaluates transitions to enqueue any missed notifications

### Centralized Notification Dedup + Queueing
- A dedicated queue service batches transitions, validates against `notification_history` and in-flight jobs, and enqueues to `notification_jobs`
- Reduces duplicate work and consolidates queueing logic

### Core Functionality
- Real-time location event processing via Azure Event Hubs
- PostGIS-powered geospatial distance calculations
- Redis caching for fast state lookups
- Cosmos DB notification job queuing
- Comprehensive logging and error handling

## Structure

- `azure-functions/af2-location-processor/`
  - Azure Functions app (Node.js) with Event Hub trigger
  - Code-first model files at app root: `index.js` (trigger registration + handler logic)
  - `host.json`, `package.json`
  - Test: `handler.spec.ts`
- `app/` — infrastructure services (Redis, Cosmos, DB, Event Hub), proximity services, **perimeter state service**
- `domain/` — validation and domain rules, **user perimeter state interfaces**
- `infrastructure/database/` — Flyway migrations and seed SQL, **user perimeter state schema**
- `types/` — shared DTOs and type aliases, **perimeter notification types**
- `azure-functions/af2-location-processor/Dockerfile.af2` — AF2 Function image (used by compose)
- `Dockerfile.proximity-alerts-migrations` — Flyway container for DB migrations

## Key Decisions

- Distance calculations use PostGIS functions in queries; Haversine helpers removed.
- No Fastify API; only AF2 function is deployed.
- Handler is JavaScript (`index.js`) for simple Azure Functions hosting; TS sources used by AF2 are transpiled into CommonJS and copied under `/dist`.
- **Perimeter state is tracked in both PostgreSQL and Redis for optimal performance and reliability**
- **Incident perimeters are defined by the incident's `radius_meters` field**
- **User-specific radius preferences are supported via metadata**

## Environment Variables

Add these to your environment (see `services/proximity-alerts/env.template` for a starting point):

### Core Service Variables
- `EH_CONN` — Azure Event Hubs connection string
- `EH_LOCATIONS` — Event Hub name for location events (default `locations-eh`)
- `EH_CONSUMER_GROUP` — Consumer group (default `af2-cg`)
- `AzureWebJobsStorage` — AzureWebJobs storage (local dev: `UseDevelopmentStorage=true`)
- Redis, Cosmos, and Postgres variables as required by services (see `di.ts` and service constructors)

### Perimeter Check Configuration
- `PERIMETER_REMINDER_INTERVAL_MS` — Reminder interval in milliseconds (default: 1800000 = 30 minutes)
- `USER_RADIUS_PREFERENCE_TABLE` — Optional table name for user-specific radius overrides

### (Duplicate Removed) Catch-Up and Sharding Configuration
These variables were already listed above; this second occurrence has been replaced with this note for clarity.

### Mixed Event Routing (optional)
- `ENABLE_LOI_EVENTS_IN_LOCATION_STREAM` — If `true`, the location processor will also accept `LoiUpdateEvent` messages on the same Event Hub stream and route them to the LOI update processor (default: `false`).

### Catch-Up and Sharding Configuration
- `CATCHUP_MIN_DISTANCE_METERS` — Movement threshold in meters to trigger catch-up (default: 200)
- `CATCHUP_MIN_INTERVAL_MS` — Time threshold in ms to trigger catch-up (default: 300000)
- `USER_LOCATIONS_GEOHASH_PRECISION` — Geohash precision for sharded user location GeoSets (default: 5)

## Database Schema

### User Perimeter State Table
The service tracks user perimeter states in the `proximity.user_perimeter_state` table:

```sql
CREATE TABLE proximity.user_perimeter_state (
    user_id UUID NOT NULL,
    incident_id UUID NOT NULL,
    is_inside BOOLEAN NOT NULL DEFAULT false,
    distance_meters DOUBLE PRECISION,
    entered_at TIMESTAMPTZ,
    last_notified_at TIMESTAMPTZ,
    notification_count INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, incident_id)
);
```

### Redis Cache Structure
User perimeter states are cached in Redis for fast access:

```
user:perimeter:{userId}:{incidentId} -> hash {
  isInside: "true/false",
  distanceMeters: "123.45",
  enteredAt: "ISO timestamp",
  lastNotifiedAt: "ISO timestamp",
  notificationCount: "3"
}
```

TTL: 7 days (longer than typical incident duration)

### Cosmos DB Containers

#### `notification_jobs` Container
**Partition Key:** `/shardId` (for efficient shard-based worker queries)

Stores notification jobs to be processed by notification workers:

```json
{
  "id": "userId-incidentId-timestamp",
  "userId": "11111111-1111-1111-1111-111111111111",
  "incidentId": "abc-123-...",
  "status": "PENDING",
  "shardId": 7,
  "createdAt": "2025-10-14T19:26:02.409Z",
  "updatedAt": "2025-10-14T19:26:02.409Z",
  "metadata": {
    "notificationType": "ENTRY"
  }
}
```

**Job Status Flow:** `PENDING` → `PROCESSING` → `DONE`/`FAILED`

**Notification Types:**
- `ENTRY` - User entered incident perimeter
- `EXIT` - User exited incident perimeter (tracked but not notified)
- `REMINDER_INSIDE` - Periodic reminder while inside perimeter

#### `notification_history` Container
**Partition Key:** `/userId` (for per-user history queries)

Records all delivered notifications for deduplication:

```json
{
  "id": "history-uuid",
  "userId": "11111111-1111-1111-1111-111111111111",
  "incidentId": "abc-123-...",
  "deliveredAt": "2025-10-14T19:26:05.000Z",
  "status": "SUCCESS",
  "provider": "email",
  "metadata": {}
}
```

**Deduplication Logic:**
Before creating a notification job, the system checks:
1. Does a history record exist for this `(userId, incidentId)`?
2. Is there a `PENDING` or `PROCESSING` job for this `(userId, incidentId)`?

Jobs are only created if both checks return `false`, preventing duplicate notifications.

More details about the Cosmos DB queueing and history model:

- Where logic lives:
  - app/services/cosmos.service.ts (infrastructure + operations like shouldEnqueue, enqueueNotification, updateJobStatus, createHistory)
  - app/services/notification-queue.service.ts (final dedup + enqueue batching)
  - app/services/perimeter-state.service.ts and processors (transition + notificationType decisions)
- Lifecycle: Jobs flow PENDING → PROCESSING → DONE/FAILED. History records are written by the downstream worker after delivery.
- Environment variables:
  - COSMOS_ENDPOINT, COSMOS_KEY, COSMOS_DB (or COSMOS_CONNECTION_STRING)
  - COSMOS_AUTO_PROVISION (default 'true' locally; creates DB/containers if allowed)
  - SKIP_COSMOS_VERIFY ('true' to bypass infra checks for faster local runs)
  - PERIMETER_REMINDER_INTERVAL_MS (used by transition logic)
- Suggested enhancements (future):
  - Type/time windowed dedup (include notificationType and time windows to avoid suppressing reminders)
  - Deterministic, type-aware job IDs for idempotency
  - Retry/backoff/DLQ, TTLs, indexing policies, observability metrics, partitioning revisit, schema versioning

## Notification Types

The service supports three types of perimeter notifications:

- **`entry`**: Sent when a user enters an incident perimeter
- **`reminder_inside`**: Periodic reminders sent while user remains inside perimeter
- **`exit`**: Tracked when user exits perimeter (notifications disabled per requirements)

## Build Overview

There is one active Dockerfile for AF2 plus the migrations Dockerfile:

- AF2 (compose service `proximity-alerts-af2`): `services/proximity-alerts/adapters/azure-functions/af2-location-processor/Dockerfile.af2`
- Migrations: `services/proximity-alerts/Dockerfile.proximity-alerts-migrations`

The previously noted generic/legacy service runtime Dockerfile (`services/proximity-alerts/Dockerfile.proximity-alerts`) has been removed as unused.

Active build steps:
1. Install monorepo dependencies via pnpm.
2. Run workspace builds and `build:af2-di` (produces `services/proximity-alerts/adapters/azure-functions/af2-location-processor/dist/di.js`).
3. Set `AzureWebJobsScriptRoot` to the function directory.
4. Start Azure Functions host.

The AF2 handler loads the DI bundle from `../dist/di.js` relative to the function directory. This README reflects that current strategy.

## Migrations (Flyway)

- SQL lives under `services/proximity-alerts/infrastructure/database/migrations`
- The Flyway image is configured by `services/proximity-alerts/Dockerfile.proximity-alerts-migrations`
- Use the existing compose target `proximity-alerts-migrate` (see root `docker-compose.yml`)

### Local Migrations

```bash
# Start database and create databases (PostgreSQL + initializer helper)
docker compose --profile migrations up --build dev-pg-1 dev-pg-1-create-databases

# Run proximity-alerts migrations (Flyway)
docker compose --profile migrations up --build proximity-alerts-migrate
```
Note: Actual running container name for Postgres is `horizon-platform-dev-pg-1`.

## Local Development - AF2

```bash
# Build and run only AF2 (uses Azure Functions host on port 80 in container)
docker compose --profile proximity-alerts up --build proximity-alerts-af2
```

## Testing Locally

### Quick Start (One Command Harness)

For the fastest local smoke test (Postgres + Redis + migrations + sample events + state validation harness) run from repo root:

```bash
./scripts/test-proximity-af2.sh --keep-containers
```

Flags:
- `--no-install` skip `pnpm install`
- `--rebuild` force rebuild of relevant images
- `--keep-containers` leave infra running after harness completes (recommended while iterating)

Script location: `scripts/test-proximity-af2.sh`

The script performs the manual steps below (infrastructure, migrations, seeding, DI build, harness execution) and prints follow‑up verification commands.

### End-to-End Event Hub Trigger Test with Cosmos DB

For comprehensive testing including **real notification job creation in Cosmos DB**, use the Event Hub trigger test script:

```bash
pnpm test:proximity:eh-trigger \
  --eh-conn "Endpoint=sb://your-namespace.servicebus.windows.net/;SharedAccessKeyName=...;SharedAccessKey=..." \
  --seed-incident \
  --use-cosmos \
  --verify-cosmos-jobs \
  --require-consume
```

**Key Flags:**
- `--use-cosmos` - Enable real Cosmos DB interaction (uses existing Azure Cosmos from `local.settings.json`)
- `--verify-cosmos-jobs` - Query and display notification jobs created in Cosmos DB
- `--seed-incident` - Insert synthetic incident at test coordinates for guaranteed perimeter match
- `--require-consume` - Fail if no perimeter state rows are created
- `--host-wait N` - Wait up to N seconds for Functions host startup (default: 45)
- `--consume-wait N` - Wait N seconds after publishing event (default: 12)

**What Gets Tested:**
1. ✅ Event Hub trigger receives and processes events
2. ✅ Perimeter calculations with PostGIS
3. ✅ State persistence in PostgreSQL (`user_perimeter_state`)
4. ✅ State caching in Redis
5. ✅ **Notification job creation in Cosmos DB** (`notification_jobs` container)
6. ✅ Deduplication logic (prevents duplicate jobs)

**Example Output:**
```
[verify] Cosmos DB notification jobs and history
[info] Querying Cosmos DB: cosno-pub-dev-cus-01.documents.azure.com / database: cosnodb-pub

=== Notification Jobs for User: 11111111-1111-1111-1111-111111111111 ===
Found 1 job(s):

1. ID: 11111111-1111-1111-1111-111111111111-abc-123-1729021139744
   Incident: abc-123-...
   Status: PENDING
   Shard: 7
   Created: 2025-10-14T19:26:02.409Z
   Type: ENTRY
```

📚 See the Test Plan (Cosmos verification) for end-to-end steps enabling Cosmos and verifying jobs.

📒 For a complete explanation of all options, internal steps, and troubleshooting tips for this script, see:

- `services/proximity-alerts/docs/EVENTHUB-TRIGGER-TEST.md`

**Manual Cosmos Query Tool:**
```bash
cd services/proximity-alerts/adapters/azure-functions/af2-location-processor

# Query jobs for specific user
pnpm tsx scripts/query-cosmos-jobs.ts --user="<uuid>"

# List all recent jobs
pnpm tsx scripts/query-cosmos-jobs.ts --list-all

# List notification history
pnpm tsx scripts/query-cosmos-jobs.ts --list-history
```

#### Sample Coordinates & Seed Data Notes
There are two sets of coordinates referenced in this project:
1. **Seed SQL (New York examples)** – Times Square (40.7589, -73.9851), Central Park (40.7829, -73.9654), Brooklyn Bridge (40.7061, -73.9969).
2. **Harness Script (San Francisco example)** – Test Incident A is seeded at Financial District: (37.78990, -122.40010). Location events sent by the harness use nearby SF coordinates (e.g. (37.7899, -122.4001) then (37.7928, -122.4075)).

This mix is intentional to demonstrate that incidents can exist in different regions. When manually crafting test events, pick the coordinate set that matches the incidents you seeded:
- Using harness only: prefer SF coordinates.
- Using `01_proximity_sample_data.sql`: prefer the NY coordinates.

If you want to standardize, either:
```bash
# Option A: Use only harness (ignore SQL seed file) – remove or skip applying 01_proximity_sample_data.sql
# Option B: Adjust harness coordinates to NY by editing:
#   services/proximity-alerts/adapters/azure-functions/af2-location-processor/scripts/run-location-processor-local.ts
# Replace SF lat/lon with 40.7589 / -73.9851 (Times Square) for both incident + events.
```

If you only want to re-run the logic after containers are up:
```bash
pnpm run run:location-processor
```

### Prerequisites

1. **Docker & Docker Compose** - For running PostgreSQL, Redis, and Cosmos DB emulator
2. **Node.js 18 or 20** - For running Azure Functions Core Tools
3. **Azure Functions Core Tools v4** - For local function execution
4. **PostgreSQL client** (optional) - For database inspection

### Step 1: Start Infrastructure Services

#### Option A: Use the Setup Script (Recommended)

```bash
# From repo root
cd /Users/lovishmahajan/projects/horizon-platform

# Run the automated setup script
./scripts/start-proximity-alerts-testing.sh
```

#### Option B: Manual Setup

```bash
# From repo root
cd /Users/lovishmahajan/projects/horizon-platform

# Start PostgreSQL and create databases
docker compose --profile migrations up -d dev-pg-1 dev-pg-1-create-databases

# Start Redis
docker compose --profile proximity-alerts up -d dev-redis-1

# Start Cosmos DB Emulator (or use Azure Cosmos DB)
# For local development, you can use the Cosmos DB emulator or mock service
```

### Step 2: Run Database Migrations

```bash
# Run proximity-alerts migrations to create the schema and user_perimeter_state table
docker compose --profile migrations up --build proximity-alerts-migrate

# Verify tables were created
docker exec -it dev-pg-1 psql -U local-admin -d proximity -c "\dt proximity.*"
```

You should see tables including:
- `proximity.incidents`
- `proximity.locations_of_interest`
- `proximity.reverse_geofence_index`
- `proximity.user_perimeter_state` ✨ (new)

### Step 3: Seed Test Data

```bash
# Run seed data to create sample incidents and locations for testing
docker exec -i horizon-platform-dev-pg-1 psql -U local-admin -d proximity < services/proximity-alerts/infrastructure/database/seed/01_proximity_sample_data.sql
```

This will create:
- **3 sample incidents** with different radius settings (500m, 800m, 1000m)
- **2 sample locations of interest** for additional testing
- All incidents are marked as `active` and ready for perimeter testing

### Step 4: Configure Local Settings

```bash
cd services/proximity-alerts/adapters/azure-functions/af2-location-processor

# Copy sample settings (already configured for local testing)
cp local.settings.sample.json local.settings.json

# The sample file is already configured for local Docker services
# No additional editing required unless you want to customize settings
```

The `local.settings.sample.json` file is already configured with:

- **PostgreSQL**: `localhost:5433` (Docker container)
- **Redis**: `localhost:6379` (Docker container)  
- **Cosmos DB**: Local emulator settings
- **Event Hub**: Disabled for testing without infrastructure
- **Reminder Interval**: 30 minutes (1800000ms)

**Note:** The Event Hub trigger is disabled (`AzureWebJobs.locationProcessor.Disabled: "true"`) so you can test without Event Hub infrastructure.

### Step 5: Build and Start Azure Function

```bash
# Ensure Node 18 or 20 is active
nvm use 20

# Start the Azure Functions host locally (workstation mode)
func start --port 7072
```

> Container note: When using `docker compose --profile proximity-alerts up` the
> Azure Functions host is started automatically by the base runtime image
> entrypoint. You do NOT need (and cannot) run `func start` inside the running
> container because the lightweight `func` CLI is not included there. The
> earlier startup error `exec: "func": executable file not found` was caused by
> trying to override the container CMD with `func start`. This has been fixed by
> relying on the image's default entrypoint.

### Step 6: Local Testing Helper (Optional)

For quick local validation without the Functions host, you can build the DI bundle and run a small script that exercises the location processor.

1) Build the compiled DI bundle used by the AF2 handler:

```bash
npx esbuild services/proximity-alerts/app/di.ts \
  --bundle --platform=node --format=cjs \
  --outfile=services/proximity-alerts/adapters/azure-functions/af2-location-processor/dist/di.js \
  --tsconfig=services/proximity-alerts/tsconfig.json
```

2) Load `local.settings.json` env and run your local node script (replace `your-script.js`):

```bash
node -e "const fs=require('fs');const p='services/proximity-alerts/adapters/azure-functions/af2-location-processor/local.settings.json';const j=JSON.parse(fs.readFileSync(p,'utf8'));for(const [k,v] of Object.entries(j.Values||{}))process.env[k]=v;require('./services/proximity-alerts/adapters/azure-functions/af2-location-processor/index.js');"
```

### Step 7: Verify Results

#### Check PostgreSQL State

```bash
# Connect to database
docker exec -it horizon-platform-dev-pg-1 psql -U local-admin -d proximity

# Query user perimeter states
SELECT 
  user_id, 
  incident_id, 
  is_inside, 
  distance_meters, 
  entered_at, 
  last_notified_at,
  notification_count
FROM proximity.user_perimeter_state
ORDER BY updated_at DESC;

# Check incidents
SELECT incident_id, name, radius_meters, status 
FROM proximity.incidents 
WHERE status = 'active';
```

#### Check Redis Cache

```bash
# Connect to Redis
docker exec -it horizon-platform-dev-redis-1 redis-cli

# Check perimeter state keys
KEYS user:perimeter:*

# Get specific state
HGETALL user:perimeter:750e8400-e29b-41d4-a716-446655440001:YOUR-INCIDENT-ID

# Check user locations
HGETALL user:location:750e8400-e29b-41d4-a716-446655440001
```

#### Check Cosmos DB Notification Jobs

If using Cosmos DB emulator:

```bash
# Query notification jobs
# Use Azure Cosmos DB Explorer or API calls
```

### Step 8: Monitor Logs

Watch the Azure Functions logs for perimeter transition messages:

```
Found X incidents within Xkm of user USER_ID
Enqueued entry notification for user USER_ID and incident INCIDENT_ID (distance Xm)
Enqueued reminder_inside notification for user USER_ID and incident INCIDENT_ID (distance Xm)
Processed location for user USER_ID and incident INCIDENT_ID (entry, distance Xm)
```

### Common Test Scenarios

#### 1. Test Entry Detection

```javascript
// Create an incident at specific coordinates
// Send location updates moving closer to the incident
// Verify entry notification is triggered when distance < radius_meters
```

#### 2. Test Reminder Logic
#### 3. Test Catch-Up Guardrail

```bash
# Seed an incident near (A), store catch-up baseline by sending event at A
# After baseline, send another event at (B) >200m away or wait >5min and send at A
# Expect targeted recent-incidents query and deduped enqueue
```

#### 4. Test Geohash Sharded Writes

```bash
# Send two events within same geohash prefix -> data appears under same key
# Send a far event crossing geohash prefix -> appears under a different key
# Keys: user_locations:{geohashPrefix}
```

#### 5. Test LOI Update RGI Lookup

```ts
// Ensure RGI is populated for the LOI
await container.loiUpdateProcessorService.processLoiUpdate({
  loiId: '<loi-uuid>', userId: '<user-uuid>', lat: 37.7899, lon: -122.4001,
  radiusMeters: 500, enabled: true
});
// Expect transitions evaluated and notifications enqueued (deduped)
```

#### 6. Test Centralized Dedup + Queueing

```bash
# Send duplicate events causing same transition soon after
# Check Cosmos: only one job exists for the (userId, incidentId) pair in PENDING/PROCESSING
```

## Sample Test Data (Copy-Paste)

Use the following end-to-end sample to exercise all features quickly.

### 1) Environment

Set in `services/proximity-alerts/adapters/azure-functions/af2-location-processor/local.settings.json` → Values:

```json
{
  "CATCHUP_MIN_DISTANCE_METERS": "200",
  "CATCHUP_MIN_INTERVAL_MS": "300000",
  "USER_LOCATIONS_GEOHASH_PRECISION": "5",
  "ENABLE_LOI_EVENTS_IN_LOCATION_STREAM": "true"
}
```

### 2) Seed Incident and LOI (PostgreSQL)

Connect to Postgres:

```bash
docker exec -it horizon-platform-dev-pg-1 psql -U local-admin -d proximity
```

Run SQL (SF Financial District coordinates):

```sql
-- Replace USER_UUID and LOI_UUID if desired
-- 2km radius incident
INSERT INTO proximity.incidents (
  incident_id, tenant_id, name, description, location, radius_meters, status, incident_creation_timestamp, created_at, updated_at
) VALUES (
  gen_random_uuid(), 't-1', 'Test Incident A', 'Sample incident near SF',
  ST_GeogFromText('POINT(-122.40010 37.78990)'), 2000, 'active', NOW() - INTERVAL '3 minutes', NOW(), NOW()
) RETURNING incident_id;

-- User LOI (1km)
INSERT INTO proximity.locations_of_interest (
  loi_id, user_id, name, description, location, radius_meters, enabled, incident_creation_timestamp, created_at, updated_at
) VALUES (
  gen_random_uuid(), '00000000-0000-4000-8000-000000000001', 'User LOI A', 'Near SF',
  ST_GeogFromText('POINT(-122.40010 37.78990)'), 1000, true, NOW() - INTERVAL '10 minutes', NOW(), NOW()
) RETURNING loi_id;
```

Note the returned `incident_id` and `loi_id` and the `user_id` you used.

### 3) Start the Function Host

```bash
cd services/proximity-alerts/adapters/azure-functions/af2-location-processor
func start --port 7072
```

### 4) Catch-Up Guardrail and Sharded Writes (Event Hub)

Send two location events (replace placeholders):

```bash
az eventhubs event send \
  --resource-group <rg> \
  --namespace-name <eh-namespace> \
  --eventhub-name <locations-eh> \
  --body '{
    "userId": "00000000-0000-4000-8000-000000000001",
    "lat": 37.78990,
    "lon": -122.40010,
    "proximityKm": 2,
    "timestamp": 1697000000000
  }'

az eventhubs event send \
  --resource-group <rg> \
  --namespace-name <eh-namespace> \
  --eventhub-name <locations-eh> \
  --body '{
    "userId": "00000000-0000-4000-8000-000000000001",
    "lat": 37.79280,
    "lon": -122.40750,
    "proximityKm": 2,
    "timestamp": 1697000060000
  }'
```

Verify:
- Redis: `HGETALL user:catchup:00000000-0000-4000-8000-000000000001`
- Sharded geoset key: `KEYS user_locations:*` and `GEOPOS user_locations:<geohash> 00000000-0000-4000-8000-000000000001`
- Logs show catch-up, transitions, and dedupbed enqueue.

### 5) LOI Update RGI Lookup (Same Stream)

With `ENABLE_LOI_EVENTS_IN_LOCATION_STREAM=true`, send an LOI update on the same hub:

```bash
az eventhubs event send \
  --resource-group <rg> \
  --namespace-name <eh-namespace> \
  --eventhub-name <locations-eh> \
  --body '{
    "loiId": "<loi_id_from_step_2>",
    "userId": "00000000-0000-4000-8000-000000000001",
    "lat": 37.78990,
    "lon": -122.40010,
    "radiusMeters": 1000,
    "enabled": true,
    "eventType": "upsert"
  }'
```

The processor will route this to `LoiUpdateProcessorService.processLoiUpdate`, use `reverse_geofence_index` candidates, evaluate transitions, and enqueue notifications through the centralized queue.

### 6) Dedup/Queue Verification (Cosmos)

Check `notification_jobs` in Cosmos (emulator or cloud) and confirm single PENDING/PROCESSING job per `(userId, incidentId)` for the recent transitions.

```javascript
// User is already inside perimeter
// Update last_notified_at to 31 minutes ago in database
// Send new location update (still inside)
// Verify reminder notification is sent
```

#### 3. Test Multiple Incidents

```javascript
// Create multiple incidents at different locations
// Send location update near both incidents
// Verify state is tracked independently for each incident
```

#### 4. Test Exit Detection

```javascript
// User starts inside perimeter
// Send location update far from incident
// Verify exit is detected and state updated (no notification sent)
```

### Troubleshooting Local Testing

**Function won't start:**
- Check Node.js version (must be 18 or 20)
- Verify Azure Functions Core Tools is installed: `func --version`
- Check `local.settings.json` syntax

**Database connection errors:**
- Verify PostgreSQL is running: `docker ps | grep dev-pg-1`
- Check connection string in `local.settings.json`
- Ensure migrations ran successfully

**Redis connection errors:**
- Verify Redis is running: `docker ps | grep horizon-platform-dev-redis-1`
- Check Redis URL in `local.settings.json`
- Test connection: `docker exec -it horizon-platform-dev-redis-1 redis-cli PING`

**No perimeter transitions detected:**
- Verify incident data exists: `SELECT * FROM proximity.incidents`
- Check that incident `radius_meters` is set correctly
- Ensure location coordinates are within proximity of incident
- Review AF2 function logs for errors

**State not persisting:**
- Check PostgreSQL table exists: `\dt proximity.user_perimeter_state`
- Verify Redis is accessible
- Check function logs for upsert errors

## Testing with Event Hub (When Infrastructure is Ready)

Once your infrastructure team completes the Event Hub setup, you can test the full end-to-end flow:

### Helper Script: publish-location-event.ts

Instead of crafting Azure CLI commands you can quickly send one or many location events using:

`services/proximity-alerts/adapters/azure-functions/af2-location-processor/scripts/publish-location-event.ts`

Prereqs:
- `EH_CONN` (namespace connection string with Send rights)
- `EH_LOCATIONS` (target Event Hub name)
- Node + pnpm (script runs with `tsx`)

Single event:
```bash
export EH_CONN='Endpoint=sb://<namespace>.servicebus.windows.net/;SharedAccessKeyName=RootManageSharedAccessKey;SharedAccessKey=...'
export EH_LOCATIONS='locations-eh'
pnpm tsx services/proximity-alerts/adapters/azure-functions/af2-location-processor/scripts/publish-location-event.ts \
  --user 00000000-0000-4000-8000-000000000001 \
  --lat 40.7589 \
  --lon -73.9851
```

Batch via JSON file:
```bash
cat > /tmp/location-events.json <<'JSON'
[
  { "userId": "00000000-0000-4000-8000-000000000001", "lat": 40.7589, "lon": -73.9851, "proximityKm": 2 },
  { "userId": "00000000-0000-4000-8000-000000000001", "lat": 40.7595, "lon": -73.9848, "proximityKm": 2 }
]
JSON
pnpm tsx services/proximity-alerts/adapters/azure-functions/af2-location-processor/scripts/publish-location-event.ts --file /tmp/location-events.json
```

Flags:
- `--user <uuid>` required unless using `--file`
- `--lat <number>` & `--lon <number>` required unless using `--file`
- `--file <path>` JSON array of events (each object forwarded as message body)
- `--batch-size` (reserved; batching auto-managed currently)
 - `--proximityKm <number>` optional per-event proximity override (single-event mode)
 - `--timestamp <epochMillis>` override event timestamp (single-event mode)

Event shape example:
```json
{ "userId": "<uuid>", "lat": 40.7589, "lon": -73.9851, "proximityKm": 2, "timestamp": 1697000000000 }
```

Notes:
- Script auto-flushes batches when full
- Oversized single events abort with a clear error
- Additional fields (e.g. metadata) are passed through unchanged
 - Legacy field `ts` in input JSON is automatically normalized to `timestamp`

Troubleshooting:
- Missing `EH_CONN` / `EH_LOCATIONS` -> export them
- Authorization errors -> ensure SAS key has Send rights
- Batch size errors -> reduce payload size / remove large fields

You can still use the Azure CLI examples below if preferred.

### Quick Local Event Hub Trigger Test (End-to-End)

This path exercises the full Azure Functions Event Hub trigger instead of calling the processor service directly.

1. Infrastructure
  - Start Postgres + Redis (and run migrations) via compose or the harness script:
    ```bash
    docker compose --profile migrations up -d dev-pg-1 dev-pg-1-create-databases
    docker compose --profile migrations up --build proximity-alerts-migrate
    docker compose --profile proximity-alerts up -d dev-redis-1
    ```
  - (Optional) Cosmos: you can skip real Cosmos during local trigger tests by exporting `SKIP_COSMOS_VERIFY=true` (Cosmos still needs endpoint/key values present to satisfy env validation; keep the sample emulator values or set dummy ones.)

2. Build DI bundle (ensures latest code for handler):
  ```bash
  pnpm build:af2-di
  ```

3. Prepare `local.settings.json`
  - Copy sample if not present: `cp local.settings.sample.json local.settings.json`
  - Replace the placeholder `EH_CONN` with a REAL Event Hubs connection string (namespace-level or hub-level with Send + Listen rights).
  - Ensure `EH_LOCATIONS` matches the actual hub name.
  - Ensure `EH_CONSUMER_GROUP` exists in the hub (create in portal/CLI if needed).
  - REMOVE (or set to `false`) the disable flag line: `"AzureWebJobs.locationProcessor.Disabled": "true"`.
  - Optional tuning (add if absent):
    ```jsonc
    "EH_MAX_BATCH_SIZE": "10",
    "EH_MAX_WAIT_TIME_SEC": "5"
    ```
  - Optional skip Cosmos infra check: add `"SKIP_COSMOS_VERIFY": "true"` (the code reads process env; you can also export in shell).

4. Azurite (for local AzureWebJobsStorage) – ensure it's running if you use `UseDevelopmentStorage=true`:
  ```bash
  # If you have npm azurite installed globally or via npx
  npx azurite --silent &
  ```
  (If you prefer, point `AzureWebJobsStorage` to a real storage account instead.)

5. Start the Functions host (from the function app directory):
  ```bash
  cd services/proximity-alerts/adapters/azure-functions/af2-location-processor
  func start --port 7072
  ```

6. Publish a test location event (in a new terminal):
  ```bash
  export EH_CONN='Endpoint=sb://<namespace>.servicebus.windows.net/;SharedAccessKeyName=RootManageSharedAccessKey;SharedAccessKey=...'
  export EH_LOCATIONS='locations-eh'
  pnpm tsx services/proximity-alerts/adapters/azure-functions/af2-location-processor/scripts/publish-location-event.ts \
    --user 11111111-1111-1111-1111-111111111111 \
    --lat 40.7589 \
    --lon -73.9851 \
    --proximityKm 2
  ```

7. Observe Host Logs
  - Look for: `Executing 'Functions.locationProcessor'`, then processing logs (`Found X incidents ...`).

8. Verify Effects
  - Postgres: perimeter state rows, incidents proximity queries.
  - Redis: `KEYS user:perimeter:*` and `HGETALL user:location:<userId>`.
  - Cosmos (if not skipped): new job documents in `notification_jobs`.

9. Repeat / Batch
  - Use a JSON file with multiple events & the helper script for movement simulation.

10. Graceful Stop
  - Ctrl+C the `func` process; checkpoints (leases) for the consumer group are maintained in Azurite / storage.

#### Common Trigger Test Errors
| Symptom | Cause | Fix |
|---------|-------|-----|
| `Value cannot be null. (Parameter 'connection')` | Missing EH_CONN or name mismatch | Verify `EH_CONN` & hub name in settings |
| `The messaging entity '<hub>' could not be found` | Wrong `EH_LOCATIONS` | Use portal/CLI to confirm hub name |
| `AmqpException: Unauthorized access` | SAS key lacks rights | Regenerate or use RootManageSharedAccessKey / Listen+Send policy |
| No executions, no errors | Disable flag still present / wrong consumer group | Remove disable setting; ensure consumer group exists |
| Stalls with no events | Published to different namespace/hub | Confirm script env matches function settings |

#### Creating a Consumer Group (if needed)
```bash
az eventhubs eventhub consumer-group create \
  --resource-group <rg> \
  --namespace-name <eh-namespace> \
  --eventhub-name locations-eh \
  --name af2-cg
```

#### Scaling / Load Testing Locally
- Increase `EH_MAX_BATCH_SIZE` to pull more events per invocation.
- Lower `EH_MAX_WAIT_TIME_SEC` for faster turnaround while debugging.
- For high-volume tests, pre-generate a batch file with >100 events and publish repeatedly; observe host CPU and DB query timings.

This flow gives you confidence the binding configuration, checkpointing, and DI initialization all function when driven by the real Event Hub trigger.

#### Automation Script
Instead of running the manual steps, you can execute the automated script which performs: infra startup, migrations, settings enablement (removes disable flag), DI build, host startup, event publish, and basic verification.

Run (replace connection string + optionally hub/user/coords):
```bash
pnpm test:proximity:eh-trigger -- \
  --eh-conn "Endpoint=sb://<namespace>.servicebus.windows.net/;SharedAccessKeyName=RootManageSharedAccessKey;SharedAccessKey=<key>" \
  --eh-hub locations-eh \
  --user 11111111-1111-1111-1111-111111111111 \
  --lat 40.7589 --lon -73.9851 --proximityKm 2
```

Flags:
- `--no-install` Skip pnpm install
- `--skip-migrations` Assume schema already applied
- `--keep-host` Leave Functions host running after script ends (log path printed)

The script injects `SKIP_COSMOS_VERIFY=true`; remove or modify afterward if you want a real Cosmos verification.

### Step 1: Enable Event Hub Trigger

Update `local.settings.json`:

```json
{
  "IsEncrypted": false,
  "Values": {
    "AzureWebJobsStorage": "UseDevelopmentStorage=true",
    "FUNCTIONS_WORKER_RUNTIME": "node",
    
    "PG_CONNECTION_STRING": "postgresql://local-admin:local-dev@localhost:5433/proximity",
    "REDIS_URL": "redis://localhost:6379",
    
    "COSMOS_ENDPOINT": "https://your-cosmos-account.documents.azure.com:443/",
    "COSMOS_KEY": "your-cosmos-key",
    "COSMOS_DB": "prox",
    
    "EH_CONN": "Endpoint=sb://your-eh-namespace.servicebus.windows.net/;SharedAccessKeyName=RootManageSharedAccessKey;SharedAccessKey=your-key",
    "EH_LOCATIONS": "locations-eh",
    "EH_CONSUMER_GROUP": "af2-cg",
    
    "PERIMETER_REMINDER_INTERVAL_MS": "1800000"
    
    // Remove this line to enable Event Hub trigger:
    // "AzureWebJobs.locationProcessor.Disabled": "true"
  }
}
```

### Step 2: Send Location Events to Event Hub

#### Option A: Use Azure Event Hubs Explorer

1. Install [Azure Event Hubs Explorer](https://github.com/paolosalvatori/ServiceBusExplorer)
2. Connect to your Event Hub namespace
3. Send location events to the `locations-eh` Event Hub:

```json
{
  "userId": "750e8400-e29b-41d4-a716-446655440001",
  "lat": 40.7589,
  "lon": -73.9851,
  "proximityKm": 2,
  "timestamp": 1697000000000
}
```

#### Option B: Use Azure CLI

```bash
# Install Azure CLI if not already installed
az login

# Send a location event
az eventhubs event send \
  --resource-group your-rg \
  --namespace-name your-eh-namespace \
  --eventhub-name locations-eh \
  --body '{
    "userId": "750e8400-e29b-41d4-a716-446655440001",
    "lat": 40.7589,
    "lon": -73.9851,
    "proximityKm": 2,
    "timestamp": 1697000000000
  }'
```

#### Option C: Use Event Hub Client SDK

Use your preferred tooling or a separate utility repo/script to publish events to the `locations-eh` hub. This repo no longer includes a local sender script.

### Step 3: Monitor Event Processing

Watch the Azure Functions logs to see events being processed:

```bash
# In the terminal where func start is running
# You should see logs like:

[2024-01-15T10:30:00.000Z] Executing 'Functions.locationProcessor' (Reason='EventHub trigger fired', Id=abc123)
[2024-01-15T10:30:00.100Z] Received location events: count=1, partitionId=0
[2024-01-15T10:30:00.200Z] Found 1 incidents within 2km of user 750e8400-e29b-41d4-a716-446655440001
[2024-01-15T10:30:00.300Z] Enqueued entry notification for user 750e8400-e29b-41d4-a716-446655440001 and incident incident-123 (distance 500m)
[2024-01-15T10:30:00.400Z] Successfully processed location events: count=1, partitionId=0
[2024-01-15T10:30:00.500Z] Executed 'Functions.locationProcessor' (Succeeded, Id=abc123, Duration=500ms)
```

### Step 4: Verify End-to-End Results

1. **Check PostgreSQL**: User perimeter state should be updated
2. **Check Redis**: Cache should contain the latest state
3. **Check Cosmos DB**: Notification jobs should be queued
4. **Check Application Insights** (if configured): Custom metrics and logs

### Event Hub Testing Scenarios

#### Scenario 1: High-Volume Testing

Send multiple events rapidly to test batch processing:

```javascript
// Send 100 location events in quick succession
const events = Array.from({ length: 100 }, (_, i) => ({
  body: {
    userId: `user-${i % 10}`, // 10 different users
    lat: 40.7589 + (Math.random() - 0.5) * 0.01,
    lon: -73.9851 + (Math.random() - 0.5) * 0.01,
    proximityKm: 2,
    timestamp: Date.now() + i
  }
}));
```

#### Scenario 2: Partition Testing

Test different partitions by sending events with different partition keys:

```javascript
const events = [
  { body: { userId: 'user-1', ... }, partitionKey: 'partition-1' },
  { body: { userId: 'user-2', ... }, partitionKey: 'partition-2' },
  // ...
];
```

#### Scenario 3: Error Handling

Send malformed events to test error handling:

```javascript
const malformedEvents = [
  { body: { userId: 'user-1' } }, // Missing lat/lon
  { body: { lat: 40.7589, lon: -73.9851 } }, // Missing userId
  { body: { userId: 'user-1', lat: 'invalid', lon: -73.9851 } }, // Invalid lat
];
```

### Troubleshooting Event Hub Testing

**Events not being received:**
- Verify Event Hub connection string and name
- Check consumer group exists: `af2-cg`
- Ensure Event Hub has proper permissions
- Check Azure Functions logs for connection errors

**Events received but not processed:**
- Verify PostgreSQL and Redis connections
- Check incident data exists in database
- Review function logs for processing errors
- Ensure migrations ran successfully

**Performance issues:**
- Monitor Event Hub metrics in Azure Portal
- Check function execution duration
- Verify batch size settings (`EH_MAX_BATCH_SIZE`)
- Monitor database connection pool usage

### Run locally with Azure Functions Core Tools

Prerequisites (macOS):

- Node.js 18 or 20 (Functions v4 does not support Node 24)
- Azure Functions Core Tools v4

Steps:

```bash
# 1) Ensure Node 18 or 20 is active
nvm install 20
nvm use 20
node -v  # should be v20.x

# 2) Install Core Tools (Homebrew)
brew tap azure/functions
brew install azure-functions-core-tools@4

# 3) Create local settings
cd services/proximity-alerts/adapters/azure-functions/af2-location-processor
[ ! -f local.settings.json ] && cp local.settings.sample.json local.settings.json

# Optionally disable the Event Hub trigger locally until EH settings are valid
# Add to local.settings.json -> Values: "AzureWebJobs.locationProcessor.Disabled": "true"

# 4) Start the host (use --port if 7071 is busy)
func start --port 7072
```

Notes:
- To enable the Event Hub trigger, set valid `EH_CONN`, `EH_LOCATIONS`, and `EH_CONSUMER_GROUP` in `local.settings.json` and remove the disable flag.
- If the listener fails with DNS errors, verify your Event Hubs namespace is reachable from your network/VPN.
- If you see an incompatibility message for Node 24, switch to Node 18/20.

## Docker-Based End-to-End AF2 Test Plan

Because the Event Hub trigger cannot be invoked directly via HTTP, choose one of these layers depending on fidelity vs speed:

### 1. In-Container Harness (fast iteration)
Run logic inside the AF2 container without needing Event Hub infra.

```bash
docker compose --profile proximity-alerts up -d dev-pg-1 dev-pg-1-create-databases dev-redis-1 proximity-alerts-migrate
docker compose --profile proximity-alerts up -d --build proximity-alerts-af2

docker exec -it horizon-platform-proximity-alerts-af2 bash -lc 'node - <<"EOF"\n(async () => {\n  const { createProximityAlertsContainer } = require("/workspace/services/proximity-alerts/adapters/azure-functions/af2-location-processor/dist/di.js");\n  const c = await createProximityAlertsContainer();\n  const events = [{ body: { userId: "550e8400-e29b-41d4-a716-446655440011", lat: 40.7589, lon: -73.9851, proximityKm: 2, timestamp: Date.now() } }];\n  await c.locationProcessorService.processLocationEvents(events, { partitionId: "local-test" });\n  console.log("Processed sample event");\n})();\nEOF'
```

### 2. Host Harness
Use existing script (adjust to generate custom batches):
```bash
pnpm run run:location-processor
```

### 3. Full Trigger Path
Remove the disable flag and send real events via Azure CLI / SDK once Event Hub infra is provisioned.

### Future CI Integration Test (Recommended)
Create a Vitest suite using Testcontainers (Postgres + Redis) that:
1. Runs Flyway migrations.
2. Seeds incidents.
3. Invokes `locationProcessorService.processLocationEvents` for scenarios (entry, reminder, exit, dedup).
4. Asserts DB + Redis state and mocks Cosmos enqueue calls.

### Known Inconsistencies & Fixes

| Issue | Previous | Resolution |
|-------|----------|------------|
| Duplicate catch-up env vars | Listed twice | Second listing replaced with note |
| Build path docs | Standardized on `../dist/di.js` | Docs updated to reflect current handler |
| Multiple Dockerfiles | Ambiguous usage | Clarified active vs legacy; removed legacy |
| Container name references | Mixed short names | Normalized to actual compose names |
| Missing harness guidance | Not documented | Added 3-tier test plan |
| Node versions | Root package targets >=22; Functions uses 20 | Emphasized Node 20 compatibility for AF2 |

## CI/CD Deployment (Example)

1. Build and push the AF2 image (using `services/proximity-alerts/Dockerfile.af2`)
2. Run Flyway migrations using `Dockerfile.proximity-alerts-migrations`
3. Deploy the AF2 image to your Azure Functions container app

### Sample Build Commands

```bash
# in repo root
export IMAGE=ghcr.io/your-org/proximity-alerts-af2:$(git rev-parse --short HEAD)

# build AF2 image
docker build -f services/proximity-alerts/adapters/azure-functions/af2-location-processor/Dockerfile.af2 -t $IMAGE .

docker push $IMAGE
```

### Deploy to Azure (Container)

- Create an Azure Function App configured for custom container
- Set App Settings (env vars) to match the ones listed above
- Point the Function App to the pushed AF2 image ($IMAGE)

## Handler Details

- Code-first: `index.js` registers the Event Hub trigger (env: `EH_CONN`, `EH_LOCATIONS`, `EH_CONSUMER_GROUP`). No `function.json` is used.
- `index.js` uses pino for structured logging, imports the DI bundle from `./dist/di.js`, and registers the Event Hub trigger. If you change the bundling location, update the require path accordingly.

## Reusing Modules

- pnpm workspaces are used to install monorepo dependencies once
- Only required TS in `services/proximity-alerts` is transpiled and made available to the function
- Compiled modules needed by the function are bundled into `/dist`. The handler expects `../dist/di.js`.

## Testing

- Tests are co-located in the respective domains (existing domain tests remain)
- For `af2-location-processor`, unit tests live near `index.js` (see `handler.spec.ts`)
- **Perimeter state service includes comprehensive unit tests** covering:
  - Entry detection (outside → inside)
  - Exit detection (inside → outside)
  - Reminder logic (stay inside, time elapsed)
  - Multiple incidents independently
  - Edge cases and error handling

### Integration Test (Testcontainers)

A focused integration test spins up ephemeral PostGIS + Redis containers (via Testcontainers), runs migrations, stubs Cosmos + Event Hubs, and exercises `locationProcessorService.processLocationEvents` end‑to‑end.

Run it (from repo root or with pnpm filter):

```bash
pnpm --filter @intterra/proximity-alerts-service test:integration
```

What it validates:
1. Migrations succeed on a real PostGIS instance
2. Incident seeding + perimeter query returns nearby incident
3. Location processor flow reaches perimeter detection without external Cosmos/Event Hub infra
4. Graceful teardown (no unhandled errors)

Environment gates used in test:
- `SKIP_COSMOS_VERIFY=true` to bypass infrastructure checks
- Cosmos methods (`shouldEnqueue`, `enqueueNotification`) are stubbed to avoid auth/network

Add more scenarios by copying `__tests__/integration/location-processor.integration.spec.ts` and seeding additional incidents / events.

## How It Works

### Location Event Processing Flow

1. **Location Event Received**: Azure Function AF2 receives location events from Event Hub
2. **Incident Discovery**: Service finds active incidents within proximity of user location
3. **Perimeter Check**: For each incident, determines if user is inside/outside based on incident's `radius_meters`
4. **State Transition Detection**: Compares current state with previous state to detect:
   - `outside → inside` (entry)
   - `inside → outside` (exit) 
   - `inside → inside` (stay)
   - `outside → outside` (stay)
5. **Notification Decision**: Determines if notification should be sent:
   - Always notify on entry
   - Send reminder if user stays inside and reminder interval has elapsed
   - No notification on exit (per requirements)
6. **State Update**: Updates user perimeter state in both PostgreSQL and Redis
7. **Notification Enqueue**: Queues notification job in Cosmos DB if needed

8. **Centralized Dedup + Queueing**: Transitions with `shouldNotify` are batched and passed through a final dedup check against `notification_history` and in-flight `notification_jobs` before enqueueing.

### Optional: Mixed Event Routing

- When `ENABLE_LOI_EVENTS_IN_LOCATION_STREAM=true`, the Event Hub-triggered processor validates each message as `LocationEvent` first; if that fails, it tries `LoiUpdateEvent`. Valid LOI updates are routed to `LoiUpdateProcessorService.processLoiUpdate` without needing a separate Function.

### Catch-Up Guardrail

- Maintains `user:catchup:{userId}` in Redis with `lat`, `lon`, and `timestamp`.
- On each location event, if either significant movement or elapsed time exceeds configured thresholds, runs a targeted PostGIS `ST_DWithin` query for recent incidents since last catch-up and processes transitions/notifications.

### Redis Sharded User Locations (Geohash)

- User locations are written to sharded GeoSets by geohash prefix: `user_locations:{geohashPrefix}`.
- Precision is controlled by `USER_LOCATIONS_GEOHASH_PRECISION` (default 5). The legacy global `user:locations` GeoSet is no longer written.

### RGI Lookup on LOI Update

- On LOI enable/upsert, use `reverse_geofence_index` to fetch precomputed incident candidates for `(loiId, userId)`, hydrate incidents, evaluate transitions, and enqueue notifications if eligible.
- Entry point: `LoiUpdateProcessorService.processLoiUpdate(event)`.

### Centralized Dedup + Queueing

- Entry point used by processors: `NotificationQueueService.enqueueTransitions([...])`
- Performs final deduplication via `CosmosService.shouldEnqueue` and writes to `notification_jobs`

### State Management

- **PostgreSQL**: Source of truth for user perimeter states
- **Redis**: Fast cache for state lookups with 7-day TTL
- **Fallback**: If Redis cache miss, falls back to PostgreSQL and updates cache

### Performance Considerations

- Uses PostGIS spatial functions for efficient distance calculations
- Redis caching minimizes database queries
- Batch processing of multiple incidents per user
- Configurable reminder intervals to prevent notification spam

### Troubleshooting

### General Issues
- If the function cannot resolve compiled modules, ensure `pnpm build:af2-di` produced `services/proximity-alerts/adapters/azure-functions/af2-location-processor/dist/di.js` and the handler path `../dist/di.js` is correct.
- Verify environment variables (Event Hub connection/name/consumer group) are set in the container/app settings
- If the Functions host logs mention `Functions.locationProcessor` and the listener fails with DNS errors, the Event Hubs namespace in `EH_CONN` is not reachable or invalid.
- If you see `Incompatible Node.js version (v24.x)`, select Node 18/20 before running Functions v4.

### Perimeter Check Issues
- **No perimeter notifications**: Check that incidents have valid `radius_meters` values and are marked as active
- **Missing state updates**: Verify PostgreSQL connection and Redis connectivity
- **Duplicate notifications**: Check `PERIMETER_REMINDER_INTERVAL_MS` setting and Cosmos DB notification history
- **Performance issues**: Monitor Redis cache hit rates and PostgreSQL query performance
- **State inconsistencies**: Check Redis TTL settings and ensure proper fallback to PostgreSQL

### Debugging Perimeter State
- Check Redis keys: `user:perimeter:{userId}:{incidentId}`
- Query PostgreSQL: `SELECT * FROM proximity.user_perimeter_state WHERE user_id = '...'`
- Review AF2 logs for perimeter transition messages
- Verify incident data: `SELECT incident_id, radius_meters FROM proximity.incidents WHERE status = 'active'`

## Deploying the AF2 Docker Image as an Azure Function (Custom Container)

The AF2 Location Processor runs as a custom Linux container on the Azure Functions platform. Below are end‑to‑end steps using Azure Container Registry (ACR) and the Azure CLI.

### 1. Prerequisites

- Azure CLI logged in: `az login`
- Sufficient permissions to create ACR, Resource Group, and Function App
- Subscription selected: `az account set --subscription <SUBSCRIPTION_ID>`
- Docker installed locally (for build & push)
- (Optional) Application Insights workspace or let Azure create one automatically

### 2. Environment Variables (Local Shell)

Decide on a few names:
```bash
RG=horizon-prox-dev
LOC=eastus
ACR_NAME=horizonproxacr$RANDOM   # must be globally unique
IMAGE_REPO=proximity-alerts-af2
IMAGE_TAG=$(git rev-parse --short HEAD)
FULL_IMAGE="${ACR_NAME}.azurecr.io/${IMAGE_REPO}:${IMAGE_TAG}"
STORAGE_NAME=proxfuncstore$RANDOM   # globally unique
PLAN_NAME=prox-func-plan
FUNC_NAME=prox-af2-location-processor
```

### 3. Create Resource Group & ACR
```bash
az group create -n "$RG" -l "$LOC"
az acr create -n "$ACR_NAME" -g "$RG" --sku Basic --admin-enabled true
az acr login -n "$ACR_NAME"
```

### 4. Build & Push the Image
From repo root:
```bash
docker build -f services/proximity-alerts/adapters/azure-functions/af2-location-processor/Dockerfile.af2 -t "$FULL_IMAGE" .
docker push "$FULL_IMAGE"
```

### 5. Create Storage Account (Required for Function State)
```bash
az storage account create -n "$STORAGE_NAME" -g "$RG" -l "$LOC" --sku Standard_LRS --kind StorageV2
```

### 6. Create a Linux Consumption (or Premium) Plan (Optional If Using Elastic Premium)
For Consumption (Y1) plan is implicit; for Elastic Premium:
```bash
# Example for Elastic Premium (adjust if using Consumption)
az functionapp plan create -g "$RG" -n "$PLAN_NAME" --location "$LOC" --number-of-workers 1 --sku EP1 --is-linux
```

### 7. Create the Function App (Custom Container)
```bash
az functionapp create \
  -g "$RG" \
  -p "$PLAN_NAME" \
  -n "$FUNC_NAME" \
  -i "$FULL_IMAGE" \
  --storage-account "$STORAGE_NAME" \
  --functions-version 4 \
  --os-type Linux
```

If using Consumption instead of EP:
```bash
az functionapp create -g "$RG" -n "$FUNC_NAME" --storage-account "$STORAGE_NAME" --consumption-plan-location "$LOC" --runtime node --functions-version 4 --deployment-container-image-name "$FULL_IMAGE"
```

### 8. Configure App Settings

Populate the required environment variables (adjust values as needed):
```bash
az functionapp config appsettings set -g "$RG" -n "$FUNC_NAME" --settings \
  FUNCTIONS_WORKER_RUNTIME=node \
  NODE_ENV=production \
  EH_CONN="<EventHubConnectionString>" \
  EH_LOCATIONS="locations-eh" \
  EH_CONSUMER_GROUP="af2-cg" \
  PG_CONNECTION_STRING="<postgres-conn>" \
  REDIS_URL="<redis-url>" \
  COSMOS_ENDPOINT="<cosmos-endpoint>" \
  COSMOS_KEY="<cosmos-key>" \
  COSMOS_DB=prox \
  PERIMETER_REMINDER_INTERVAL_MS=1800000 \
  CATCHUP_MIN_DISTANCE_METERS=200 \
  CATCHUP_MIN_INTERVAL_MS=300000 \
  USER_LOCATIONS_GEOHASH_PRECISION=5
```

Disable the function (deployment hardening) until validation, if desired:
```bash
az functionapp config appsettings set -g "$RG" -n "$FUNC_NAME" --settings AzureWebJobs.locationProcessor.Disabled=true
```

### 9. Grant ACR Pull Permissions (If Not Using Admin User)
For managed identity approach:
```bash
PRINCIPAL_ID=$(az functionapp identity assign -g "$RG" -n "$FUNC_NAME" --query principalId -o tsv)
ACR_ID=$(az acr show -n "$ACR_NAME" -g "$RG" --query id -o tsv)
az role assignment create --assignee "$PRINCIPAL_ID" --scope "$ACR_ID" --role "AcrPull"
```

If you used `--admin-enabled true` on ACR, Azure Functions will use the image reference with embedded credentials; using managed identity + `AcrPull` is preferred for production.

### 10. Update to a New Image Version
After pushing a new tag, point the Function App to it:
```bash
NEW_TAG=$(git rev-parse --short HEAD)
NEW_IMAGE="${ACR_NAME}.azurecr.io/${IMAGE_REPO}:${NEW_TAG}"
docker build -f services/proximity-alerts/adapters/azure-functions/af2-location-processor/Dockerfile.af2 -t "$NEW_IMAGE" .
docker push "$NEW_IMAGE"
az functionapp config container set -g "$RG" -n "$FUNC_NAME" --docker-custom-image-name "$NEW_IMAGE"
```

### 11. Enable the Event Hub Trigger
```bash
az functionapp config appsettings delete -g "$RG" -n "$FUNC_NAME" --setting-names AzureWebJobs.locationProcessor.Disabled
```

### 12. (Optional) Deployment Slots
Create a staging slot for safe rollouts:
```bash
az functionapp deployment slot create -g "$RG" -n "$FUNC_NAME" --slot staging
az functionapp config container set -g "$RG" -n "$FUNC_NAME" --slot staging --docker-custom-image-name "$NEW_IMAGE"
az functionapp config appsettings set -g "$RG" -n "$FUNC_NAME" --slot staging --settings SLOT_SETTING=staging
```
Swap when validated:
```bash
az functionapp deployment slot swap -g "$RG" -n "$FUNC_NAME" --slot staging --target-slot production
```

### 13. Monitoring & Observability
Attach Application Insights (if not automatically provisioned):
```bash
az monitor app-insights component create -g "$RG" -l "$LOC" -a prox-af2-ai
INSTRUMENTATION_KEY=$(az monitor app-insights component show -g "$RG" -a prox-af2-ai --query instrumentationKey -o tsv)
az functionapp config appsettings set -g "$RG" -n "$FUNC_NAME" --settings APPINSIGHTS_INSTRUMENTATIONKEY=$INSTRUMENTATION_KEY
```
Check logs:
```bash
az functionapp log tail -g "$RG" -n "$FUNC_NAME"
```

### 14. Recommended Production Hardening

- Use Key Vault + `AzureWebJobsSecretStorageType=keyvault` (or store secrets in Key Vault and reference via `@Microsoft.KeyVault(SecretUri=...)`)
- Enable `WEBSITE_RUN_FROM_PACKAGE=0` (default for custom containers) and keep image lean
- Set conservative connection pool sizing for Postgres based on plan SKU
- Add Health probe function (HTTP trigger) if you need external readiness checks
- Configure autoscale rules (Elastic Premium) based on CPU / Event Hub lag metrics
- Use deployment slots for zero-downtime updates
- Turn on `FUNCTIONS_EXTENSION_VERSION=~4` to pin to major runtime line

### 15. Tear Down (Cleanup)
```bash
az group delete -n "$RG" --yes --no-wait
```

### Quick Summary
1. Build & push image to ACR
2. Create storage, plan (if needed), and Function App referencing image
3. Set app settings / secrets
4. (Optional) Disable trigger until verified
5. Enable trigger & monitor logs
6. Iterate by building new tag and updating container config

This section centralizes deployment guidance; adapt naming conventions or regions per environment (dev/stage/prod).

## Post-Deployment: Triggering the Event Hub to Test AF2

After the Function App is deployed and the container is running, use these steps to validate end‑to‑end processing via the live Event Hub trigger.

### 1. Confirm Function is Running
```bash
az functionapp show -g "$RG" -n "$FUNC_NAME" --query state
az functionapp deployment list-publishing-profiles -g "$RG" -n "$FUNC_NAME" -o table | head -n 5
```

### 2. Tail Logs (In One Terminal)
```bash
az functionapp log tail -g "$RG" -n "$FUNC_NAME"
```
Look for log lines similar to:
```
Executing 'Functions.locationProcessor' (Reason='EventHub trigger fired' ...)
Received location events: count=1
Found X incidents within ...
Successfully processed location events: count=1
```

### 3. Obtain Event Hub Credentials (If Needed)
If you don’t already have the Event Hub connection string or SAS key:
```bash
EH_NS=<eventhub-namespace>
EH_RG=<eventhub-resource-group>
az eventhubs namespace authorization-rule keys list \
  --resource-group "$EH_RG" \
  --namespace-name "$EH_NS" \
  --name RootManageSharedAccessKey --query primaryConnectionString -o tsv
```
Confirm the hub exists:
```bash
az eventhubs eventhub show -g "$EH_RG" -n locations-eh --namespace-name "$EH_NS" --query name
```

### 4. Send a Single Test Location Event (CLI)
```bash
az eventhubs event send \
  --resource-group "$EH_RG" \
  --namespace-name "$EH_NS" \
  --eventhub-name locations-eh \
  --body '{"userId":"00000000-0000-4000-8000-000000000001","lat":40.7589,"lon":-73.9851,"proximityKm":2,"timestamp":'$(date +%s000)'}'
```

### 5. Sample LOI Update Event (If Mixed Routing Enabled)
Requires `ENABLE_LOI_EVENTS_IN_LOCATION_STREAM=true` in app settings.
```bash
az eventhubs event send \
  --resource-group "$EH_RG" \
  --namespace-name "$EH_NS" \
  --eventhub-name locations-eh \
  --body '{"eventType":"upsert","loiId":"<loi-uuid>","userId":"00000000-0000-4000-8000-000000000001","lat":40.7589,"lon":-73.9851,"radiusMeters":1000,"enabled":true,"timestamp":'$(date +%s000)'}'
```

### 6. Batch Send (Distance Variation)
Send a sequence of points to simulate movement:
```bash
for d in 0 0.0005 0.001 0.002; do \
  LAT=$(python - <<EOF\nbase=40.7589\nprint(base+$d)\nEOF); \
  az eventhubs event send --resource-group "$EH_RG" --namespace-name "$EH_NS" --eventhub-name locations-eh \
    --body "{\"userId\":\"00000000-0000-4000-8000-000000000001\",\"lat\":$LAT,\"lon\":-73.9851,\"proximityKm\":2,\"timestamp\":$(date +%s000)}"; \
  sleep 1; \
done
```

### 7. Validate Downstream State
PostgreSQL (state transitions):
```bash
psql "$PG_CONNECTION_STRING" -c "SELECT user_id, incident_id, is_inside, entered_at, last_notified_at, notification_count FROM proximity.user_perimeter_state ORDER BY updated_at DESC LIMIT 10;"
```
Redis (cache):
```bash
redis-cli -u "$REDIS_URL" KEYS user:perimeter:* | head -n 5
```
Cosmos (notification_jobs) – use Data Explorer or SDK to query by userId/incidentId.

### 8. Observability (App Insights Query)
If Application Insights is attached, run a Kusto query for recent executions:
```text
traces
| where timestamp > ago(15m)
| where message has "locationProcessor" and message has "Successfully processed location events"
| project timestamp, message, customDimensions
| order by timestamp desc
```

### 9. Common Post-Deployment Issues
| Symptom | Likely Cause | Action |
|---------|--------------|--------|
| No function executions | Disabled trigger / wrong consumer group | Confirm `AzureWebJobs.locationProcessor.Disabled` absent; verify `EH_CONSUMER_GROUP` matches hub consumer group |
| Function errors resolving DB | Firewall / wrong connection string | Test connectivity from temp busybox container in same VNet/region |
| High cold start latency | Consumption plan cold starts | Consider Elastic Premium or prewarm slots |
| Duplicate reminders | Interval misconfigured or clock skew | Verify `PERIMETER_REMINDER_INTERVAL_MS` and inspect state timestamps |

### 10. Rollback Strategy
- Maintain previous image tag; rollback via:
```bash
az functionapp config container set -g "$RG" -n "$FUNC_NAME" --docker-custom-image-name "$PREVIOUS_IMAGE"
```
- For slot deployments, perform a swap back.

### 11. Automation Tip
In CI, emit the image tag to a variable group and run a post-deploy smoke test script that sends one location event and asserts a state row exists within N seconds.

---
This post-deployment section focuses on validating the production (or staging) environment with real Event Hub traffic after the containerized Function is live.
