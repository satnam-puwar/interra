# AF2 Location Processor Features

The AF2 (Azure Function 2) Location Processor is the core component of the proximity alerts service, providing real-time location event processing and incident perimeter detection capabilities.

## Architecture

The AF2 Location Processor is an **event-driven service** following Domain-Driven Design (DDD) principles:

- **Event Boundary**: Receives events from Azure Event Hub with string IDs
- **Type Conversion**: Converts string IDs to UUID types for internal processing
- **Application Layer**: Orchestrates multiple services for location processing
- **Infrastructure**: Uses PostgreSQL (PostGIS), Redis, and Cosmos DB

For detailed architecture documentation, see [Architecture Guide](ARCHITECTURE.md).

## Type Safety

The service maintains strict type safety throughout:

- ✅ **Zero `any` in production code** - All code is fully typed
- ✅ **UUID types internally** - Domain and application layers use `UUID` type
- ✅ **String at boundaries** - Event Hub events use `string` IDs
- ✅ **Automatic conversion** - Helper functions handle string ↔ UUID conversion

For type handling patterns, see [Standards Compliance](STANDARDS-COMPLIANCE.md).

## Technical Features

### Azure Functions v4 Code-First Model
- **Event Hub Trigger**: Processes location events from Azure Event Hubs using the `locations-eh` hub
- **Batch Processing**: Handles multiple events per invocation for improved throughput
- **Code-First Configuration**: Uses TypeScript code-first approach instead of `function.json`
- **DI Container Integration**: Lazy-loads dependency injection container for optimal cold start performance

```typescript
// Event Hub trigger configuration
const ehTrigger = trigger.generic({
  type: 'eventHubTrigger',
  name: 'events',
  direction: 'in',
  eventHubName: '%EH_LOCATIONS%',
  connection: 'EH_CONN',
  consumerGroup: '%EH_CONSUMER_GROUP%',
  cardinality: 'many',
});
```

### Containerized Deployment
- **Custom Docker Image**: Deployed as a Linux container on Azure Functions
- **Multi-stage Build**: Optimized image size with compiled TypeScript
- **Environment Configuration**: Supports both local development and production settings

### Performance Optimizations
- **Lazy Initialization**: DI container created only when needed
- **Batch Processing**: Configurable batch sizes for optimal throughput
- **Connection Pooling**: Efficient database and Redis connection management

## Business Features

### Static Incident Perimeter Check
The core feature that detects when users enter, exit, or remain within incident perimeters.

#### Entry Detection
- **Automatic Detection**: Monitors user location updates against active incident perimeters
- **Distance Calculation**: Uses PostGIS spatial functions for accurate distance measurements
- **Immediate Notification**: Triggers entry notifications when users cross perimeter boundaries

#### Exit Detection
- **State Tracking**: Records when users leave incident perimeters
- **No Notifications**: Exit events are tracked for state management but don't trigger notifications (per requirements)
- **Cleanup Logic**: Maintains accurate perimeter state for future calculations

#### Periodic Reminders
- **Configurable Intervals**: Default 30-minute reminder intervals (configurable via `PERIMETER_REMINDER_INTERVAL_MS`)
- **Smart Timing**: Only sends reminders if user remains inside and sufficient time has elapsed
- **Prevents Spam**: Avoids duplicate notifications through deduplication logic

#### Multi-Incident Support
- **Independent Tracking**: Handles multiple incidents simultaneously for each user
- **State Isolation**: Each incident maintains separate perimeter state
- **Concurrent Processing**: Processes all relevant incidents in a single location update

### Dynamic Catch-Up Guardrail
Prevents excessive database queries by implementing intelligent catch-up logic.

#### Movement-Based Triggers
- **Distance Threshold**: Triggers catch-up when user moves more than `CATCHUP_MIN_DISTANCE_METERS` (default: 200m)
- **Time-Based Triggers**: Triggers catch-up after `CATCHUP_MIN_INTERVAL_MS` (default: 5 minutes)
- **Efficient Queries**: Uses `ST_DWithin` with scoped incident queries for recent incidents only

#### Implementation Details
```typescript
// Catch-up logic example
if (shouldRunCatchUp(userId, currentLocation, lastCatchUp)) {
  const recentIncidents = await findIncidentsSince(
    lastCatchUp.timestamp,
    currentLocation,
    catchUpRadius
  );
  await processIncidentTransitions(userId, recentIncidents);
}
```

### Geohash-Sharded User Location Storage
Improves scalability by distributing user location data across Redis keys.

#### Sharding Strategy
- **Geohash Precision**: Configurable precision via `USER_LOCATIONS_GEOHASH_PRECISION` (default: 5)
- **Key Pattern**: `user_locations:{geohashPrefix}` instead of global `user:locations`
- **Spatial Locality**: Users in similar geographic areas share the same shard

#### Benefits
- **Reduced Contention**: Multiple users can update locations concurrently
- **Better Performance**: Smaller Redis operations per shard
- **Scalability**: Supports high-volume location updates

### RGI Lookup on LOI Update
Handles Location of Interest (LOI) updates efficiently using precomputed indices.

#### Reverse Geofence Index (RGI)
- **Precomputed Candidates**: Stores incident candidates for each LOI
- **Fast Lookups**: Retrieves relevant incidents without spatial queries
- **Transition Evaluation**: Processes missed notifications when LOI is enabled/updated

#### Mixed Event Routing
- **Optional Feature**: Controlled by `ENABLE_LOI_EVENTS_IN_LOCATION_STREAM`
- **Single Stream**: Processes both location and LOI events on the same Event Hub
- **Event Validation**: Automatically routes events based on payload structure

### Centralized Notification Deduplication + Queueing
Ensures reliable notification delivery without duplicates.

#### Deduplication Logic
- **History Check**: Verifies against `notification_history` container
- **In-Flight Check**: Prevents duplicate jobs for same user/incident
- **Batch Processing**: Groups transitions for efficient deduplication

#### Queue Management
- **Cosmos DB Jobs**: Stores notification jobs in `notification_jobs` container
- **Status Tracking**: Jobs flow through `PENDING` → `PROCESSING` → `DONE`/`FAILED`
- **Shard Distribution**: Uses `shardId` for efficient worker queries

## Configuration Options

### Core Service Variables
```bash
# Event Hub Configuration
EH_CONN="Endpoint=sb://namespace.servicebus.windows.net/;SharedAccessKeyName=...;SharedAccessKey=..."
EH_LOCATIONS="locations-eh"
EH_CONSUMER_GROUP="af2-cg"

# Storage Configuration
PG_CONNECTION_STRING="postgresql://user:pass@host:port/db"
REDIS_URL="redis://host:port"
COSMOS_ENDPOINT="https://account.documents.azure.com:443/"
COSMOS_KEY="your-cosmos-key"
COSMOS_DB="proximity-db"
```

### Perimeter Check Configuration
```bash
# Reminder Settings
PERIMETER_REMINDER_INTERVAL_MS="1800000"  # 30 minutes

# User Preferences (Optional)
USER_RADIUS_PREFERENCE_TABLE="user_radius_preferences"
```

### Catch-Up and Sharding Configuration
```bash
# Catch-Up Thresholds
CATCHUP_MIN_DISTANCE_METERS="200"
CATCHUP_MIN_INTERVAL_MS="300000"  # 5 minutes

# Geohash Precision
USER_LOCATIONS_GEOHASH_PRECISION="5"
```

### Mixed Event Routing
```bash
# Enable LOI events in location stream
ENABLE_LOI_EVENTS_IN_LOCATION_STREAM="true"
```

## Use Cases

### Emergency Response
- **Incident Alerts**: Notify users entering emergency zones
- **Evacuation Guidance**: Provide location-based safety information
- **Real-time Updates**: Process location changes as users move

### Safety Monitoring
- **Perimeter Violations**: Detect unauthorized access to restricted areas
- **Compliance Tracking**: Monitor user adherence to safety protocols
- **Audit Trail**: Maintain complete history of perimeter interactions

### Location-Based Services
- **Proximity Marketing**: Trigger location-based offers or notifications
- **Asset Tracking**: Monitor equipment or vehicle locations
- **Geofencing**: Implement custom geographic boundaries

## Performance Characteristics

### Throughput
- **Batch Processing**: Handles multiple events per invocation
- **Concurrent Users**: Supports thousands of simultaneous users
- **Event Rate**: Processes high-frequency location updates

### Latency
- **Cold Start**: ~2-3 seconds for container initialization
- **Warm Processing**: Sub-second event processing
- **Database Queries**: Optimized PostGIS spatial queries

### Scalability
- **Horizontal Scaling**: Azure Functions auto-scaling
- **Database Scaling**: Connection pooling and query optimization
- **Cache Efficiency**: Redis caching for frequently accessed data

## Monitoring and Observability

### Logging
- **Structured Logging**: JSON-formatted logs with correlation IDs
- **Performance Metrics**: Processing times and batch sizes
- **Error Tracking**: Detailed error information with stack traces

### Metrics
- **Event Processing Rate**: Events processed per minute
- **Perimeter Transitions**: Entry/exit/reminder counts
- **Database Performance**: Query execution times and cache hit rates

### Health Checks
- **Dependency Monitoring**: Database, Redis, and Cosmos DB connectivity
- **Function Health**: Azure Functions runtime status
- **Custom Metrics**: Business-specific KPIs and alerts
