# AF2: Location Processor (Azure Functions)

This Azure Function processes location events and optional Location of Interest (LOI) updates from Event Hubs, then delegates processing to the proximity-alerts services for real-time proximity detection.

## Prerequisites

- Docker Desktop running (for containerized builds)
- Node.js 20+ (for local development)
- pnpm workspace setup

## Build Docker Image

**Location:** Project root

Builds the Azure Function container image with platform compatibility for Apple Silicon:
```bash
pnpm -w -F @intterra/proximity-alerts-af2-location-processor docker:build
```

This command:
- Builds for `linux/amd64` platform (compatible with Azure Functions)
- Creates image tagged as `horizon/proximity-af2:dev`
- Includes all workspace dependencies and builds

## Run via Docker Compose

**Location:** Project root

Starts the Azure Function container along with required services:
```bash
docker compose --profile proximity-alerts up proximity-alerts-af2
```

This starts the function with all dependent services (PostgreSQL, Redis, Azurite).

## Local Development

**Location:** AF2 directory (`services/proximity-alerts/azure-functions/af2-location-processor/`)

Run the Azure Function locally using Azure Functions Core Tools:
```bash
pnpm start
```

**Requirements:**
- Ensure `local.settings.json` has required settings (Event Hub connection strings, database URLs, etc.)
- Azure Functions Core Tools installed (`npm install -g azure-functions-core-tools@4 --unsafe-perm true`)

## Run Tests

**Location:** AF2 directory (`services/proximity-alerts/azure-functions/af2-location-processor/`)

Execute unit tests using Vitest:
```bash
pnpm test
```

## End-to-End Local Testing

**Location:** Project root

Runs comprehensive integration tests without requiring Event Hub connectivity. This script seeds test data and validates the entire processing pipeline:

```bash
node services/proximity-alerts/azure-functions/af2-location-processor/scripts/run-location-processor-local.ts
```

**Test Data Format:**
The script sends location events in this format:
```ts
[
  { body: { userId, lat: 37.7899, lon: -122.4001, proximityKm: 2, timestamp: Date.now() } },
  { body: { userId, lat: 37.7928, lon: -122.4075, proximityKm: 2, timestamp: Date.now() + 60_000 } },
  { body: { loiId, userId, lat: 37.7899, lon: -122.4001, radiusMeters: 1000, enabled: true, eventType: 'upsert' } }
]
```

**Environment Variables Set:**
- `CATCHUP_MIN_DISTANCE_METERS=200`
- `CATCHUP_MIN_INTERVAL_MS=300000`
- `USER_LOCATIONS_GEOHASH_PRECISION=5`
- `ENABLE_LOI_EVENTS_IN_LOCATION_STREAM=true`

**Validation Checks:**
- PostgreSQL `proximity.user_perimeter_state` table updates
- Redis user state and sharded geosets
- Cosmos DB enqueue deduplication

## Send Events to Event Hub (Optional)

**Location:** Project root

For testing with actual Event Hub infrastructure, uncomment the helper in `scripts/send-location-events.js` and run:

```bash
EH_CONN="<connection_string>" EH_LOCATIONS="<hub_name>" USER_ID="TEST_USER_1" PROXIMITY_KM=2 \
node services/proximity-alerts/azure-functions/af2-location-processor/scripts/send-location-events.js
```

**Required Environment Variables:**
- `EH_CONN`: Event Hub connection string
- `EH_LOCATIONS`: Event Hub name for location events
- `USER_ID`: Test user identifier
- `PROXIMITY_KM`: Proximity radius in kilometers

## Logging

The function uses structured logging via `pino` for consistent, searchable log output.

**Configuration:**
- Set `LOG_LEVEL` environment variable to control verbosity (e.g., `debug`, `info`, `warn`, `error`)
- Logs include partition and correlation metadata when available
- JSON format for easy parsing and analysis

**Log Levels:**
- `debug`: Detailed processing information
- `info`: General function execution events
- `warn`: Non-critical issues
- `error`: Critical errors requiring attention
