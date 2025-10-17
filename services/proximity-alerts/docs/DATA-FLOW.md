# Data Flow Architecture

This document explains how data flows through the proximity alerts system, where it's stored, and why each storage layer is used.

## High-Level Data Flow

```
┌─────────────────┐    ┌──────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Location      │───▶│   AF2 Function    │───▶│   PostgreSQL    │───▶│   Notification  │
│   Events        │    │   Processor      │    │   (Source of    │    │   Workers       │
│   (Event Hub)   │    │                  │    │    Truth)       │    │                 │
└─────────────────┘    └──────────────────┘    └─────────────────┘    └─────────────────┘
                                │                        │
                                ▼                        ▼
                       ┌──────────────────┐    ┌─────────────────┐
                       │      Redis       │    │    Cosmos DB    │
                       │   (Fast Cache)   │    │ (Notification  │
                       │                  │    │     Queue)      │
                       └──────────────────┘    └─────────────────┘
```

## Detailed Data Flow

### 1. Event Ingestion
**Where**: Azure Event Hub (`locations-eh`)
**What**: Location events from mobile devices/applications
**Format**:
```json
{
  "userId": "11111111-1111-1111-1111-111111111111",
  "lat": 40.7589,
  "lon": -73.9851,
  "proximityKm": 2,
  "timestamp": 1697000000000
}
```

### 2. Event Processing (AF2 Function)
**Where**: Azure Functions runtime
**What**: Validates, routes, and processes events
**Process**:
1. Receive batch of events from Event Hub
2. Validate event structure and data
3. Route to appropriate processor (location vs LOI)
4. Initialize DI container if needed
5. Process events through business logic

### 3. Perimeter State Management
**Where**: PostgreSQL + Redis
**What**: User perimeter states for each incident

#### PostgreSQL (Source of Truth)
**Table**: `proximity.user_perimeter_state`
**Schema**:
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

**Why PostgreSQL**:
- ACID compliance for data integrity
- Complex spatial queries with PostGIS
- Reliable persistence for critical state
- Transaction support for consistency

#### Redis (Performance Cache)
**Key Pattern**: `user:perimeter:{userId}:{incidentId}`
**Data Structure**: Hash
```
user:perimeter:11111111-1111-1111-1111-111111111111:incident-123 -> {
  isInside: "true",
  distanceMeters: "123.45",
  enteredAt: "2025-01-15T10:30:00.000Z",
  lastNotifiedAt: "2025-01-15T10:30:00.000Z",
  notificationCount: "1"
}
```

**Why Redis**:
- Sub-millisecond read/write performance
- Reduces database load for frequent lookups
- TTL support for automatic cleanup
- Fallback to PostgreSQL on cache miss

### 4. User Location Storage
**Where**: Redis (Geohash-sharded)
**What**: Current user locations for proximity calculations

#### Sharded Storage
**Key Pattern**: `user_locations:{geohashPrefix}`
**Data Structure**: GeoSet (Redis geospatial data type)
**Example**:
```
user_locations:9q8yy -> {
  "11111111-1111-1111-1111-111111111111": (40.7589, -73.9851),
  "22222222-2222-2222-2222-222222222222": (40.7590, -73.9852)
}
```

**Why Geohash Sharding**:
- Reduces Redis key contention
- Spatial locality (nearby users share shards)
- Better performance for concurrent updates
- Scalable to high user volumes

### 5. Notification Queue
**Where**: Cosmos DB
**What**: Notification jobs for downstream processing

#### Notification Jobs Container
**Partition Key**: `/shardId`
**Document Structure**:
```json
{
  "id": "11111111-1111-1111-1111-111111111111-incident-123-1729021139744",
  "userId": "11111111-1111-1111-1111-111111111111",
  "incidentId": "incident-123",
  "status": "PENDING",
  "shardId": 7,
  "createdAt": "2025-01-15T10:30:00.000Z",
  "updatedAt": "2025-01-15T10:30:00.000Z",
  "metadata": {
    "notificationType": "ENTRY"
  }
}
```

**Why Cosmos DB**:
- Global distribution for notification workers
- Automatic scaling and partitioning
- Built-in TTL for job cleanup
- Strong consistency for deduplication

#### Notification History Container
**Partition Key**: `/userId`
**Document Structure**:
```json
{
  "id": "history-uuid",
  "userId": "11111111-1111-1111-1111-111111111111",
  "incidentId": "incident-123",
  "deliveredAt": "2025-01-15T10:30:05.000Z",
  "status": "SUCCESS",
  "provider": "email",
  "metadata": {}
}
```

## Perimeter Transition Detection Flow

```
┌─────────────────┐    ┌──────────────────┐    ┌─────────────────┐
│   Current       │───▶│   Previous       │───▶│   Transition   │
│   Location      │    │   State          │    │   Detection    │
│                 │    │   (Redis/DB)     │    │                │
└─────────────────┘    └──────────────────┘    └─────────────────┘
                                │                        │
                                ▼                        ▼
                       ┌──────────────────┐    ┌─────────────────┐
                       │   Distance       │    │   Notification  │
                       │   Calculation    │    │   Decision      │
                       │   (PostGIS)      │    │   Logic         │
                       └──────────────────┘    └─────────────────┘
```

### Transition Types
1. **Entry** (`outside → inside`): Always notify
2. **Exit** (`inside → outside`): Track state, no notification
3. **Stay Inside** (`inside → inside`): Check reminder interval
4. **Stay Outside** (`outside → outside`): No action needed

## Concrete Example: User Entering Incident Perimeter

### Scenario
- **User**: `11111111-1111-1111-1111-111111111111`
- **Incident**: `incident-123` at coordinates `(40.7589, -73.9851)` with radius `500m`
- **User Location**: `(40.7590, -73.9852)` (distance: ~100m)

### Data Flow Steps

#### 1. Event Received
```json
{
  "userId": "11111111-1111-1111-1111-111111111111",
  "lat": 40.7590,
  "lon": -73.9852,
  "proximityKm": 2,
  "timestamp": 1697000000000
}
```

#### 2. Perimeter Check
```sql
-- PostGIS query to find incidents within proximity
SELECT incident_id, radius_meters, 
       ST_Distance(location, ST_GeogFromText('POINT(-73.9852 40.7590)')) as distance_meters
FROM proximity.incidents 
WHERE status = 'active' 
  AND ST_DWithin(location, ST_GeogFromText('POINT(-73.9852 40.7590)'), 2000)
```

#### 3. State Transition Detection
- **Previous State**: `is_inside = false` (from Redis cache)
- **Current Distance**: `100m` (within `500m` radius)
- **Transition**: `outside → inside` (ENTRY)

#### 4. State Update
**PostgreSQL**:
```sql
INSERT INTO proximity.user_perimeter_state 
(user_id, incident_id, is_inside, distance_meters, entered_at, last_notified_at, notification_count)
VALUES 
('11111111-1111-1111-1111-111111111111', 'incident-123', true, 100.0, NOW(), NOW(), 1)
ON CONFLICT (user_id, incident_id) 
DO UPDATE SET 
  is_inside = true,
  distance_meters = 100.0,
  entered_at = NOW(),
  last_notified_at = NOW(),
  notification_count = user_perimeter_state.notification_count + 1,
  updated_at = NOW();
```

**Redis**:
```
HSET user:perimeter:11111111-1111-1111-1111-111111111111:incident-123 
  isInside "true" 
  distanceMeters "100.0" 
  enteredAt "2025-01-15T10:30:00.000Z" 
  lastNotifiedAt "2025-01-15T10:30:00.000Z" 
  notificationCount "1"
EXPIRE user:perimeter:11111111-1111-1111-1111-111111111111:incident-123 604800
```

#### 5. Notification Job Creation
**Cosmos DB**:
```json
{
  "id": "11111111-1111-1111-1111-111111111111-incident-123-1729021139744",
  "userId": "11111111-1111-1111-1111-111111111111",
  "incidentId": "incident-123",
  "status": "PENDING",
  "shardId": 7,
  "createdAt": "2025-01-15T10:30:00.000Z",
  "updatedAt": "2025-01-15T10:30:00.000Z",
  "metadata": {
    "notificationType": "ENTRY",
    "distanceMeters": 100.0
  }
}
```

## Why Not Redis or Cosmos DB for Everything?

### PostgreSQL as Source of Truth
**Advantages**:
- ACID compliance ensures data integrity
- Complex spatial queries with PostGIS
- Reliable persistence and backup
- Transaction support for consistency
- Mature ecosystem and tooling

**Why not Redis**: Redis is in-memory and could lose data
**Why not Cosmos DB**: More expensive for simple relational data, less mature spatial capabilities

### Redis as Performance Cache
**Advantages**:
- Sub-millisecond response times
- Reduces database load
- Automatic TTL cleanup
- Fallback to PostgreSQL on miss

**Why not PostgreSQL only**: Would create database bottlenecks
**Why not Cosmos DB**: Redis is faster for simple key-value operations

### Cosmos DB for Notification Queue
**Advantages**:
- Global distribution for workers
- Automatic scaling
- Built-in partitioning
- Strong consistency for deduplication

**Why not PostgreSQL**: Workers might be globally distributed
**Why not Redis**: Redis doesn't have built-in global distribution

## Data Consistency Strategy

### Write Path
1. **Write to PostgreSQL** (source of truth)
2. **Update Redis cache** (performance)
3. **Create Cosmos job** (if notification needed)

### Read Path
1. **Check Redis first** (fast path)
2. **Fallback to PostgreSQL** (if cache miss)
3. **Update Redis cache** (for future reads)

### Consistency Guarantees
- **PostgreSQL**: Strong consistency (ACID)
- **Redis**: Eventual consistency (cache)
- **Cosmos DB**: Strong consistency for deduplication

## Performance Characteristics

### Latency
- **Redis reads**: <1ms
- **PostgreSQL reads**: 5-50ms
- **Cosmos DB writes**: 10-100ms
- **PostGIS spatial queries**: 10-200ms

### Throughput
- **Redis**: 100K+ ops/sec
- **PostgreSQL**: 1K-10K queries/sec
- **Cosmos DB**: 1K-5K writes/sec

### Storage Costs
- **PostgreSQL**: Low cost for relational data
- **Redis**: Medium cost for in-memory storage
- **Cosmos DB**: Higher cost for global distribution
