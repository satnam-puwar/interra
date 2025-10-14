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
  - `locationProcessor/` — AF2 handler (`index.js`) and binding (`function.json`)
  - `host.json`, `package.json`
  - co-located tests, e.g. `locationProcessor/index.spec.ts`
- `app/` — infrastructure services (Redis, Cosmos, DB, Event Hub), proximity services, **perimeter state service**
- `domain/` — validation and domain rules, **user perimeter state interfaces**
- `infrastructure/database/` — Flyway migrations and seed SQL, **user perimeter state schema**
- `types/` — shared DTOs and type aliases, **perimeter notification types**
- `Dockerfile.af2` — build AF2 container image with pnpm
- `Dockerfile.proximity-alerts-migrations` — Flyway container for DB migrations

## Key Decisions

- Distance calculations use PostGIS functions in queries; Haversine helpers removed.
- No Fastify API; only AF2 function is deployed.
- Handler is JavaScript (`index.js`) for simple Azure Functions hosting; TS sources used by AF2 are transpiled into CommonJS and copied under `/_compiled`.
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

### Catch-Up and Sharding Configuration
- `CATCHUP_MIN_DISTANCE_METERS` — Movement threshold in meters to trigger catch-up (default: 200)
- `CATCHUP_MIN_INTERVAL_MS` — Time threshold in ms to trigger catch-up (default: 300000)
- `USER_LOCATIONS_GEOHASH_PRECISION` — Geohash precision for sharded user location GeoSets (default: 5)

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

## Notification Types

The service supports three types of perimeter notifications:

- **`entry`**: Sent when a user enters an incident perimeter
- **`reminder_inside`**: Periodic reminders sent while user remains inside perimeter
- **`exit`**: Tracked when user exits perimeter (notifications disabled per requirements)

## Build Overview

The AF2 image is built from the monorepo using pnpm:

1. Install workspace dependencies via pnpm at repo root
2. Transpile only required TS modules from `services/proximity-alerts` into CommonJS using `tsconfig.af2.json` → `af2-dist`
3. Copy the Azure Function app (`azure-functions/af2-location-processor/`) to `/home/site/wwwroot`
4. Copy the compiled CommonJS outputs to `/home/site/wwwroot/_compiled`
5. Start the Azure Functions host

See `services/proximity-alerts/Dockerfile.af2` for the full steps.

## Migrations (Flyway)

- SQL lives under `services/proximity-alerts/infrastructure/database/migrations`
- The Flyway image is configured by `services/proximity-alerts/Dockerfile.proximity-alerts-migrations`
- Use the existing compose target `proximity-alerts-migrate` (see root `docker-compose.yml`)

### Local Migrations

```bash
# Start database and create databases
docker compose --profile migrations up --build dev-pg-1 dev-pg-1-create-databases

# Run proximity-alerts migrations
docker compose --profile migrations up --build proximity-alerts-migrate
```

## Local Development - AF2

```bash
# Build and run only AF2 (uses Azure Functions host on port 80 in container)
docker compose --profile proximity-alerts up --build proximity-alerts-af2
```

## Testing Locally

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
cd services/proximity-alerts/azure-functions/af2-location-processor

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

# Start the Azure Functions host
func start --port 7072
```

### Step 6: Local Testing Helper (Optional)

For quick local validation without the Functions host, you can build the DI bundle and run a small script that exercises the location processor.

1) Build the compiled DI bundle used by the AF2 handler:

```bash
npx esbuild services/proximity-alerts/di.ts \
  --bundle --platform=node --format=cjs \
  --outfile=services/proximity-alerts/azure-functions/af2-location-processor/_compiled/di.js \
  --tsconfig=services/proximity-alerts/tsconfig.json
```

2) Load `local.settings.json` env and run your local node script (replace `your-script.js`):

```bash
node -e "const fs=require('fs');const p='services/proximity-alerts/azure-functions/af2-location-processor/local.settings.json';const j=JSON.parse(fs.readFileSync(p,'utf8'));for(const [k,v] of Object.entries(j.Values||{}))process.env[k]=v;require('./services/proximity-alerts/azure-functions/af2-location-processor/locationProcessor/index.js');"
```

### Step 7: Verify Results

#### Check PostgreSQL State

```bash
# Connect to database
docker exec -it dev-pg-1 psql -U local-admin -d proximity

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

Set in `services/proximity-alerts/azure-functions/af2-location-processor/local.settings.json` → Values:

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
cd services/proximity-alerts/azure-functions/af2-location-processor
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
cd services/proximity-alerts/azure-functions/af2-location-processor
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

## CI/CD Deployment (Example)

1. Build and push the AF2 image (using `services/proximity-alerts/Dockerfile.af2`)
2. Run Flyway migrations using `Dockerfile.proximity-alerts-migrations`
3. Deploy the AF2 image to your Azure Functions container app

### Sample Build Commands

```bash
# in repo root
export IMAGE=ghcr.io/your-org/proximity-alerts-af2:$(git rev-parse --short HEAD)

# build AF2 image
docker build -f services/proximity-alerts/Dockerfile.af2 -t $IMAGE .

docker push $IMAGE
```

### Deploy to Azure (Container)

- Create an Azure Function App configured for custom container
- Set App Settings (env vars) to match the ones listed above
- Point the Function App to the pushed AF2 image ($IMAGE)

## Handler Details

- `azure-functions/af2-location-processor/locationProcessor/function.json` binds to Event Hub (`EH_CONN`, `EH_LOCATIONS`, `EH_CONSUMER_GROUP`)
- `index.js` uses pino for structured logging and can import compiled modules from `/_compiled`
  - Example: `require('../../_compiled/domain/events/validators.js')`

## Reusing Modules

- pnpm workspaces are used to install monorepo dependencies once
- Only required TS in `services/proximity-alerts` is transpiled and made available to the function
- You can import any compiled module via `require('../../_compiled/...')` from the function handler

## Testing

- Tests are co-located in the respective domains (existing domain tests remain)
- For `af2-location-processor`, consider adding unit tests near `locationProcessor/index.js`
- **Perimeter state service includes comprehensive unit tests** covering:
  - Entry detection (outside → inside)
  - Exit detection (inside → outside)
  - Reminder logic (stay inside, time elapsed)
  - Multiple incidents independently
  - Edge cases and error handling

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

## Troubleshooting

### General Issues
- If the function cannot resolve compiled modules, ensure the `af2-dist` folder was generated and copied to `/_compiled` at build time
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
