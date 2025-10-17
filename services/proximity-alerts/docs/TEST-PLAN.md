# Test Plan for Proximity Alerts Service

This document provides comprehensive test cases and example data for validating the proximity alerts service functionality. It covers core perimeter detection features with complex scenarios across all testing approaches.

## Table of Contents

1. [Overview](#overview)
2. [Test Environment Setup](#test-environment-setup)
3. [Core Feature Test Cases](#core-feature-test-cases)
4. [Complex Scenarios](#complex-scenarios)
5. [Test Data Examples](#test-data-examples)
6. [Testing Approaches](#testing-approaches)
7. [Verification Matrix](#verification-matrix)
8. [Quick Reference](#quick-reference)

## Overview

### Purpose
This test plan validates the core perimeter detection functionality of the proximity alerts service, ensuring reliable entry/exit detection, state management, and notification processing.

### Scope
- **Static Incident Perimeter Detection**: Entry, exit, and reminder logic
- **State Management**: Redis caching and PostgreSQL persistence
- **Notification Queue**: Deduplication and job creation
- **Error Handling**: Invalid data and infrastructure failures
- **Performance**: High volume and concurrent scenarios

### Related Documentation
- **[AF2 Features](AF2-FEATURES.md)** - Technical and business features overview
- **[Local Testing Guide](LOCAL-TESTING.md)** - Comprehensive testing setup instructions
- **[Data Flow](DATA-FLOW.md)** - Architecture and data storage explanation

## Test Environment Setup

### Prerequisites

**All Approaches**:
- Docker & Docker Compose
- pnpm package manager
- Node.js 18 or 20

**Direct Testing**:
- PostgreSQL client (optional)

**Docker Testing**:
- PostgreSQL client (optional)

**Event Hub Testing**:
- Azure Event Hub namespace and hub
- Azure Functions Core Tools v4
- Azure CLI (optional)

### Quick Infrastructure Setup

```bash
# From repository root
cd /Users/lovishmahajan/projects/horizon-platform

# Start infrastructure
docker compose --profile migrations up -d dev-pg-1 dev-pg-1-create-databases
docker compose --profile proximity-alerts up -d dev-redis-1

# Run migrations and seed data
docker compose --profile migrations up --build proximity-alerts-migrate
docker exec -i horizon-platform-dev-pg-1 psql -U local-admin -d proximity < services/proximity-alerts/infrastructure/database/seed/01_proximity_sample_data.sql

# Build DI bundle
npx esbuild services/proximity-alerts/app/di.ts \
  --bundle --platform=node --format=cjs \
  --outfile=services/proximity-alerts/adapters/azure-functions/af2-location-processor/dist/di.js \
  --tsconfig=services/proximity-alerts/tsconfig.json
```

For detailed setup instructions, see the [Local Testing Guide](LOCAL-TESTING.md).

## Core Feature Test Cases

### Static Incident Perimeter Detection

#### TC-001: Entry Detection
**Objective**: Verify user entry into incident perimeter triggers notification

**Test Data**:
```json
{
  "userId": "11111111-1111-1111-1111-111111111111",
  "lat": 40.7590,
  "lon": -73.9852,
  "proximityKm": 2,
  "timestamp": 1697000000000
}
```

**Setup**: Use seeded incident "Times Square" at `(40.7589, -73.9851)` with 500m radius

**Expected Result**: 
- State transition: `outside → inside`
- Notification job created
- `is_inside = true` in database

#### TC-002: Exit Detection
**Objective**: Verify user exit from incident perimeter updates state without notification

**Test Data**:
```json
{
  "userId": "11111111-1111-1111-1111-111111111111",
  "lat": 40.8000,
  "lon": -73.9000,
  "proximityKm": 2,
  "timestamp": 1697000001000
}
```

**Setup**: User previously inside perimeter (run TC-001 first)

**Expected Result**:
- State transition: `inside → outside`
- No notification job created
- `is_inside = false` in database

#### TC-003: Periodic Reminders
**Objective**: Verify reminder notifications for users staying inside perimeter

**Test Data**:
```json
{
  "userId": "11111111-1111-1111-1111-111111111111",
  "lat": 40.7591,
  "lon": -73.9853,
  "proximityKm": 2,
  "timestamp": 1697000002000
}
```

**Setup**: 
1. User inside perimeter (run TC-001)
2. Update `last_notified_at` to 31 minutes ago:
```sql
UPDATE proximity.user_perimeter_state 
SET last_notified_at = NOW() - INTERVAL '31 minutes'
WHERE user_id = '11111111-1111-1111-1111-111111111111';
```

**Expected Result**:
- State transition: `inside → inside`
- Reminder notification job created
- `notification_count` incremented

#### TC-004: Multi-Incident Tracking
**Objective**: Verify handling of multiple incidents for same user

**Test Data**:
```json
{
  "userId": "11111111-1111-1111-1111-111111111111",
  "lat": 40.7589,
  "lon": -73.9851,
  "proximityKm": 2,
  "timestamp": 1697000003000
}
```

**Setup**: Create additional incident near Times Square:
```sql
INSERT INTO proximity.incidents (
  incident_id, tenant_id, name, description, location, radius_meters, status, 
  incident_creation_timestamp, created_at, updated_at
) VALUES (
  gen_random_uuid(), 't-1', 'Test Multi-Incident', 'Second incident for multi-test',
  ST_GeogFromText('POINT(-73.9850 40.7590)'), 300, 'active', 
  NOW() - INTERVAL '3 minutes', NOW(), NOW()
);
```

**Expected Result**:
- Multiple perimeter states created
- Separate notifications for each incident
- Independent state tracking

### State Management

#### TC-005: Redis Cache Hit
**Objective**: Verify state retrieval from Redis cache

**Test Data**: Same as TC-001

**Setup**: Run TC-001 first to populate cache

**Expected Result**:
- State retrieved from Redis key: `user:perimeter:11111111-1111-1111-1111-111111111111:{incidentId}`
- Fast response time (<1ms)

#### TC-006: Redis Cache Miss
**Objective**: Verify fallback to PostgreSQL when cache miss

**Test Data**: Same as TC-001

**Setup**: Clear Redis cache:
```bash
docker exec -it horizon-platform-dev-redis-1 redis-cli FLUSHALL
```

**Expected Result**:
- State retrieved from PostgreSQL
- Cache updated for future reads
- Correct fallback behavior

#### TC-007: State Persistence
**Objective**: Verify PostgreSQL as source of truth

**Test Data**: Same as TC-001

**Expected Result**:
- State persisted in `proximity.user_perimeter_state` table
- ACID compliance maintained
- Data survives Redis restarts

### Notification Queue

#### TC-008: Notification Deduplication
**Objective**: Verify duplicate notifications are prevented

**Test Data**: Same as TC-001 (run twice)

**Setup**: Run TC-001, then run again immediately

**Expected Result**:
- First run: Notification job created
- Second run: No duplicate job created
- Deduplication logic working

#### TC-009: Job Creation
**Objective**: Verify Cosmos DB notification job creation

**Test Data**: Same as TC-001

**Expected Result**:
- Job created in `notification_jobs` container
- Status: `PENDING`
- Proper shard distribution

## Complex Scenarios

### Edge Cases

#### TC-010: Boundary Testing
**Objective**: Test user exactly at perimeter edge

**Test Data**:
```json
{
  "userId": "22222222-2222-2222-2222-222222222222",
  "lat": 40.7589,
  "lon": -73.9851,
  "proximityKm": 2,
  "timestamp": 1697000004000
}
```

**Setup**: Calculate exact boundary coordinates (500m from Times Square center)

**Expected Result**:
- Consistent behavior at boundary
- Proper distance calculation

#### TC-011: Rapid Movement
**Objective**: Test quick entry/exit cycles

**Test Data Sequence**:
```json
[
  {
    "userId": "33333333-3333-3333-3333-333333333333",
    "lat": 40.8000,
    "lon": -73.9000,
    "proximityKm": 2,
    "timestamp": 1697000005000
  },
  {
    "userId": "33333333-3333-3333-3333-333333333333",
    "lat": 40.7590,
    "lon": -73.9852,
    "proximityKm": 2,
    "timestamp": 1697000006000
  },
  {
    "userId": "33333333-3333-3333-3333-333333333333",
    "lat": 40.8000,
    "lon": -73.9000,
    "proximityKm": 2,
    "timestamp": 1697000007000
  }
]
```

**Expected Result**:
- Proper state transitions
- No notification spam
- Consistent state tracking

#### TC-012: Stale State
**Objective**: Test handling of old cache data

**Test Data**: Same as TC-001

**Setup**: 
1. Run TC-001
2. Manually update Redis with stale data
3. Run test again

**Expected Result**:
- Stale data detected and corrected
- Fresh data from PostgreSQL
- Cache updated

### Error Handling

#### TC-013: Invalid Location Data
**Objective**: Test handling of malformed coordinates

**Test Data**:
```json
{
  "userId": "44444444-4444-4444-4444-444444444444",
  "lat": "invalid-latitude",
  "lon": -73.9851,
  "proximityKm": 2,
  "timestamp": 1697000008000
}
```

**Expected Result**:
- Graceful error handling
- Invalid event skipped
- No system crash

#### TC-014: Database Failure
**Objective**: Test connection loss handling

**Test Data**: Same as TC-001

**Setup**: Stop PostgreSQL container during test

**Expected Result**:
- Connection error handled gracefully
- Retry logic activated
- No data corruption

#### TC-015: Redis Failure
**Objective**: Test cache unavailable fallback

**Test Data**: Same as TC-001

**Setup**: Stop Redis container during test

**Expected Result**:
- Fallback to PostgreSQL only
- System continues functioning
- Cache rebuilt when Redis restored

### High Volume

#### TC-016: Concurrent Users
**Objective**: Test multiple users simultaneously

**Test Data**: Generate 10 users with different coordinates:
```bash
for i in {1..10}; do
  echo "{
    \"userId\": \"user-$i-$(uuidgen | tr '[:upper:]' '[:lower:]')\",
    \"lat\": $(echo "40.7589 + ($RANDOM % 100) / 10000" | bc -l),
    \"lon\": $(echo "-73.9851 + ($RANDOM % 100) / 10000" | bc -l),
    \"proximityKm\": 2,
    \"timestamp\": $(date +%s000)
  }"
done
```

**Expected Result**:
- All users processed correctly
- No race conditions
- Consistent state updates

#### TC-017: Batch Processing
**Objective**: Test multiple events per user

**Test Data**: Batch of 5 events for same user:
```json
[
  {
    "userId": "55555555-5555-5555-5555-555555555555",
    "lat": 40.8000,
    "lon": -73.9000,
    "proximityKm": 2,
    "timestamp": 1697000009000
  },
  {
    "userId": "55555555-5555-5555-5555-555555555555",
    "lat": 40.7590,
    "lon": -73.9852,
    "proximityKm": 2,
    "timestamp": 1697000010000
  },
  {
    "userId": "55555555-5555-5555-5555-555555555555",
    "lat": 40.7591,
    "lon": -73.9853,
    "proximityKm": 2,
    "timestamp": 1697000011000
  },
  {
    "userId": "55555555-5555-5555-5555-555555555555",
    "lat": 40.7592,
    "lon": -73.9854,
    "proximityKm": 2,
    "timestamp": 1697000012000
  },
  {
    "userId": "55555555-5555-5555-5555-555555555555",
    "lat": 40.8000,
    "lon": -73.9000,
    "proximityKm": 2,
    "timestamp": 1697000013000
  }
]
```

**Expected Result**:
- All events processed in batch
- Efficient processing
- Correct state transitions

#### TC-018: Large Incident Count
**Objective**: Test scalability with many incidents

**Test Data**: Same as TC-001

**Setup**: Create 100 test incidents:
```sql
DO $$
DECLARE
    i INTEGER;
BEGIN
    FOR i IN 1..100 LOOP
        INSERT INTO proximity.incidents (
            incident_id, tenant_id, name, description, location, radius_meters, status, 
            incident_creation_timestamp, created_at, updated_at
        ) VALUES (
            gen_random_uuid(), 't-1', 'Test Incident ' || i, 'Scalability test incident',
            ST_GeogFromText('POINT(' || (-73.9851 + (i * 0.001)) || ' ' || (40.7589 + (i * 0.001)) || ')'), 
            500, 'active', NOW() - INTERVAL '5 minutes', NOW(), NOW()
        );
    END LOOP;
END $$;
```

**Expected Result**:
- Efficient spatial queries
- Reasonable processing time
- No performance degradation

## Test Data Examples

### Sample User IDs
```bash
# Primary test user
USER_ID="11111111-1111-1111-1111-111111111111"

# Secondary test users
USER_ID_2="22222222-2222-2222-2222-222222222222"
USER_ID_3="33333333-3333-3333-3333-333333333333"
USER_ID_4="44444444-4444-4444-4444-444444444444"
USER_ID_5="55555555-5555-5555-5555-555555555555"
```

### Sample Coordinates (NYC Area)
```bash
# Times Square area (matches seeded incident)
TIMES_SQUARE_LAT=40.7589
TIMES_SQUARE_LON=-73.9851

# Inside perimeter (~100m from center)
INSIDE_LAT=40.7590
INSIDE_LON=-73.9852

# Outside perimeter (~2km from center)
OUTSIDE_LAT=40.8000
OUTSIDE_LON=-73.9000

# Boundary testing (~500m from center)
BOUNDARY_LAT=40.7634
BOUNDARY_LON=-73.9851
```

### Seeded Incidents
```sql
-- Query seeded incidents
SELECT incident_id, name, ST_AsText(location) as location_text, radius_meters, status 
FROM proximity.incidents WHERE status = 'active';
```

Expected output:
```
                incident_id                |      name       | location_text | radius_meters | status
------------------------------------------+-----------------+---------------+---------------+--------
 abc-123-def-456-ghi-789-jkl-012-mno-345  | Times Square    | POINT(-73.9851 40.7589) | 500 | active
 def-456-ghi-789-jkl-012-mno-345-pqr-678  | Central Park    | POINT(-73.9654 40.7829) | 800 | active
 ghi-789-jkl-012-mno-345-pqr-678-stu-901  | Brooklyn Bridge | POINT(-73.9969 40.7061) | 1000 | active
```

## Testing Approaches

### Direct Testing (TC-001 through TC-009)

**Best for**: Fast iteration, unit testing, debugging

**Setup**:
```bash
cd services/proximity-alerts/adapters/azure-functions/af2-location-processor
cp local.settings.sample.json local.settings.json
```

**Test Script Template**:
```bash
node -e "
const fs = require('fs');
const settings = JSON.parse(fs.readFileSync('local.settings.json', 'utf8'));
for (const [k, v] of Object.entries(settings.Values || {})) process.env[k] = v;
require('./dist/di.js').then(async ({ createProximityAlertsContainer }) => {
  const container = await createProximityAlertsContainer();
  const events = [{
    body: {
      userId: '11111111-1111-1111-1111-111111111111',
      lat: 40.7590,
      lon: -73.9852,
      proximityKm: 2,
      timestamp: Date.now()
    }
  }];
  await container.locationProcessorService.processLocationEvents(events, { partitionId: 'test' });
  console.log('Test completed');
});
"
```

### Docker Container Testing (TC-010 through TC-015)

**Best for**: Production-like environment, container validation

**Setup**:
```bash
docker compose --profile proximity-alerts up --build proximity-alerts-af2
```

**Test Script Template**:
```bash
docker exec -it horizon-platform-proximity-alerts-af2 bash -lc 'node - <<"EOF"
(async () => {
  const { createProximityAlertsContainer } = require("/workspace/services/proximity-alerts/adapters/azure-functions/af2-location-processor/dist/di.js");
  const container = await createProximityAlertsContainer();
  
  const events = [{
    body: {
      userId: "11111111-1111-1111-1111-111111111111",
      lat: 40.7590,
      lon: -73.9852,
      proximityKm: 2,
      timestamp: Date.now()
    }
  }];
  
  await container.locationProcessorService.processLocationEvents(events, { partitionId: "container-test" });
  console.log("✅ Test completed");
})();
EOF'
```

### Event Hub Integration (TC-016 through TC-018)

**Best for**: End-to-end validation, performance testing

**Setup**:
```bash
# Start Functions host
func start --port 7072
```

**Test Script Template**:
```bash
# Send single event
az eventhubs event send \
  --resource-group proximity-test-rg \
  --namespace-name proximity-test-ns \
  --eventhub-name locations-eh \
  --body '{
    "userId": "11111111-1111-1111-1111-111111111111",
    "lat": 40.7590,
    "lon": -73.9852,
    "proximityKm": 2,
    "timestamp": '$(date +%s000)'
  }'

# Send batch of events
for i in {1..10}; do
  az eventhubs event send \
    --resource-group proximity-test-rg \
    --namespace-name proximity-test-ns \
    --eventhub-name locations-eh \
    --body "{
      \"userId\": \"user-$i\",
      \"lat\": $(echo "40.7589 + ($RANDOM % 100) / 10000" | bc -l),
      \"lon\": $(echo "-73.9851 + ($RANDOM % 100) / 10000" | bc -l),
      \"proximityKm\": 2,
      \"timestamp\": $(date +%s000)
    }"
  sleep 0.1
done
```

## Verification Matrix

| Test Case | Expected PostgreSQL State | Expected Redis Cache | Expected Cosmos Jobs | Verification Commands |
|-----------|---------------------------|----------------------|---------------------|----------------------|
| TC-001 | `is_inside=true`, `notification_count=1` | `user:perimeter:{userId}:{incidentId}` with `isInside=true` | 1 job with `notificationType=ENTRY` | `SELECT * FROM proximity.user_perimeter_state WHERE user_id='11111111-1111-1111-1111-111111111111'` |
| TC-002 | `is_inside=false` | `isInside=false` | No new jobs | `SELECT is_inside FROM proximity.user_perimeter_state WHERE user_id='11111111-1111-1111-1111-111111111111'` |
| TC-003 | `notification_count` incremented | `lastNotifiedAt` updated | 1 job with `notificationType=REMINDER` | `SELECT notification_count FROM proximity.user_perimeter_state WHERE user_id='11111111-1111-1111-1111-111111111111'` |
| TC-004 | Multiple rows for different incidents | Multiple cache keys | Multiple jobs | `SELECT COUNT(*) FROM proximity.user_perimeter_state WHERE user_id='11111111-1111-1111-1111-111111111111'` |
| TC-005 | N/A | Cache hit | N/A | `redis-cli HGETALL user:perimeter:11111111-1111-1111-1111-111111111111:{incidentId}` |
| TC-006 | State retrieved from DB | Cache updated | N/A | Check logs for "cache miss" |
| TC-007 | Persistent state | N/A | N/A | `SELECT * FROM proximity.user_perimeter_state ORDER BY updated_at DESC` |
| TC-008 | Same state | Same cache | No duplicate jobs | `SELECT COUNT(*) FROM notification_jobs WHERE userId='11111111-1111-1111-1111-111111111111'` |
| TC-009 | N/A | N/A | Job in `notification_jobs` | Query Cosmos DB for jobs |

### Verification Commands

**PostgreSQL Verification**:
```sql
-- Check user perimeter states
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

-- Check incidents
SELECT incident_id, name, radius_meters, status 
FROM proximity.incidents 
WHERE status = 'active';

-- Check recent activity
SELECT * FROM proximity.user_perimeter_state 
WHERE updated_at > NOW() - INTERVAL '1 hour'
ORDER BY updated_at DESC;
```

**Redis Verification**:
```bash
# Connect to Redis
docker exec -it horizon-platform-dev-redis-1 redis-cli

# Check perimeter state keys
KEYS user:perimeter:*

# Get specific state
HGETALL user:perimeter:11111111-1111-1111-1111-111111111111:{incidentId}

# Check user locations
KEYS user_locations:*

# Check catch-up data
KEYS user:catchup:*
```

**Cosmos DB Verification**:
```bash
# Query notification jobs
pnpm tsx scripts/query-cosmos-jobs.ts --user="11111111-1111-1111-1111-111111111111"

# List all recent jobs
pnpm tsx scripts/query-cosmos-jobs.ts --list-all

# List notification history
pnpm tsx scripts/query-cosmos-jobs.ts --list-history
```

## Quick Reference

### Command Templates

**Run Direct Test**:
```bash
cd services/proximity-alerts/adapters/azure-functions/af2-location-processor
node -e "
const fs = require('fs');
const settings = JSON.parse(fs.readFileSync('local.settings.json', 'utf8'));
for (const [k, v] of Object.entries(settings.Values || {})) process.env[k] = v;
require('./dist/di.js').then(async ({ createProximityAlertsContainer }) => {
  const container = await createProximityAlertsContainer();
  const events = [{ body: { userId: 'USER_ID', lat: LAT, lon: LON, proximityKm: 2, timestamp: Date.now() } }];
  await container.locationProcessorService.processLocationEvents(events, { partitionId: 'test' });
  console.log('Test completed');
});
"
```

**Run Docker Test**:
```bash
docker exec -it horizon-platform-proximity-alerts-af2 bash -lc 'node - <<"EOF"
(async () => {
  const { createProximityAlertsContainer } = require("/workspace/services/proximity-alerts/adapters/azure-functions/af2-location-processor/dist/di.js");
  const container = await createProximityAlertsContainer();
  const events = [{ body: { userId: "USER_ID", lat: LAT, lon: LON, proximityKm: 2, timestamp: Date.now() } }];
  await container.locationProcessorService.processLocationEvents(events, { partitionId: "test" });
  console.log("✅ Test completed");
})();
EOF'
```

**Send Event Hub Event**:
```bash
az eventhubs event send \
  --resource-group proximity-test-rg \
  --namespace-name proximity-test-ns \
  --eventhub-name locations-eh \
  --body '{"userId":"USER_ID","lat":LAT,"lon":LON,"proximityKm":2,"timestamp":'$(date +%s000)'}'
```

### Sample Data Quick Copy

**User IDs**:
- `11111111-1111-1111-1111-111111111111` (Primary test user)
- `22222222-2222-2222-2222-222222222222` (Secondary test user)
- `33333333-3333-3333-3333-333333333333` (Rapid movement test)
- `44444444-4444-4444-4444-444444444444` (Error handling test)
- `55555555-5555-5555-5555-555555555555` (Batch processing test)

**Coordinates**:
- Times Square: `40.7589, -73.9851`
- Inside perimeter: `40.7590, -73.9852`
- Outside perimeter: `40.8000, -73.9000`
- Boundary test: `40.7634, -73.9851`

**Seeded Incidents**:
- Times Square: 500m radius
- Central Park: 800m radius  
- Brooklyn Bridge: 1000m radius

### Environment Variables Quick Reference

```bash
# Core service variables
PG_CONNECTION_STRING="postgresql://local-admin:local-dev@localhost:5433/proximity"
REDIS_URL="redis://localhost:6379"
COSMOS_ENDPOINT="https://your-cosmos-account.documents.azure.com:443/"
COSMOS_KEY="your-cosmos-key"
COSMOS_DB="proximity-db"

# Event Hub variables
EH_CONN="Endpoint=sb://your-namespace.servicebus.windows.net/;SharedAccessKeyName=...;SharedAccessKey=..."
EH_LOCATIONS="locations-eh"
EH_CONSUMER_GROUP="af2-cg"

# Configuration variables
PERIMETER_REMINDER_INTERVAL_MS="1800000"
CATCHUP_MIN_DISTANCE_METERS="200"
CATCHUP_MIN_INTERVAL_MS="300000"
USER_LOCATIONS_GEOHASH_PRECISION="5"
```

---

This test plan provides comprehensive coverage of the proximity alerts service functionality with ready-to-use test cases and verification steps. For detailed setup instructions, refer to the [Local Testing Guide](LOCAL-TESTING.md).
