# Proximity Alerts Service

Real-time location-based incident notification service that processes user location events from Azure Service Bus and triggers notifications when users enter, exit, or remain within incident perimeters.

## Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Architecture](#architecture)
- [Runtime Dependencies](#runtime-dependencies)
- [Configuration](#configuration)
- [Deployment](#deployment)
- [Health & Monitoring](#health--monitoring)
- [Operational Runbooks](#operational-runbooks)
- [Testing](#testing)
- [Reference](#reference)

## Overview

### Responsibilities

The Proximity Alerts service:

- **Processes Location Events**: Consumes user location updates from Azure Service Bus queue (`SB_LOCATIONS_QUEUE`)
- **Detects Proximity**: Uses PostGIS spatial queries to find active incidents within user proximity
- **Manages State**: Tracks user perimeter state (inside/outside) with Redis caching and PostgreSQL persistence
- **Triggers Notifications**: Creates notification jobs when users enter incident perimeters or need reminders
- **Supports LOI Updates**: Fast incident lookup via Reverse Geofence Index (RGI) for Location of Interest updates

### Key Features

- **Static Perimeter Checks**: Detects entry/exit/stay transitions based on incident radius
- **Dynamic Catch-Up Guardrail**: Optimizes spatial queries by only running expensive PostGIS queries when users have moved significantly or enough time has elapsed
- **Geohash-Sharded Locations**: Stores user locations in Redis using geohash-based sharding for scalability
- **RGI Lookup**: Pre-computed incident-location relationships for fast LOI processing
- **Notification Deduplication**: Idempotent job creation with sharded processing for high throughput
- **Multi-Layer State Management**: PostgreSQL as source of truth, Redis as high-performance cache

## Features

### 1. Static Incident Perimeter Check

**What it does**: Detects when users enter, exit, or remain within incident perimeters based on their location relative to incident radius.

**How it works**:
- Compares current location distance to incident `radius_meters`
- Tracks state transitions: `outside → inside` (entry), `inside → outside` (exit), `inside → inside` (stay), `outside → outside` (stay)
- Sends notifications on entry and periodic reminders when staying inside
- Updates state in both PostgreSQL (source of truth) and Redis (cache)

**Configuration**:
- `PERIMETER_REMINDER_INTERVAL_MS`: Time between reminder notifications (optional)

**Related Services**:
- `PerimeterStateService`: Manages state transitions and reminder logic
- `UserPerimeterStateRepository`: Persists state to PostgreSQL
- `NotificationQueueService`: Enqueues notifications for eligible transitions

### 2. Dynamic Catch-Up Guardrail

**What it does**: Optimizes spatial queries by only running expensive PostGIS queries when users have moved significantly or enough time has elapsed.

**How it works**:
- Maintains `user:catchup:{userId}` in Redis with last location and timestamp
- On each location event, checks if movement distance or elapsed time exceeds thresholds
- If guardrail is breached, runs targeted `ST_DWithin` query for recent incidents since last catch-up (or 1 hour ago if no previous state)
- Processes any missed incidents and creates notifications
- Uses Haversine formula for accurate distance calculation

**Configuration**:
- `CATCHUP_MIN_DISTANCE_METERS`: Minimum movement distance to trigger catch-up (default: 200m)
- `CATCHUP_MIN_INTERVAL_MS`: Minimum time elapsed to trigger catch-up (default: 300000ms = 5 minutes)

**Related Services**:
- `LocationProcessorCoreService`: Orchestrates catch-up guardrail logic
- `IncidentPerimeterService`: Executes spatial queries for recent incidents

### 3. Geohash-Sharded User Locations

**What it does**: Stores user locations in Redis using geohash-based sharding for scalable location management.

**How it works**:
- Converts user coordinates to geohash with configurable precision
- Stores locations in sharded GeoSets: `user_locations:{geohashPrefix}`
- Enables efficient spatial queries and reduces Redis key contention
- Also maintains individual location keys: `user:location:{userId}` with lat, lon, timestamp
- Legacy global `user:locations` GeoSet is no longer used

**Configuration**:
- `USER_LOCATIONS_GEOHASH_PRECISION`: Geohash precision level (default: 5)

**Related Services**:
- `LocationProcessorCoreService`: Writes locations to sharded GeoSets
- Redis Service: Provides GeoSet operations

### 4. RGI (Reverse Geofence Index) Lookup

**What it does**: Provides pre-computed incident-location relationships for fast proximity lookups, especially for Location of Interest (LOI) updates.

**How it works**:
- Maintains `reverse_geofence_index` table with pre-computed distances between incidents and LOIs
- Partitioned by `incident_creation_timestamp` for efficient cleanup
- On LOI update, queries RGI to find all active incidents affecting that LOI
- Returns pre-computed distances, eliminating need for real-time spatial calculations

**Configuration**:
- RGI is automatically maintained when incidents or LOIs are created/updated
- No explicit configuration needed

**Related Services**:
- `ReverseGeofenceService`: Provides RGI lookup methods
- `ReverseGeofenceIndexRepository`: Queries RGI table
- `RGIIndexService`: Maintains RGI entries
- `IncidentRGIReindexService`: Rebuilds RGI for incidents

### 5. LOI (Location of Interest) Processing

**What it does**: Fast incident detection when LOIs are enabled or updated, using RGI for pre-computed lookups.

**How it works**:
- When `LoiUpdateEvent` is received, queries RGI for pre-computed incidents
- Hydrates full incident entities and evaluates perimeter transitions
- Enqueues notifications if user enters or needs reminders
- Much faster than real-time spatial queries for LOI updates

**Configuration**:
- `ENABLE_LOI_EVENTS_IN_LOCATION_STREAM`: Enable mixed event routing (default: false)

**Related Services**:
- `LoiUpdateProcessorService`: Processes LOI update events
- `ReverseGeofenceService`: Provides RGI lookups
- `LocationProcessorCoreService`: Routes LOI events when enabled

### 6. Centralized Notification Queue

**What it does**: Handles notification deduplication and idempotent job creation with support for sharded processing.

**How it works**:
- Checks `notification_history` to skip already-delivered notifications
- Checks `notification_jobs` to skip in-flight jobs
- Creates jobs with deterministic IDs for idempotency
- Assigns `shardId` for partition-based processing
- Publishes events to Service Bus with partition keys for high throughput

**Configuration**:
- `NOTIFICATION_JOB_SHARDS`: Number of shards for partitioning (default: 1)

**Related Services**:
- `NotificationQueueService`: Orchestrates deduplication and enqueueing
- `NotificationJobRepository`: Manages job creation and updates
- `NotificationHistoryRepository`: Checks delivery history
- `ServiceBusNotificationPublisher`: Publishes jobs to Service Bus with partition keys

### 7. Service Bus Integration

**What it does**: Publishes location events and notification job events to Azure Service Bus queues with partition key support.

**How it works**:
- Location events are published to `SB_LOCATIONS_QUEUE` for downstream processing
- Notification job events are published to `SB_NOTIFICATIONS_QUEUE` with `shardId` as partition key
- Partition keys ensure even distribution across Service Bus partitions for maximum throughput
- Supports retry logic with exponential backoff

**Configuration**:
- `SB_CONN`: Service Bus connection string (required)
- `SB_LOCATIONS_QUEUE`: Queue name for location events (required)
- `SB_NOTIFICATIONS_QUEUE`: Queue name for notification jobs (required)

**Related Services**:
- `ServiceBusEventPublisher`: Publishes location events
- `ServiceBusNotificationPublisher`: Publishes notification job events with partition keys

### 8. Multi-Layer State Management

**What it does**: Manages user perimeter state with PostgreSQL as source of truth and Redis as high-performance cache.

**How it works**:
- PostgreSQL stores persistent state in `user_perimeter_state` table
- Redis caches state with 7-day TTL for fast lookups
- On cache miss, falls back to PostgreSQL and updates Redis
- Handles concurrent updates with optimistic concurrency control

**Configuration**:
- `REDIS_URL`: Redis connection string (required)
- `PG_CONNECTION_STRING`: PostgreSQL connection string (required)

**Related Services**:
- `PerimeterStateService`: Manages state transitions and caching
- `UserPerimeterStateRepository`: Persists state to PostgreSQL
- Redis Service: Provides caching layer

### 9. Spatial Queries

**What it does**: Uses PostGIS spatial functions for efficient proximity detection and distance calculations.

**How it works**:
- Uses `ST_DWithin` for fast proximity checks (within radius)
- Uses `ST_Distance` for precise distance calculations
- Leverages spatial indexes for optimal query performance
- Supports geography type for accurate distance calculations on Earth's surface

**Related Services**:
- `IncidentPerimeterService`: Executes spatial queries
- `IncidentRepository`: Provides spatial query methods

### 10. Sharded Notification Jobs

**What it does**: Supports partition-based processing of notification jobs for high throughput and scalability.

**How it works**:
- Jobs are assigned a `shardId` based on deterministic hashing
- Service Bus messages use `shardId` as partition key
- Enables parallel processing of jobs across multiple consumers
- Maintains ordering within each shard

**Configuration**:
- `NOTIFICATION_JOB_SHARDS`: Number of shards (default: 1)

**Related Services**:
- `NotificationJobRepository`: Assigns shard IDs and queries by shard
- `ServiceBusNotificationPublisher`: Uses shard ID as partition key

## Architecture

### High-Level Data Flow

#### Location Event Processing Flow

```
Service Bus Queue (SB_LOCATIONS_QUEUE)
  ↓
AF2 Location Processor (index.ts)
  ↓
LocationProcessorCoreService.processLocationEvents()
  ↓
For each LocationEvent:
  ├── Catch-Up Guardrail Check
  │   ├── Check Redis: user:catchup:{userId}
  │   ├── Calculate: distance moved OR time elapsed
  │   └── If breached: IncidentPerimeterService.findRecentActiveWithinPerimeter()
  │         └── PostGIS ST_DWithin query (since last catch-up or 1 hour ago)
  ├── IncidentPerimeterService.findActiveWithinPerimeter()
  │     └── PostGIS ST_DWithin query
  ├── PerimeterStateService.checkPerimeterTransition()
  │     ├── Check Redis cache for previous state
  │     ├── Fallback to PostgreSQL if cache miss
  │     ├── Detect state transitions (entry/exit/stay)
  │     └── Update state in Redis + PostgreSQL
  └── NotificationQueueService.enqueueTransitions()
        ├── Check notification_history (skip if delivered)
        ├── Check notification_jobs (skip if in-flight)
        └── Create notification job (idempotent)
              └── Publish to Service Bus (SB_NOTIFICATIONS_QUEUE)
```

#### LOI Update Processing Flow

```
Service Bus Queue (SB_LOCATIONS_QUEUE) - LOI Event
  ↓
LocationProcessorCoreService (routes to LOI processor)
  ↓
LoiUpdateProcessorService.processLoiUpdate()
  ↓
ReverseGeofenceService.findIncidentsForLoi()
  └── ReverseGeofenceIndexRepository.getIncidentsForLoi()
        └── Query reverse_geofence_index (pre-computed)
  ↓
Hydrate incidents from IncidentRepository
  ↓
PerimeterStateService.checkPerimeterTransition()
  ↓
NotificationQueueService.enqueueTransitions()
```

#### Catch-Up Guardrail Flow

```
Location Event Received
  ↓
Check Redis: user:catchup:{userId}
  ↓
Calculate: distance moved OR time elapsed
  ↓
If (distance >= CATCHUP_MIN_DISTANCE_METERS OR 
    elapsed >= CATCHUP_MIN_INTERVAL_MS):
  ├── IncidentPerimeterService.findRecentActiveWithinPerimeter()
  │     └── PostGIS ST_DWithin query (since last catch-up timestamp or 1 hour ago)
  ├── Process transitions for missed incidents
  └── Update catch-up state in Redis
```

### Service Layers

The service follows Domain-Driven Design (DDD) with clear layer separation:

```
┌─────────────────────────────────────────────────────────┐
│ Adapters Layer                                          │
│ - Azure Functions (AF2 Location Processor)              │
│ - Service Bus Publishers                                 │
└─────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────┐
│ Application Layer                                       │
│ - LocationProcessorCoreService                          │
│ - LoiUpdateProcessorService                             │
│ - PerimeterStateService                                 │
│ - NotificationQueueService                              │
│ - ReverseGeofenceService                                │
│ - RGIIndexService                                       │
└─────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────┐
│ Domain Layer                                            │
│ - Entities (Incident, LocationOfInterest, etc.)         │
│ - Interfaces (Service contracts)                        │
│ - Types (Events, Jobs)                                  │
└─────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────┐
│ Infrastructure Layer                                    │
│ - Repositories (PostgreSQL via Kysely)                  │
│ - Redis Service                                         │
│ - Service Bus Clients                                   │
│ - Database Migrations                                   │
└─────────────────────────────────────────────────────────┘
```

### Dependency Injection Container

The DI container (`di.ts`) initializes services in this order:

1. **Infrastructure Services**:
   - Database connection (PostgreSQL via Kysely)
   - Redis service
   - Service Bus publishers (location events, notification jobs)

2. **Repositories**:
   - IncidentRepository
   - LocationOfInterestRepository
   - ReverseGeofenceIndexRepository
   - UserPerimeterStateRepository
   - NotificationJobRepository
   - NotificationHistoryRepository

3. **Application Services**:
   - NotificationQueueService
   - IncidentPerimeterService
   - ReverseGeofenceService
   - RGIIndexService
   - IncidentRGIReindexService
   - PerimeterStateService
   - LoiUpdateProcessorService
   - LocationProcessorCoreService

### Service Dependencies

```
LocationProcessorCoreService
  ├── IncidentPerimeterService
  │     └── IncidentRepository
  ├── ReverseGeofenceService
  │     └── ReverseGeofenceIndexRepository
  ├── RGIIndexService
  │     ├── IncidentRepository
  │     └── ReverseGeofenceIndexRepository
  ├── PerimeterStateService
  │     ├── Redis Service
  │     └── UserPerimeterStateRepository
  ├── NotificationQueueService
  │     ├── NotificationJobRepository
  │     └── NotificationHistoryRepository
  └── LoiUpdateProcessorService
        ├── ReverseGeofenceService
        ├── IncidentRepository
        ├── PerimeterStateService
        └── NotificationQueueService
```

### External Dependencies

- **PostgreSQL (PostGIS)**: Spatial database for incidents, LOIs, RGI, and state
- **Redis**: High-performance cache for state and catch-up tracking
- **Azure Service Bus**: Event ingestion (location events) and notification publishing

## Runtime Dependencies

### PostgreSQL (PostGIS)

**Required**: PostgreSQL 12+ with PostGIS extension

**Schema**: `proximity`

**Key Tables**:
- `incidents`: Active incidents with location and radius
- `locations_of_interest`: User-defined locations of interest
- `reverse_geofence_index`: Pre-computed incident-LOI relationships (partitioned by `incident_creation_timestamp`)
- `user_perimeter_state`: User perimeter state (inside/outside) per incident
- `notification_jobs`: Notification jobs with shard IDs for partition-based processing
- `notification_history`: Delivery history for deduplication

**Connection**: Configure via `PG_CONNECTION_STRING` environment variable

### Redis

**Required**: Redis 6+

**Key Patterns**:
- `user:perimeter:{userId}:{incidentId}`: Perimeter state cache (7-day TTL)
- `user:catchup:{userId}`: Catch-up guardrail state (lat, lon, timestamp, 24-hour TTL)
- `user_locations:{geohashPrefix}`: Sharded location GeoSets (geohash-based)
- `user:location:{userId}`: Individual user location (lat, lon, timestamp, 24-hour TTL)

**Connection**: Configure via `REDIS_URL` environment variable

### Azure Service Bus

**Required**: Azure Service Bus namespace with two queues

**Queues**:
- `SB_LOCATIONS_QUEUE`: Ingress queue for location events
- `SB_NOTIFICATIONS_QUEUE`: Egress queue for notification jobs (uses `shardId` as partition key)

**Connection**: Configure via `SB_CONN` environment variable

### Azure Functions

**Runtime**: Azure Functions v4 (Node.js 18 or 20)

**Function**: Service Bus queue trigger that processes location events in batches

## Configuration

### Required Environment Variables

| Variable | Description | Example |
|----------|-------------|---------|
| `PG_CONNECTION_STRING` | PostgreSQL connection string | `postgres://user:pass@host:5432/proximity` |
| `REDIS_URL` | Redis connection URL | `redis://host:6379` |
| `SB_CONN` | Service Bus connection string | `Endpoint=sb://...;SharedAccessKeyName=...;SharedAccessKey=...` |
| `SB_LOCATIONS_QUEUE` | Queue name for location events | `location-processor` |
| `SB_NOTIFICATIONS_QUEUE` | Queue name for notification jobs | `notification` |

### Optional Environment Variables

#### Core Configuration

| Variable | Default | Description |
|----------|---------|-------------|
| `NODE_ENV` | `development` | Node environment |
| `LOG_LEVEL` | `info` | Logging level (`debug`, `info`, `warn`, `error`) |

#### Database Tuning

| Variable | Default | Description |
|----------|---------|-------------|
| `PG_MAX_CONNECTIONS` | `20` | Maximum database connections |
| `PG_IDLE_TIMEOUT_MS` | `30000` | Connection idle timeout (ms) |
| `PG_CONNECTION_TIMEOUT_MS` | `10000` | Connection timeout (ms) |

#### Redis Tuning

| Variable | Default | Description |
|----------|---------|-------------|
| `REDIS_RECONNECT_MULTIPLIER` | `50` | Reconnection delay multiplier |
| `REDIS_RECONNECT_MAX_DELAY_MS` | `500` | Maximum reconnection delay (ms) |

#### Processing Tuning

| Variable | Default | Description |
|----------|---------|-------------|
| `CATCHUP_MIN_DISTANCE_METERS` | `200` | Minimum movement distance to trigger catch-up query (meters) |
| `CATCHUP_MIN_INTERVAL_MS` | `300000` | Minimum time elapsed to trigger catch-up query (ms = 5 minutes) |
| `USER_LOCATIONS_GEOHASH_PRECISION` | `5` | Geohash precision for sharded location storage |
| `PERIMETER_REMINDER_INTERVAL_MS` | *none* | Time between reminder notifications (ms) - if not set, reminders are disabled |

#### Notification Jobs

| Variable | Default | Description |
|----------|---------|-------------|
| `NOTIFICATION_JOB_SHARDS` | `1` | Number of shards for partition-based processing |

#### Feature Flags

| Variable | Default | Description |
|----------|---------|-------------|
| `ENABLE_LOI_EVENTS_IN_LOCATION_STREAM` | `false` | Enable mixed event routing (LocationEvent + LoiUpdateEvent) |

#### Event Validation

| Variable | Default | Description |
|----------|---------|-------------|
| `EVENT_METADATA_MAX_BYTES` | `16384` | Maximum metadata size (bytes) |
| `EVENT_COORDINATE_MAX_DECIMALS` | `6` | Maximum decimal places for coordinates |
| `EVENT_MAX_RADIUS_METERS` | `50000` | Maximum radius for events (meters) |
| `EVENT_MAX_PROXIMITY_KM` | `1000` | Maximum proximity distance (km) |

### Configuration Tips

**For Production**:
- Set all required variables explicitly
- Use Azure Key Vault for secrets
- Configure connection pooling based on expected load
- Tune catch-up thresholds (`CATCHUP_MIN_DISTANCE_METERS`, `CATCHUP_MIN_INTERVAL_MS`) based on usage patterns
- Set `PERIMETER_REMINDER_INTERVAL_MS` to enable periodic reminders (e.g., `3600000` for 1 hour)

## Deployment

### Prerequisites

- Docker for building images
- Azure CLI for deployment
- Access to Azure Container Registry (ACR)
- PostgreSQL database with PostGIS extension
- Redis instance
- Azure Service Bus namespace with queues

### Build Steps

#### 1. Build AF2 Function Image

```bash
# From repository root
docker build \
  -f services/proximity-alerts/adapters/azure-functions/af2-location-processor/Dockerfile.af2 \
  -t proximity-alerts-af2:latest \
  .
```

#### 2. Build Migrations Image

```bash
docker build \
  -f services/proximity-alerts/Dockerfile.proximity-alerts-migrations \
  -t proximity-alerts-migrations:latest \
  services/proximity-alerts
```

#### 3. Tag and Push Images

```bash
# Tag with version
docker tag proximity-alerts-af2:latest <acr>/proximity-alerts-af2:v1.0.1
docker tag proximity-alerts-migrations:latest <acr>/proximity-alerts-migrations:v1.0.1

# Push to registry
docker push <acr>/proximity-alerts-af2:v1.0.1
docker push <acr>/proximity-alerts-migrations:v1.0.1
```

### Deployment Steps

#### 1. Run Migrations

```bash
docker run --rm \
  -e FLYWAY_URL=jdbc:postgresql://<host>:5432/proximity \
  -e FLYWAY_USER=<user> \
  -e FLYWAY_PASSWORD=<password> \
  <acr>/proximity-alerts-migrations:v1.0.1
```

**What migrations do**:
- Create `proximity` schema
- Create tables: `incidents`, `locations_of_interest`, `reverse_geofence_index`, `user_perimeter_state`, `notification_jobs`, `notification_history`
- Create indexes and constraints

#### 2. Deploy Function App

```bash
# Set variables
RG="<resource-group>"
FUNC_NAME="<function-app-name>"
IMAGE="<acr>/proximity-alerts-af2:v1.0.1"

# Configure container
az functionapp config container set \
  -g "$RG" \
  -n "$FUNC_NAME" \
  --docker-custom-image-name "$IMAGE"
```

#### 3. Configure App Settings

```bash
az functionapp config appsettings set \
  -g "$RG" \
  -n "$FUNC_NAME" \
  --settings \
  SB_CONN="<connection-string>" \
  SB_LOCATIONS_QUEUE="location-processor" \
  SB_NOTIFICATIONS_QUEUE="notification" \
  PG_CONNECTION_STRING="<postgres-conn>" \
  REDIS_URL="<redis-url>" \
  LOG_LEVEL="info" \
  NODE_ENV="production" \
  WEBSITE_NODE_DEFAULT_VERSION="20"
```

**Note**: Azure Functions v4 requires Node.js 18 or 20. Set `WEBSITE_NODE_DEFAULT_VERSION=20` explicitly.

### Upgrade Workflow

1. Build new image version
2. Push to ACR
3. Update Function App container image
4. Verify health checks pass
5. Monitor logs for errors

## Health & Monitoring

### Health Checks

#### Service Status

```bash
# Check Function App status
az functionapp show -g "$RG" -n "$FUNC_NAME" --query "state"

# Check recent executions
az functionapp function show -g "$RG" -n "$FUNC_NAME" --function-name <function-name>
```

#### Database Connectivity

```bash
# Test PostgreSQL connection
psql "$PG_CONNECTION_STRING" -c "SELECT 1;"

# Check PostGIS extension
psql "$PG_CONNECTION_STRING" -c "SELECT PostGIS_version();"
```

#### Redis Connectivity

```bash
# Test Redis connection
redis-cli -u "$REDIS_URL" PING
```

### Key Metrics to Monitor

- **Function Executions**: Number of successful/failed function invocations
- **Event Processing Rate**: Events processed per second
- **Notification Job Creation**: Jobs created per second
- **Database Query Performance**: Slow query logs, connection pool usage
- **Redis Cache Hit Rate**: Cache hits vs misses for perimeter state
- **Service Bus Queue Depth**: Messages in `SB_LOCATIONS_QUEUE` and `SB_NOTIFICATIONS_QUEUE`

### Logging

Logs are written to Azure Functions application insights. Key log messages:

- `Processing location events`: Event batch received
- `Found incidents within proximity`: Active incidents found for user
- `Successfully processed location events`: Batch completed successfully
- `Error processing location event`: Individual event processing failure (non-fatal)

**Log Levels**:
- `debug`: Detailed processing information
- `info`: Normal operation events
- `warn`: Non-fatal issues (invalid events, cache misses)
- `error`: Fatal errors requiring attention

## Operational Runbooks

### No Notifications Delivered

**Symptoms**: Users not receiving notifications when entering incident perimeters

**Diagnosis Steps**:

1. **Check Incident Data**:
   ```sql
   SELECT incident_id, radius_meters, status, location 
   FROM proximity.incidents 
   WHERE status = 'active';
   ```
   - Verify incidents have valid `radius_meters` values
   - Verify incidents are marked as `active`
   - Verify `location` is valid PostGIS geography

2. **Check User Perimeter State**:
   ```sql
   SELECT user_id, incident_id, is_inside, entered_at, last_notified_at, notification_count 
   FROM proximity.user_perimeter_state 
   WHERE user_id = '<userId>';
   ```
   - Check if state exists and `is_inside` is correct
   - Check `last_notified_at` to see if notifications were sent

3. **Check Notification Jobs**:
   ```sql
   SELECT id, user_id, incident_id, status, shard_id, created_at 
   FROM proximity.notification_jobs 
   WHERE user_id = '<userId>' 
   ORDER BY created_at DESC 
   LIMIT 10;
   ```
   - Verify jobs were created
   - Check job status (`PENDING`, `PROCESSING`, `DONE`, `FAILED`)

4. **Check Redis Cache**:
   ```bash
   redis-cli -u "$REDIS_URL" GET "user:perimeter:<userId>:<incidentId>"
   ```
   - Verify state is cached correctly

5. **Check Service Bus Queue**:
   ```bash
   az servicebus queue show \
     --namespace-name <namespace> \
     --queue-name <SB_NOTIFICATIONS_QUEUE> \
     --query "countDetails.activeMessageCount"
   ```
   - Verify messages are being published to queue

**Common Causes**:
- Incidents not marked as `active`
- User outside incident radius
- State already exists (no transition detected)
- Notification already delivered (deduplication working)
- Service Bus connectivity issues

### High Latency / Performance Issues

**Symptoms**: Slow event processing, high queue depth

**Diagnosis Steps**:

1. **Check Redis Cache Hit Rate**:
   ```bash
   redis-cli -u "$REDIS_URL" INFO stats | grep keyspace
   ```
   - Low cache hit rate indicates PostgreSQL fallbacks are frequent
   - Consider increasing Redis memory or TTL

2. **Check PostgreSQL Query Performance**:
   ```sql
   -- Enable slow query logging in PostgreSQL
   -- Check for slow ST_DWithin queries
   SELECT query, mean_exec_time, calls 
   FROM pg_stat_statements 
   WHERE query LIKE '%ST_DWithin%' 
   ORDER BY mean_exec_time DESC;
   ```
   - Verify spatial indexes exist on `incidents.location`
   - Check for missing indexes on `user_perimeter_state`

3. **Check Catch-Up Query Frequency**:
   ```bash
   redis-cli -u "$REDIS_URL" KEYS "user:catchup:*" | wc -l
   ```
   - High number of catch-up keys may indicate too many catch-up queries
   - Consider adjusting `CATCHUP_MIN_DISTANCE_METERS` or `CATCHUP_MIN_INTERVAL_MS`

4. **Check Function Execution Duration**:
   - Review Azure Functions metrics for execution time
   - Check for timeouts or memory issues

**Common Causes**:
- Low Redis cache hit rate (too many PostgreSQL fallbacks)
- Missing or inefficient spatial indexes
- Too many catch-up queries (thresholds too low)
- Database connection pool exhaustion
- High Service Bus message volume

**Solutions**:
- Increase Redis memory or TTL for perimeter state
- Verify spatial indexes on `incidents.location`
- Increase `CATCHUP_MIN_DISTANCE_METERS` or `CATCHUP_MIN_INTERVAL_MS` to reduce catch-up queries
- Increase `PG_MAX_CONNECTIONS` if connection pool is exhausted
- Scale Function App instances for high message volume

### State Inconsistencies

**Symptoms**: Redis state doesn't match PostgreSQL state

**Diagnosis Steps**:

1. **Compare Redis and PostgreSQL State**:
   ```bash
   # Get Redis state
   redis-cli -u "$REDIS_URL" GET "user:perimeter:<userId>:<incidentId>"
   
   # Get PostgreSQL state
   psql "$PG_CONNECTION_STRING" -c "
   SELECT user_id, incident_id, is_inside, entered_at, last_notified_at 
   FROM proximity.user_perimeter_state 
   WHERE user_id = '<userId>' AND incident_id = '<incidentId>';
   "
   ```

2. **Check Redis TTL**:
   ```bash
   redis-cli -u "$REDIS_URL" TTL "user:perimeter:<userId>:<incidentId>"
   ```
   - TTL should be ~7 days (604800 seconds)
   - Expired keys will be refreshed from PostgreSQL on next read

**How System Self-Heals**:
- Service automatically falls back to PostgreSQL on cache miss
- Redis TTL is 7 days - expired keys will be refreshed from PostgreSQL
- No explicit reconciliation needed; cache naturally refreshes on misses

**Manual Fix**:
```bash
# Delete Redis key to force refresh from PostgreSQL
redis-cli -u "$REDIS_URL" DEL "user:perimeter:<userId>:<incidentId>"
```

### Service Bus Connection Errors

**Symptoms**: DNS errors, connection timeouts, queue not found

**Diagnosis Steps**:

1. **Verify Connection String**:
   ```bash
   # Test connection string format
   echo "$SB_CONN" | grep -q "Endpoint=sb://" && echo "Valid format" || echo "Invalid format"
   ```

2. **Verify Queue Names**:
   ```bash
   az servicebus queue list \
     --namespace-name <namespace> \
     --query "[].name" \
     -o table
   ```
   - Verify `SB_LOCATIONS_QUEUE` and `SB_NOTIFICATIONS_QUEUE` exist

3. **Check Service Bus Namespace**:
   ```bash
   az servicebus namespace show \
     --name <namespace> \
     --resource-group <rg> \
     --query "status"
   ```

**Common Causes**:
- Incorrect `SB_CONN` connection string
- Queue names don't match (`SB_LOCATIONS_QUEUE`, `SB_NOTIFICATIONS_QUEUE`)
- Service Bus namespace not reachable (network/firewall)
- Insufficient permissions on Service Bus queues

### Duplicate Notifications

**Symptoms**: Users receiving multiple notifications for the same incident entry

**Diagnosis Steps**:

1. **Check Notification History**:
   ```sql
   SELECT user_id, incident_id, notification_type, delivered_at 
   FROM proximity.notification_history 
   WHERE user_id = '<userId>' AND incident_id = '<incidentId>' 
   ORDER BY delivered_at DESC;
   ```

2. **Check Last Notified Timestamp**:
   ```sql
   SELECT user_id, incident_id, last_notified_at, notification_count 
   FROM proximity.user_perimeter_state 
   WHERE user_id = '<userId>' AND incident_id = '<incidentId>';
   ```

3. **Check Reminder Interval Configuration**:
   ```bash
   echo "$PERIMETER_REMINDER_INTERVAL_MS"
   ```
   - If not set, reminders are disabled
   - If set too low, reminders may fire too frequently

**Common Causes**:
- `PERIMETER_REMINDER_INTERVAL_MS` not configured (should be set for reminders)
- Clock skew between systems
- State not properly updated after notification
- Deduplication logic not working (check `notification_history` table)

**Solutions**:
- Set `PERIMETER_REMINDER_INTERVAL_MS` to appropriate value (e.g., `3600000` for 1 hour)
- Verify `last_notified_at` timestamps are being updated correctly
- Check that notification history is being written on delivery

### Function Cannot Resolve Compiled Modules

**Symptoms**: Error about missing `di.js` or `index.js` in dist directory

**Solution**:
```bash
# From repository root, build AF2 bundle
pnpm build:af2

# Verify files exist
ls -la services/proximity-alerts/adapters/azure-functions/af2-location-processor/dist/
# Should see: di.js, index.js
```

## Testing

### Quick Test Script

A comprehensive test script validates all features by directly calling the location processor service:

```bash
# Option 1: Using the shell script (recommended)
./services/proximity-alerts/scripts/test-all-features.sh

# Option 2: Using pnpm script
pnpm --filter @intterra/proximity-alerts test:features
```

**What it tests**:
- Static incident perimeter check (entry/exit detection)
- Dynamic catch-up guardrail
- Geohash-sharded user locations
- RGI lookup on LOI update
- Notification deduplication
- Sharded notification jobs

**What it verifies**:
- PostgreSQL state (`user_perimeter_state`, `notification_jobs`, `reverse_geofence_index`)
- Redis state (`user:perimeter:*`, `user:catchup:*`, `user_locations:*`)
- Service behavior (state transitions, notification job creation, deduplication)

The script automatically handles infrastructure setup (PostgreSQL, Redis, migrations) and loads environment variables from `.env` file if present.

### Unit & Integration Tests

```bash
# Run all tests
pnpm --filter @intterra/proximity-alerts test

# Run with coverage
pnpm --filter @intterra/proximity-alerts test:coverage

# Run specific test file
pnpm --filter @intterra/proximity-alerts test perimeter-state.service.spec.ts
```

Tests use Vitest and automatically create ephemeral PostgreSQL and Redis containers via Testcontainers.

### Local Docker Testing

```bash
# Start infrastructure
docker compose --profile migrations up -d dev-pg-1 dev-pg-1-create-databases
docker compose --profile proximity-alerts up -d dev-redis-1

# Run migrations
docker compose --profile proximity-alerts up --build proximity-alerts-migrate

# Start AF2 container
docker compose --profile proximity-alerts up --build proximity-alerts-af2
```

## Reference

### Event Formats

#### Location Event

Send to `SB_LOCATIONS_QUEUE`:

```json
{
  "userId": "00000000-0000-4000-8000-000000000001",
  "lat": 40.7589,
  "lon": -73.9851,
  "proximityKm": 2,
  "timestamp": 1730352000000,
  "metadata": {
    "device": "ios",
    "accuracy": 10
  }
}
```

**Constraints**:
- `userId`: Valid UUID string
- `lat`: -90 to 90
- `lon`: -180 to 180
- `proximityKm`: Optional, > 0 and ≤ 10,000
- `timestamp`: Optional, milliseconds since epoch
- `metadata`: Optional, arbitrary JSON object

#### LOI Update Event

When `ENABLE_LOI_EVENTS_IN_LOCATION_STREAM=true`, send to `SB_LOCATIONS_QUEUE`:

```json
{
  "loiId": "11111111-1111-4111-8111-111111111111",
  "userId": "00000000-0000-4000-8000-000000000001",
  "lat": 40.7589,
  "lon": -73.9851,
  "radiusMeters": 1000,
  "enabled": true,
  "eventType": "upsert",
  "incidentCreationTimestamp": "2024-01-15T10:30:00Z"
}
```

#### Notification Job Event

Published to `SB_NOTIFICATIONS_QUEUE`:

```json
{
  "jobId": "22222222-2222-4222-8222-222222222222",
  "userId": "00000000-0000-4000-8000-000000000001",
  "incidentId": "33333333-3333-4333-8333-333333333333",
  "status": "PENDING",
  "shardId": 5,
  "eventType": "notification.job.created",
  "occurredAt": "2024-01-15T10:30:00.000Z",
  "metadata": {}
}
```

**Partition Key**: The `shardId` is used as the partition key for Service Bus messages.

### Database Schema

**Schema**: `proximity`

**Key Tables**:
- `incidents`: Incident data with PostGIS geography `location` and `radius_meters`
- `locations_of_interest`: User-defined locations of interest
- `reverse_geofence_index`: Pre-computed incident-LOI relationships (partitioned by `incident_creation_timestamp`)
- `user_perimeter_state`: User perimeter state per incident (primary key: `user_id`, `incident_id`)
- `notification_jobs`: Notification jobs with `shard_id` for partitioning
- `notification_history`: Delivery history for deduplication

### Redis Key Patterns

- `user:perimeter:{userId}:{incidentId}`: Perimeter state cache (7-day TTL)
- `user:catchup:{userId}`: Catch-up guardrail state (lat, lon, timestamp, 24-hour TTL)
- `user_locations:{geohashPrefix}`: Sharded location GeoSets
- `user:location:{userId}`: Individual user location (lat, lon, timestamp, 24-hour TTL)

### Directory Structure

```
services/proximity-alerts/
├── adapters/                    # External interface adapters
│   └── azure-functions/
│       └── af2-location-processor/
│           ├── index.ts         # Azure Functions v4 Service Bus queue trigger
│           ├── host.json         # Functions host configuration
│           └── Dockerfile.af2   # AF2 container image
├── app/                         # Application services
│   ├── services/                # Core business logic services
│   └── utils/                   # Utilities (event helpers, geohash)
├── domain/                      # Domain models and interfaces
│   ├── entities/                # Domain entities
│   ├── interfaces/              # Service interfaces
│   ├── repositories/             # Repository interfaces
│   └── types/                    # Domain types (events, jobs)
├── infrastructure/               # Repositories, DB, external clients
│   ├── config/                   # Configuration
│   ├── database/                 # Database setup and migrations
│   ├── repositories/              # Repository implementations
│   ├── services/                  # Infrastructure services
│   └── redis/                     # Redis setup
├── scripts/                      # Test scripts
│   ├── test-all-features.ts      # Comprehensive feature test
│   └── test-all-features.sh      # Test script wrapper
├── di.ts                         # Dependency injection composition root
├── Dockerfile.proximity-alerts-migrations  # Migrations Docker image
└── README.md                     # This file
```

Tests are co-located next to source files using the pattern `*.spec.ts`.