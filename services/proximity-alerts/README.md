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
