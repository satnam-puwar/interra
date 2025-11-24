# Proximity Alerts Service

The Proximity Alerts service provides real-time location-based incident notifications through the AF2 Azure Function. It processes user location events from Azure Service Bus and detects when users enter, exit, or remain within incident perimeters, triggering appropriate notifications.

The service uses a multi-layered architecture with PostgreSQL for data persistence, Redis for performance caching, and Cosmos DB for notification queuing, ensuring reliable and scalable proximity detection.

## Quick Start

- **[Architecture Guide](docs/ARCHITECTURE.md)** - DDD architecture, type safety, and design patterns
- **[Standards Compliance](docs/STANDARDS-COMPLIANCE.md)** - Phase 1.1 standards and best practices
- **[Development Guide](docs/DEVELOPMENT-GUIDE.md)** - How to contribute and add features
- AF2 Features — see the "AF2 Location Processor Features" section below
- **[Data Flow](docs/DATA-FLOW.md)** - Architecture and data storage explanation
- **[Local Testing](docs/LOCAL-TESTING.md)** - Comprehensive local testing guide (all approaches)
- **[Azure Deployment](docs/DEPLOYMENT-AZURE.md)** - Production deployment guide

## Directory Structure

```
services/proximity-alerts/
├── adapters/                            # External interface adapters
│   └── azure-functions/
│       └── af2-location-processor/
│           ├── index.ts                 # Azure Functions v4 (code‑first) Service Bus queue trigger
│           ├── host.json                # Functions host configuration
│           └── Dockerfile.af2           # AF2 container image
├── app/                                 # Application services and utilities
│   ├── services/                        # Core business logic services
│   │   ├── location-processor.service.ts
│   │   ├── perimeter-state.service.ts
│   │   ├── notification-queue.service.ts
│   │   └── cosmos.service.ts
│   └── utils/
├── domain/                              # Domain models and interfaces
│   ├── events/
│   ├── interfaces/
│   └── types/
├── infrastructure/                      # Repositories, DB, and external clients
│   ├── database/
│   │   └── migrations/
│   └── repositories/
├── docs/                                # Service documentation
├── di.ts                                # Dependency injection composition root
└── README.md                            # This file
```

Tests are co‑located next to source files using the pattern `*.spec.ts`.

## Key Features

- **Static Incident Perimeter Check**: Entry/exit detection with configurable reminders
- **Dynamic Catch-Up Guardrail**: Intelligent query optimization for performance
- **Geohash-Sharded Storage**: Scalable user location management
- **Centralized Notification Queue**: Reliable deduplication and delivery
- **Multi-Layer Architecture**: PostgreSQL + Redis + Cosmos DB for optimal performance

## AF2 Location Processor Features

The AF2 (Azure Function 2) Location Processor is the core component of the proximity alerts service, providing real-time location event processing and incident perimeter detection capabilities.

### Architecture

- Event Boundary: Receives events from Azure Service Bus queue with string IDs
- Type Conversion: Converts string IDs to UUID types for internal processing
- Application Layer: Orchestrates multiple services for location processing
- Infrastructure: Uses PostgreSQL (PostGIS), Redis, and Cosmos DB

### Type Safety

- Zero `any` in production code
- UUID types internally; strings only at queue/DB boundaries
- Helper functions convert string ↔ UUID

### Technical Features

- Azure Functions v4 code-first model (Service Bus queue trigger)
- Batched processing
- DI container lazy initialization
- Containerized deployment (multi-stage Docker build)

### Business Features

- Static incident perimeter checks (entry/exit/stay + reminders)
- Dynamic catch-up guardrail (movement/time thresholds)
- Geohash-sharded user locations in Redis
- RGI-based fast incident lookups for LOI updates
- Centralized notification deduplication + queueing

### Selected Configuration

- SB_CONN, SB_LOCATIONS_QUEUE
- PG_CONNECTION_STRING, REDIS_URL
- PERIMETER_REMINDER_INTERVAL_MS, CATCHUP_MIN_DISTANCE_METERS, CATCHUP_MIN_INTERVAL_MS
- USER_LOCATIONS_GEOHASH_PRECISION

## Environment variables

The service reads configuration from env vars. Tests auto-fill safe defaults (see `infrastructure/config/environment.ts`).

- Core
  - NODE_ENV: default `development` (tests use `test`)
  - LOG_LEVEL: default `info` (tests force `warn`)
- Postgres
  - PG_CONNECTION_STRING: required (tests default to `postgres://postgres:postgres@localhost:5432/proximity_alerts`)
  - PG_RO_CONNECTION_STRING: optional; falls back to PG_CONNECTION_STRING
  - PG_MAX_CONNECTIONS_WRITE, PG_MAX_CONNECTIONS_READ, PG_IDLE_TIMEOUT_MS, PG_CONNECTION_TIMEOUT_MS
- Redis
  - REDIS_URL: default `redis://localhost:6379`
  - REDIS_RECONNECT_MULTIPLIER, REDIS_RECONNECT_MAX_DELAY_MS
- Cosmos
  - COSMOS_ENDPOINT and COSMOS_KEY, or COSMOS_CONNECTION_STRING (auto-parsed)
  - COSMOS_DB: default `cosnodb-pub`
  - COSMOS_AUTO_PROVISION: default `true` (tests force `false`)
  - COSMOS_REQUEST_TIMEOUT_MS, COSMOS_MAX_WAIT_TIME_SEC
  - SKIP_COSMOS_VERIFY: default `false` (tests force `true`)
- Service Bus
  - SB_CONN: connection string (required)
  - SB_LOCATIONS_QUEUE: queue name for locations (e.g., `location-processor`)
  - SB_NOTIFICATIONS_QUEUE: queue name for notifications (e.g., `notification`)
- Processor tuning
  - CATCHUP_MIN_DISTANCE_METERS: default `200`
  - CATCHUP_MIN_INTERVAL_MS: default `300000`
  - USER_LOCATIONS_GEOHASH_PRECISION: default `5`
  - PERIMETER_REMINDER_INTERVAL_MS: optional

Tip: For local tests you typically only need `PG_CONNECTION_STRING`, `REDIS_URL`, and `SB_CONN`; the rest have sample defaults.

## Testing Options

### Local Development
- **[Local Testing Guide](docs/LOCAL-TESTING.md)** - Comprehensive guide covering all testing approaches:
  - **Direct Testing**: Fast iteration without Event Hub infrastructure
  - **Docker Testing**: Containerized environment with AF2 container
  - **Event Hub Testing**: Complete end-to-end flow with real Azure Event Hub

### Production
- **[Azure Deployment](docs/DEPLOYMENT-AZURE.md)** - Complete deployment guide

## Quick Commands

### Start Local Testing
```bash
# Automated harness (fastest)
./scripts/test-proximity-af2.sh --keep-containers

# Manual setup
docker compose --profile migrations up -d dev-pg-1 dev-pg-1-create-databases
docker compose --profile proximity-alerts up -d dev-redis-1
docker compose --profile migrations up --build proximity-alerts-migrate
```

### Build and Deploy
```bash
# Build Docker image
docker build -f services/proximity-alerts/adapters/azure-functions/af2-location-processor/Dockerfile.af2 -t proximity-alerts-af2 .

# Deploy to Azure (see DEPLOYMENT-AZURE.md for details)
az functionapp config container set -g "$RG" -n "$FUNC_NAME" --docker-custom-image-name "$IMAGE"
```

## Architecture Overview

The service follows a **Domain-Driven Design (DDD)** pattern with clear layer separation:

- **Domain**: Pure business logic, entities with UUID types, no framework dependencies
- **Application**: Service orchestration and use cases, dependency injection
- **Adapters**: External interface implementations (Azure Functions, Service Bus)
- **Infrastructure**: Repositories, database (Kysely), and external services

**Key Architectural Highlights**:
- ✅ **Type Safety**: Zero `any` usage in production code
- ✅ **UUID Handling**: UUID types internally, string at DB/event boundaries
- ✅ **Clean Queries**: All null/undefined checks before query construction
- ✅ **Test Coverage**: Comprehensive specs with Testcontainers for integration tests
- ✅ **DDD Patterns**: Strict layer separation with repository pattern

For detailed architecture documentation, see [Architecture Guide](docs/ARCHITECTURE.md).

## Data Storage Strategy

- **PostgreSQL**: Source of truth for user perimeter states and incident data
- **Redis**: High-performance cache for frequent state lookups
- **Cosmos DB**: Global notification queue and delivery history

For detailed explanations of why each storage layer is used, see the [Data Flow](docs/DATA-FLOW.md) documentation.

## Contributing

When working with this service:

1. **Read the Documentation**: Start with [Architecture Guide](docs/ARCHITECTURE.md) to understand the DDD patterns
2. **Review Standards**: Check [Standards Compliance](docs/STANDARDS-COMPLIANCE.md) for development guidelines
3. **Follow Guide**: Use [Development Guide](docs/DEVELOPMENT-GUIDE.md) for adding features and running tests
4. **Understand Features**: Review [AF2 Features](docs/AF2-FEATURES.md) for service capabilities
5. **Test Locally**: Use [Local Testing Guide](docs/LOCAL-TESTING.md) for development and validation

### Code Quality Standards

- ✅ **UUID Types**: Use `UUID` type throughout code (convert to/from string at boundaries)
- ✅ **Clean Queries**: Extract values before queries, no conditional checks in query builders
- ✅ **Explicit Types**: Define types explicitly (no Omit abuse)
- ✅ **Error Handling**: Use custom error classes from `@intterra/errors`
- ✅ **Tests**: All features must have co-located spec files
- ✅ **Named Exports**: Always use named exports, never default exports

See [Standards Compliance](docs/STANDARDS-COMPLIANCE.md) for complete guidelines.

## Support

For questions or issues:
- **Development**: Check [Development Guide](docs/DEVELOPMENT-GUIDE.md) troubleshooting section
- **Testing**: Review [Local Testing Guide](docs/LOCAL-TESTING.md) troubleshooting
- **Deployment**: See [Azure Deployment](docs/DEPLOYMENT-AZURE.md) guide for production issues
- **Architecture**: Refer to [Architecture Guide](docs/ARCHITECTURE.md) for design questions

## Build Overview

There is one active Dockerfile for AF2 plus the migrations Dockerfile:

- AF2 (compose service `proximity-alerts-af2`): `services/proximity-alerts/adapters/azure-functions/af2-location-processor/Dockerfile.af2`
- Migrations: `services/proximity-alerts/Dockerfile.proximity-alerts-migrations`

Active build steps:
1. Install monorepo dependencies via pnpm.
2. Transpile the AF2 handler TypeScript to CommonJS for the Functions host via the repo build tooling.
3. Set `AzureWebJobsScriptRoot` to the function directory.
4. Start Azure Functions host.

The AF2 handler (`index.ts`) imports the DI container directly from `@src/di` (resolved to `services/proximity-alerts/di.ts`). No separate DI bundle step is required.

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

VS Code tasks are also available:
- "func: host start" to run the AF2 Function locally (requires Azure Functions Core Tools)
- "pnpm install (functions)" and "pnpm prune (functions)" for AF2 adapter dependencies

For comprehensive local testing instructions, see the **[Local Testing Guide](docs/LOCAL-TESTING.md)** which covers all testing approaches including direct testing, Docker container testing, and Event Hub integration testing.

## CI/CD Deployment (Example)

1. Build and push the AF2 image (using `services/proximity-alerts/adapters/azure-functions/af2-location-processor/Dockerfile.af2`)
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

- Code-first: `adapters/azure-functions/af2-location-processor/index.ts` registers the Event Hub trigger (env: `EH_CONN`, `EH_LOCATIONS`, `EH_CONSUMER_GROUP`). No `function.json` is used.
- Uses pino for structured logging and imports the service DI container from `@src/di`.

### DI bootstrap robustness

- Serialized bootstrap: a module‑scoped shared promise ensures only one DI container is created even when the Function receives concurrent batches.
- Partial init cleanup: if a later initialization step fails, already‑opened resources (Event Hub, Redis, Database) are closed before rethrowing.
- Disposal: on shutdown, `disposeContainer` closes Database, Redis, and Event Hub services.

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
pnpm --filter @intterra/proximity-alerts test:integration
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

### Quick commands (tests and coverage)

From repo root:

```bash
# Run all tests for this package
pnpm --filter @intterra/proximity-alerts test

# Coverage (skip adapters for speed)
pnpm --filter @intterra/proximity-alerts test:coverage

# Full coverage including adapters
pnpm --filter @intterra/proximity-alerts test:coverage:full
```

#### Coverage details

- Test runner: Vitest (v8 coverage provider)
- Global thresholds: 85% for lines, statements, functions, and branches
- Reporters: lcov, html, json, text (outputs under `services/proximity-alerts/coverage`)
- Infra note: a small setup file (`vitest.setup-coverage.ts`) ensures `coverage/.tmp` exists to avoid ENOENT errors during parallel coverage writes

VS Code tasks you can use directly:
- proximity-alerts: test (vitest)
- proximity-alerts: coverage (fast, skips adapters)
- proximity-alerts: coverage (full)

### Lint and type-check

```bash
# Lint (workspace root)
pnpm -w lint --filter @intterra/proximity-alerts

# Type-check
pnpm -w type-check --filter @intterra/proximity-alerts
```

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

## Function-to-Function Data Flow

### High-Level Flow

```mermaid
sequenceDiagram
  autonumber
  participant Client
  participant NotificationQueueService as QueueSvc
  participant HistoryRepo
  participant JobRepo

  Client->>QueueSvc: enqueueTransitions(items)
  loop items
    QueueSvc->>HistoryRepo: exists(userId, incidentId)
    alt delivered
      QueueSvc-->>Client: skip
    else not delivered
      QueueSvc->>JobRepo: exists(userId, incidentId)
      alt already queued
        QueueSvc-->>Client: skip
      else not queued
        QueueSvc->>JobRepo: createIdempotent(job)
        QueueSvc-->>Client: enqueued
      end
    end
  end
```

### Detailed Call Graph

```mermaid
sequenceDiagram
  autonumber
  participant QueueSvc
  participant JobRepo
  participant HistoryRepo

  QueueSvc->>HistoryRepo: exists(userId, incidentId)
  alt delivered
    QueueSvc-->>QueueSvc: skip enqueue
  else not delivered
    QueueSvc->>JobRepo: exists(userId, incidentId)
    alt already queued
      QueueSvc-->>QueueSvc: skip enqueue
    else not queued
      QueueSvc->>JobRepo: createIdempotent(job)
      note over QueueSvc,JobRepo: createIdempotent handles 409 by fetching existing
    end
  end

  QueueSvc->>JobRepo: updateStatus(id, status, message)
  JobRepo-->>QueueSvc: ok
```

### Notes

- **Idempotency**: `createIdempotent` inserts the job with a deterministic `id` and will return the existing job on a 409 conflict by fetching it (no duplicates).
- **Shard Assignment**: Jobs are assigned a non-negative `shardId` for partitioning. Shard is derived on create to support scalable consumers; subsequent updates use the same shard.
- **Deduplication Rules**: Skip enqueue if a delivery record exists in `notification_history` or if a matching pending/in-flight job exists in `notification_jobs`.
- **Error Handling & Summary Logging**: Failures during per-item evaluation or enqueue log an error; if any failures occur in a batch, a single summary warning is emitted with counts of attempted/enqueued/failed.

## Client data flow (end-to-end)

This section is for clients producing events (e.g., mobile apps or upstream services). It shows the payloads and how data travels through the pipeline.

### 1) Send a LocationEvent

Schema (validated via TypeBox):

```json
{
  "userId": "00000000-0000-4000-8000-000000000001",
  "lat": 40.7589,
  "lon": -73.9851,
  "proximityKm": 2,
  "timestamp": 1730352000000,
  "metadata": { "device": "ios" }
}
```

Constraints:
- userId must be a UUID string
- lat ∈ [-90, 90], lon ∈ [-180, 180]
- proximityKm optional, > 0 and ≤ 10,000
- timestamp optional (ms since epoch)

Publish this JSON to the `EH_LOCATIONS` Event Hub (the AF2 function triggers on this hub).

### 2) Optional: Send a LoiUpdateEvent

When `ENABLE_LOI_EVENTS_IN_LOCATION_STREAM=true`, the same stream may carry LOI updates. Valid LOI updates are routed to the LOI update processor.

```json
{
  "loiId": "11111111-1111-4111-8111-111111111111",
  "userId": "00000000-0000-4000-8000-000000000001",
  "lat": 40.7589,
  "lon": -73.9851,
  "radiusMeters": 1000,
  "enabled": true,
  "eventType": "upsert"
}
```

### 3) What happens inside the service

1. AF2 handler receives a batch and validates each item.
2. Invalid entries are skipped with warnings; valid events proceed.
3. Location processor:
   - Finds nearby active incidents
   - Computes perimeter transitions (enter/exit/stay)
   - Applies reminder rules (inside → inside with interval)
4. Eligible transitions go to Notification Queue.
5. Final dedupe:
   - Legacy Cosmos path: `shouldEnqueue` + `enqueueNotification`
   - Repository path: check `notification_history` + `notification_jobs`, then idempotent create
6. Enqueued items become notification jobs for downstream delivery.

High‑level flow:

client → Event Hub (locations) → AF2 validation → location processor → transitions → dedupe → notification_jobs/notification_history → delivery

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
- Dual path supported based on DI at construction time:
  - Legacy Cosmos path: uses `CosmosService.shouldEnqueue` + `enqueueNotification`
  - Repository path (current default): checks `notification_history` and `notification_jobs` via repositories and performs an idempotent create
- Dedup rules: skip enqueue when already delivered (history) or already queued (pending/processing job); otherwise enqueue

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
