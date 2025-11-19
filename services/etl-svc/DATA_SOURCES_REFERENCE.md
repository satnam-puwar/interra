# Interra ETL Systems - Data Sources & Architecture Research

### System Statistics

| System | Sources | Layers/Feeds | Output Format | Infrastructure | Update Frequency | Primary Users |
|--------|---------|--------------|---------------|----------------|------------------|---------------|
| **Universal Location (AVL)** | 4 vendors | 6 collectors | ArcGIS Features | AWS Serverless | 1-15 min (scheduled) + Real-time | Dispatchers, Commanders |
| **Core ETLs (NIFS)** | 1 source | 8 layers | PostgreSQL/PostGIS | AWS ECS + RDS | 15 minutes (incremental) | GIS Professionals, Systems |
| **Public GeoJSON ETL** | 29 sources | 29 entities | GeoJSON + Tiles | Kubernetes (AKS) | 5 sec - 60 min | Public, Web/Mobile Apps |
| **TOTAL** | **34 unique sources** | **43 data streams** | **3 formats** | **3 platforms** | **Real-time to hourly** | **All stakeholders** |

### Data Source Breakdown by Category

```
📍 VEHICLE/DEVICE TRACKING
├─ Geotab Fleet Management (2 instances)
├─ OLEG Satellite/Router (2 device types)
├─ Skymira GPS Tracking (2 instances)
└─ Radiomobile CAL FIRE (1 webhook)
   TOTAL: 4 vendors (7 sources)

🔥 FIRE & INCIDENT MANAGEMENT
├─ NIFS Layers (8 operational layers)
├─ Active Incidents (4 variants)
├─ Fire Perimeters (3 variants)
├─ Heat Detections (1 source)
└─ Prescribed Fires (1 source)
   TOTAL: 17 data streams

✈️ REAL-TIME TRACKING
├─ Aircraft (3 feeds)
└─ Lightning Strikes (1 feed)
   TOTAL: 4 real-time sources

🚨 PUBLIC SAFETY
├─ Evacuation Zones (1 source)
├─ Hospitals (1 source)
├─ Fire Stations (1 source)
├─ Police Stations (1 source)
└─ Bottlenecks (1 source)
   TOTAL: 5 infrastructure sources

📹 MONITORING & SENSORS
├─ Alert California Cameras (2 variants)
├─ CalTrans Cameras (1 source)
└─ Weather/Environmental (4 sources)
   TOTAL: 7 monitoring sources

🗺️ REFERENCE & BOUNDARIES
├─ Counties (1 source)
├─ Responsibility Areas (3 sources)
└─ Power Outages (1 source)
   TOTAL: 5 reference sources
```


---

## System 1: Universal Location (AVL)

### Purpose & Architecture

**Primary Function**: Real-time Automatic Vehicle Location (AVL) tracking for emergency response resources

**Architecture Pattern**: Event-driven serverless with message queue

```
Collectors (Lambda) → SQS FIFO Queue → Processor (Lambda) → ArcGIS Feature Service
                                              ↓
                                    Maintainer (Lambda) - marks stale devices inactive
```

### Data Sources Inventory

#### 1. **OLEG (Oregon EGP Legacy)** - Satellite & Network Devices
- **Type**: HTTP API (Polling)
- **Authentication**: Token in URL
- **Update Frequency**: 1-15 minutes
- **Device Types**: 2 (SPOT Satellite Trackers + Router Devices)
- **Data Format**: JSON
- **Unique Transformations**:
  - ⚠️ **CRITICAL**: Timestamp truncation (23 chars → 19 chars, strips milliseconds)
  - Feed name concatenation: `OR-Aggregate-{FeedName}`
  - Coordinates: String to Float conversion
- **Output Fields**: `timestamp`, `latitude`, `longitude`, `feedId`, `deviceId`, `resourceName`, `resourceLabel`, `agency`, `group`, `speed` (routers only)
- **Production Groups**: Demo, Keno

#### 2. **Geotab Fleet Management** - Vehicle Telematics
- **Type**: HTTP API (Polling with 3-way join)
- **Authentication**: Username/Password (Secrets Manager)
- **Update Frequency**: 2 minutes
- **API Endpoints**: 3 (DeviceStatusInfo, Device, User)
- **Data Format**: JSON
- **Unique Transformations**:
  - ⚠️ **CRITICAL**: Three-way join required (Status + Device + User)
  - ISO timestamp conversion: `2025-01-17T12:32:08.000Z` → `2025-01-17 12:32:08`
  - Leader field: Concatenates `firstName + lastName`
  - Coordinates already numeric (no parsing needed)
- **Output Fields**: `timestamp`, `latitude`, `longitude`, `feedId` ("Geotab"), `deviceId`, `resourceName`, `resourceLabel`, `leader`, `group`
- **Production Groups**: WildfireDefense, CoState, Demo
- **API Variants**: `my675.geotab.com` (commercial), `gov15.geotab.com` (government)

#### 3. **Skymira GPS Tracking** - Forest Service Vehicles
- **Type**: HTTP API (Polling)
- **Authentication**: Username/Password OR API Key (Secrets Manager)
- **Update Frequency**: 2-15 minutes
- **Timeout**: 120 seconds (longer than others)
- **Data Format**: JSON
- **Unique Transformations**:
  - ⚠️ **CRITICAL**: Coordinate scaling - **MUST divide by 60,000**
    - Input: `2549424840` (micro-degrees × 1000)
    - Output: `42.4904140` (decimal degrees)
  - ISO timestamp conversion
  - Deduplication by `deviceId` (keeps latest timestamp)
  - Dual authentication support (username/password OR API key)
- **Output Fields**: `timestamp`, `latitude`, `longitude`, `feedId` ("Skymira"), `deviceId`, `resourceName`, `resourceLabel`, `agency`, `resourceKindAlt`, `group`
- **Production Groups**: ANF, Demo
- **Time Window**: Configurable (5-15 minutes of recent data)

#### 4. **Radiomobile** - CAL FIRE Integration (Webhook)
- **Type**: Webhook (Push-based)
- **Authentication**: API Gateway API Key
- **Update Frequency**: Real-time (as events occur)
- **Endpoint**: `https://ul.intterra.io/feeds/radiomobile`
- **Data Format**: JSON
- **Unique Transformations**:
  - ⚠️ **CRITICAL**: Reversed coordinates - `"lon, lat"` format
    - Input: `"-121.789, 42.249"` (longitude first!)
    - Parse: Split by comma, trim, parseFloat
    - Assignment: `latitude = lat, longitude = lon`
  - Vehicle type code mapping (12 codes: `1`→ENGINE, `2`→CREW, etc.)
  - Course and speed validation (checks for NaN)
  - ISO timestamp conversion
- **Output Fields**: `timestamp`, `latitude`, `longitude`, `feedId` ("radiomobile"), `deviceId`, `resourceName`, `resourceLabel`, `resourceKind`, `resourceKindAlt`, `course`, `speed`, `group` ("calfire")
- **Vehicle Types Supported**: 12 (Engine, Crew, Chief, Utility, Air Attack, Air Tanker, Helicopter, Transport, Dozer, Ambulance, Water Tender, Other)

### Unified Device Model

All sources transform to this common interface:

```typescript
interface Device {
  timestamp: string;           // "YYYY-MM-DD HH:mm:ss"
  latitude: number;            // WGS84 decimal degrees
  longitude: number;           // WGS84 decimal degrees
  feedId: string;              // Source identifier
  deviceId: string;            // Unique device ID
  resourceName: string;        // Display name
  resourceLabel: string;       // Short label
  group: string;               // Tenant identifier
  leader?: string;             // Optional: operator/driver
  agency?: string;             // Optional: agency name
  resourceKind?: string;       // Optional: resource type
  resourceKindAlt?: string;    // Optional: type code
  course?: number;             // Optional: heading (0-360°)
  speed?: number;              // Optional: speed value
}
```

### Processing Pipeline

1. **Collection Layer** (Collector Lambdas)
   - EventBridge triggers on schedule
   - Fetch from vendor API
   - Transform to Device model
   - Filter for recent updates (last 1 hour)
   - Queue to SQS FIFO (one message per device)

2. **Queue Layer** (SQS FIFO)
   - Content-based deduplication (5-minute window)
   - Message grouping by tenant (`group` field)
   - Dead Letter Queue after 1 failed attempt
   - Batch size: Up to 10 messages per processor invocation

3. **Processing Layer** (Processor Lambda)
   - Query existing ArcGIS feature by `deviceId`
   - Calculate SHA-256 hash: `hash(deviceId + timestamp + lat + lon)`
   - Compare hash to stored `version` field
   - Skip if unchanged (60-80% reduction in API calls)
   - Determine tracking type:
     - `'1'` = Active (timestamp ≤ 10 minutes old)
     - `'2'` = Inactive (timestamp > 10 minutes old)
   - Upsert to ArcGIS (ADD for new, UPDATE for existing)

4. **Maintenance Layer** (Maintainer Lambda)
   - Runs every 5 minutes (prod) / 10 minutes (dev)
   - Query for devices: `TrackingType = '1' AND LocationLastUpdated < NOW() - 15 minutes`
   - Bulk update: Set `TrackingType = '2'` (inactive)
   - Prevents stale "active" markers

### Output Destination

**Target**: ArcGIS Feature Services (Multi-tenant)

**Schema** (MSSQL casing):
| Field | Type | Source | Description |
|-------|------|--------|-------------|
| `OBJECTID` | Integer | Auto | ArcGIS object ID |
| `DeviceId` | String | `deviceId` | Unique identifier |
| `version` | String | (hash) | SHA-256 dedup hash |
| `feedid` | String | `feedId` | Source/vendor |
| `ResourceName` | String | `resourceName` | Display name |
| `ResourceLabel` | String | `resourceLabel` | Short label |
| `ResourceKind` | String | `resourceKind` | Type category |
| `ResourceKindAlt` | String | `resourceKindAlt` | Type code |
| `TrackingType` | String | (calculated) | '1' or '2' |
| `LocationLastUpdated` | String | `timestamp` | Last update |
| `Latitude` | Number | `latitude` | Coordinate |
| `Longitude` | Number | `longitude` | Coordinate |
| `Course` | Number | `course` | Heading (degrees) |
| `Speed` | Number | `speed` | Speed value |
| `Leader` | String | `leader` | Operator/driver |
| `Shape` | Geometry | (calculated) | Point(x, y, SRID 4326) |

**Geometry Format**: ESRI JSON Point with WGS84 spatial reference

### Multi-Tenancy

| Group | Vendors | Update Freq | ArcGIS Instance |
|-------|---------|-------------|-----------------|
| Demo | OLEG, Geotab, Skymira | 15 min | Demo Server |
| Keno | OLEG | 1 min | Keno Server |
| WildfireDefense | Geotab | 2 min | WD Server |
| CoState | Geotab | 2 min | CoState Server |
| ANF | Skymira | 2 min | ANF Server |
| CalFire | Radiomobile | Real-time | CalFire Server |

### Infrastructure

- **Platform**: AWS Serverless
- **Collectors**: Lambda (Node.js 22, ARM64, 128-256 MB)
- **Processor**: Lambda (256 MB, 30s timeout, batch processing)
- **Maintainer**: Lambda (128 MB, 30s timeout)
- **Webhook Handler**: Lambda + API Gateway (API key auth)
- **Queue**: SQS FIFO with DLQ
- **Scheduling**: EventBridge (CloudWatch Events)
- **Secrets**: AWS Secrets Manager (KMS encrypted)
- **Monitoring**: CloudWatch Logs (7-day retention) + Sentry
- **Deployment**: AWS CDK (TypeScript)

### Critical Transformation Checklist

✓ **OLEG**: Timestamp truncated to 19 chars  
✓ **Geotab**: All 3 API calls successful, joins complete  
✓ **Skymira**: Coordinates divided by 60,000  
✓ **Radiomobile**: Coordinates parsed in correct order (lon, lat)  
✓ **All**: Hash calculated consistently for deduplication  
✓ **All**: Tracking type determined by timestamp age  

---

## System 2: Core ETLs (NIFS)

### Purpose & Architecture

**Primary Function**: Operational incident management data with high-fidelity GIS synchronization

**Architecture Pattern**: Scheduled batch processing with incremental change tracking

```
EventBridge → Lambda Scheduler → ECS Fargate Task → ArcGIS FeatureServer
                                          ↓
                                  PostgreSQL + PostGIS
```

### Data Source Inventory

#### NIFS (National Incident Feature Service)

**Provider**: NIFC (National Interagency Fire Center)  
**Type**: ArcGIS FeatureServer  
**Authentication**: Token-based (username/password)  
**Change Tracking**: Enabled (serverGen versioning)  
**Update Strategy**: Incremental (only changed features)  
**Polling Interval**: 15 minutes (configurable)  
**Coordinate System**: WGS84 (EPSG:4326)

**Layer Structure**:

| Layer ID | Name | Table | Geometry Type | Typical Count | Purpose |
|----------|------|-------|---------------|---------------|---------|
| 0 | Label Points | `sde.nifs_label_point` | Point | Variable | Map annotations, division labels |
| 1 | Accountable Property | `sde.nifs_accountable_property` | Point | 100-500 | Equipment tracking, maintenance |
| 2 | Event Points | `sde.nifs_event_point` | Point | 1,000-5,000 | Fire origin, safety zones, helispots |
| 3 | Incident Resource Points | `sde.nifs_ir_point` | Point | 500-2,000 | Resource locations, crew positions |
| 4 | Event Lines | `sde.nifs_event_line` | LineString | 500-2,000 | Fire lines, dozer lines, barriers |
| 5 | Perimeter Lines | `sde.nifs_perimeter_line` | LineString | 50-200 | Fire progression boundaries |
| 6 | Event Polygons | `sde.nifs_event_polygon` | Polygon | 100-500 | Burned areas, divisions, branches |
| 7 | Incident Resource Polygons | `sde.nifs_ir_polygon` | Polygon | 50-200 | Camps, staging areas, safety zones |

**Total Layers**: 8  
**Total Tables**: 8 (in `sde` schema)  
**Geometry Types**: 3 (Point, LineString, Polygon)

### Common Fields (All Layers)

Every NIFS layer includes these standard fields:

- `IncidentName`: Name of incident (e.g., "Palisades Fire")
- `FeatureCategory`: Type/category of feature
- `FeatureAccess`: Access control ("Cooperators", "Public")
- `FeatureStatus`: Status ("Proposed", "Active", "Archive")
- `IsVisible`: Visibility flag ("Yes"/"No")
- `CreateName`: Creator username
- `CreateDate`: Creation timestamp
- `EditName`: Last editor username
- `DateCurrent`: Last edit timestamp
- `IRWINID`: Incident Resource and Weather Information Network ID (UUID)
- `CpxName`: Complex name (for multi-incident complexes)
- `GlobalID`: Unique feature ID (UUID) - **PRIMARY KEY**
- `OBJECTID`: Database object ID (integer)

### Processing Pipeline

#### 1. Authentication
- Request ArcGIS token using username/password
- Token valid for session duration
- Cached to avoid repeated authentication

#### 2. FeatureServer Info Query
- Get `maxRecordCount` (pagination limit)
- Get `changeTrackingInfo` (serverGen support status)
- Get current `layerServerGens` for all 8 layers

#### 3. Local ServerGen Check
- Query `public.layers_changes` table
- Compare local serverGen to server's minServerGen
- Determine sync mode: **FULL** or **INCREMENTAL**

#### 4A. Full Sync Mode
**Trigger**: First run OR local serverGen < server minServerGen

```typescript
1. Query all features from layer (paginated)
2. TRUNCATE target table
3. Transform each feature:
   - ESRI JSON geometry → GeoJSON → PostGIS geometry
   - Date fields → PostgreSQL timestamps
   - GlobalID → normalized UUID format
4. Bulk INSERT all features
5. UPDATE layers_changes.server_gen
```

#### 4B. Incremental Sync Mode
**Trigger**: Subsequent runs when serverGen is current

```typescript
1. Call extractChanges API with last serverGen
2. Download changeset file (async operation)
3. Parse changeset: { adds: [], updates: [], deletes: [] }
4. Process ADDS:
   - Transform geometry
   - INSERT into target table
5. Process UPDATES:
   - Transform geometry
   - UPDATE by OBJECTID
6. Process DELETES:
   - DELETE by OBJECTID
7. UPDATE layers_changes.server_gen
```

### Geometry Transformation Pipeline

```
ESRI JSON Geometry
        ↓
  Terraformer Library (esriConverter.toGeoJSON)
        ↓
    GeoJSON
        ↓
  Knex-PostGIS (geomFromGeoJSON)
        ↓
PostGIS Native Geometry (with SRID 4326)
```

**Example**:
```typescript
// Input (ESRI JSON)
{ x: -121.789, y: 42.249, spatialReference: { wkid: 4326 } }

// Intermediate (GeoJSON)
{ type: "Point", coordinates: [-121.789, 42.249] }

// Output (PostGIS)
ST_GeomFromGeoJSON('{"type":"Point","coordinates":[-121.789,42.249]}')
// Stored as: geometry(Point, 4326)
```

### Field Mapping & Formatting

```typescript
// API field name → Database column name
const fieldMapper = new ApiDbFieldMapper({
  objectid: 'OBJECTID',
  incidentname: 'IncidentName',
  globalid: 'GlobalID',
  shape: 'shape'  // Geometry field
});

// Special formatting rules
const fieldFormatter = new DbFieldFormatter({
  createdate: dateFormatter,        // ISO string → timestamp
  datecurrent: dateFormatter,
  globalid: normalizeGlobalId,      // Format UUID consistently
  pointdatetime: dateFormatter,
  linedatetime: dateFormatter,
  polygondatetime: dateFormatter
});
```

### Change Tracking Schema

```sql
CREATE TABLE public.layers_changes (
  job_name VARCHAR(50),           -- 'nifs'
  layer_id INTEGER,               -- 0-7
  server_gen BIGINT,              -- Last synced serverGen
  last_sync_time TIMESTAMP,       -- Last successful sync
  PRIMARY KEY (job_name, layer_id)
);
```

**Purpose**: Tracks synchronization state per layer to enable incremental updates

### Output Destination

**Target**: PostgreSQL 14+ with PostGIS extension

**Schema**: `sde` (ESRI standard schema name)

**Indexing**:
- GiST spatial indexes on all `shape` columns
- Unique indexes on `globalid` (UUID)
- Primary key on `objectid`

**Example Table Structure** (Event Points):
```sql
CREATE TABLE sde.nifs_event_point (
  objectid INTEGER PRIMARY KEY,
  incidentname VARCHAR(255),
  featurecategory VARCHAR(100),
  label VARCHAR(255),
  mapmethod VARCHAR(50),
  comments TEXT,
  elevationfeet INTEGER,
  latwgs84_ddm VARCHAR(50),
  longwgs84_ddm VARCHAR(50),
  globalid UUID UNIQUE,
  createdate TIMESTAMP,
  datecurrent TIMESTAMP,
  shape geometry(Point, 4326)
);

CREATE INDEX idx_event_point_shape ON sde.nifs_event_point USING GIST(shape);
```

### Infrastructure

- **Platform**: AWS ECS Fargate + RDS PostgreSQL
- **Task Definition**: 1 vCPU, 2 GB RAM (configurable)
- **Image**: Built from `jobs/nifs/Dockerfile`
- **Networking**: Private subnets with NAT gateway
- **Database**: RDS PostgreSQL 14+ with PostGIS, t3.medium+, GP3 SSD
- **Scheduler**: Lambda (Node.js 22, 128 MB, 1 min timeout)
- **Scheduling**: EventBridge (rate(15 minutes))
- **Secrets**: AWS Secrets Manager (ArcGIS + DB credentials)
- **Monitoring**: CloudWatch Logs + Metrics + Alarms, Sentry integration
- **Deployment**: AWS CDK (TypeScript)

### Performance Characteristics

- **Initial Load**: ~5-15 minutes (8 layers, 10,000-30,000 features total)
- **Incremental Update**: 30 seconds - 2 minutes (10-100 changed features)
- **Peak Changes**: 500+ features during major incident initial attack
- **Change Ratio**: 0.1-1% of features change per sync (during active incident)

### Use Cases

**Internal Applications**:
- GIS desktop applications (ArcGIS Pro, QGIS)
- Custom web mapping applications
- Mobile field data collection apps
- Integration with CAD (Computer-Aided Dispatch) systems
- Incident command dashboards

**SQL Query Capabilities**:
```sql
-- Find all active safety zones within 5km of incident origin
SELECT sz.label, sz.featurecategory, 
       ST_Distance(sz.shape::geography, origin.shape::geography) as distance_meters
FROM sde.nifs_event_point sz
JOIN sde.nifs_event_point origin ON origin.featurecategory = 'Fire Origin'
WHERE sz.featurecategory = 'Safety Zone'
  AND sz.featurestatus = 'Active'
  AND ST_DWithin(sz.shape::geography, origin.shape::geography, 5000)
ORDER BY distance_meters;
```

---

## System 3: Public GeoJSON ETL

### Purpose & Architecture

**Primary Function**: Public-facing emergency information with real-time updates

**Architecture Pattern**: Continuous polling with file-based output

```
Watch Loop → HTTP Fetch (with ETag cache) → Validate → Transform → Upload
              (29 sources)                                    ↓
                                                     Azure Blob Storage
                                                     ├─ GeoJSON files
                                                     └─ Vector tiles
```

### Data Sources Inventory (29 Total)

#### Category 1: Aircraft & Aviation (3 sources)

##### 1. **aircraft**
- **URL**: `https://rdipowerplatformfd-e5hhgqaahef7fbdr.a02.azurefd.net/aircraft/aircraftfeed-gj.json`
- **Type**: GeoJSON
- **Poll Interval**: 5 seconds
- **Cache TTL**: 2 seconds
- **Description**: Real-time fire suppression aircraft (helicopters, air tankers)
- **Special Features**: Downloads 2D images (PNG) and 3D models (GLB) for rendering
- **Output**: Individual files per aircraft + aggregate file

##### 2. **aircraft2**
- **URL**: `https://rdipowerplatformfd-e5hhgqaahef7fbdr.a02.azurefd.net/aircraft/firehosegeojson.geojson`
- **Type**: GeoJSON
- **Poll Interval**: 5 seconds
- **Cache TTL**: 2 seconds
- **Description**: Alternative aircraft feed with firehose data stream
- **Special Features**: Similar to aircraft, includes 3D demo data

##### 3. **aircraftDemo**
- **URL**: `https://publiclayers01.blob.core.windows.net/sample-data/staticHelicopter.json`
- **Type**: GeoJSON
- **Poll Interval**: 5 seconds
- **Cache TTL**: 2 seconds
- **Description**: Static helicopter data for demos/testing

#### Category 2: Fire Incidents & Perimeters (8 sources)

##### 4. **incidents**
- **URL**: `https://rdipowerplatformfd-e5hhgqaahef7fbdr.a02.azurefd.net/incidents/incidents-gj.json`
- **Type**: GeoJSON
- **Poll Interval**: 60 seconds
- **Cache TTL**: 60 seconds
- **Filter**: `acresBurned >= 10`
- **Description**: Fire incidents with 10+ acres burned
- **Output**: Individual files per incident + aggregate

##### 5. **activeCALFIREIncidents**
- **URL**: Same as incidents
- **Type**: GeoJSON
- **Poll Interval**: 60 seconds
- **Cache TTL**: 60 seconds
- **Filter**: `active === true AND public === true`
- **Pre-processing**: Fetches incident posts from Azure Storage and merges
- **Description**: Active public CAL FIRE incidents
- **Output**: Individual files per incident + aggregate

##### 6. **containedCALFIREIncidents**
- **URL**: Same as incidents
- **Type**: GeoJSON
- **Poll Interval**: 60 seconds
- **Cache TTL**: 60 seconds
- **Filter**: `active === true AND public === true AND percentContained >= 100`
- **Description**: Fully contained incidents for historical tracking

##### 7. **sub10AcreFires**
- **URL**: Same as incidents
- **Type**: GeoJSON
- **Poll Interval**: 60 seconds
- **Cache TTL**: 60 seconds
- **Filter**: `active === false OR public === false`
- **Description**: Small fires (<10 acres) not flagged as Active/Public

##### 8. **seedIncidents**
- **URL**: `https://publiclayers01.blob.core.windows.net/sample-data/seedIncidents.json`
- **Type**: GeoJSON
- **Poll Interval**: 60 seconds
- **Cache TTL**: 5 seconds
- **Cache Behavior**: `ignoreCache: true` (always fresh)
- **Post-processing**: Sends Firebase push notifications for new posts
- **Description**: Demo incident data with notification system

##### 9. **firePerimeters**
- **URL**: `https://rdipowerplatformfd-e5hhgqaahef7fbdr.a02.azurefd.net/incidents/perimeters-gj.json`
- **Type**: GeoJSON
- **Poll Interval**: 60 seconds
- **Cache TTL**: 60 seconds
- **Filter**: `displayStatus === 'Active'`
- **Deduplication**: Groups by `websiteId`, keeps most recent by `CreationDate`
- **Description**: Current active fire boundaries

##### 10. **firePerimetersHistorical**
- **URL**: `https://rdipowerplatformfd-e5hhgqaahef7fbdr.a02.azurefd.net/incidents/perimeters-gj.ytd.json?cache=1`
- **Type**: GeoJSON
- **Poll Interval**: 60 seconds
- **Cache TTL**: 60 seconds
- **Description**: Year-to-date historical perimeters

##### 11. **firePerimetersByIncident**
- **URL**: `https://rdipowerplatformfd-e5hhgqaahef7fbdr.a02.azurefd.net/incidents/perimeters-gj.json?cache=3`
- **Type**: GeoJSON
- **Poll Interval**: 60 seconds
- **Cache TTL**: 60 seconds
- **Grouping**: By `incidentId`
- **Description**: Perimeters linked to specific incidents

#### Category 3: Evacuation & Emergency (1 source)

##### 12. **evacuationZones**
- **URL**: `https://rdipowerplatformfd-e5hhgqaahef7fbdr.a02.azurefd.net/evacuations/evacuations-gj.json`
- **Type**: GeoJSON
- **Poll Interval**: 60 seconds
- **Cache TTL**: 60 seconds
- **Description**: Active evacuation zones and orders

#### Category 4: Cameras & Monitoring (3 sources)

##### 13. **cameras** (Alert California)
- **URL**: `https://rdipowerplatformfd-e5hhgqaahef7fbdr.a02.azurefd.net/cameras/alertCACamerasFor3d.json`
- **Type**: ESRI FeatureServer
- **Geometry**: Point
- **Poll Interval**: 60 seconds
- **Cache TTL**: 60 seconds
- **Description**: Alert California camera network

##### 14. **cameras2**
- **URL**: Same as cameras
- **Type**: ESRI FeatureServer
- **Geometry**: Point
- **Poll Interval**: 60 seconds
- **Cache TTL**: 60 seconds
- **Description**: Generalized camera data

##### 15. **caltransCameras**
- **URL**: `https://publiclayers01.blob.core.windows.net/public-layers/referenceData/caltranscctv.json`
- **Type**: ESRI FeatureServer
- **Geometry**: Point
- **Poll Interval**: 60 seconds
- **Cache TTL**: 60 seconds
- **Zoom**: Min 8, Max 12
- **Description**: CalTrans traffic cameras

#### Category 5: Weather & Environmental (4 sources)

##### 16. **lightningStrikes**
- **URL**: `https://rdipowerplatformfd-e5hhgqaahef7fbdr.a02.azurefd.net/lightning/lightningts-gj.json`
- **Type**: GeoJSON
- **Poll Interval**: 60 seconds
- **Cache TTL**: 60 seconds
- **Description**: Real-time lightning detection

##### 17. **smokeForecast**
- **URL**: `https://services9.arcgis.com/RHVPKKiFTONKtxq3/ArcGIS/rest/services/NDGD_SmokeForecast_v1/FeatureServer/0/query?...&f=pgeojson`
- **Type**: ESRI → GeoJSON
- **Poll Interval**: 60 seconds
- **Cache TTL**: 60 seconds
- **Provider**: NOAA National Digital Guidance Database
- **Description**: Smoke dispersion forecasts

##### 18. **redFlagWarning**
- **URL**: `https://publiclayers01.blob.core.windows.net/public-layers/referenceData/redflagwarnings.json`
- **Type**: GeoJSON
- **Poll Interval**: 60 seconds
- **Cache TTL**: 60 seconds
- **Description**: NWS red flag warnings (high fire danger)

##### 19. **heatDetections**
- **URL**: `https://rdipowerplatformfd-e5hhgqaahef7fbdr.a02.azurefd.net/incidents/satellite-heat-footprints-clusters-gj.json`
- **Type**: GeoJSON
- **Poll Interval**: 60 seconds
- **Cache TTL**: 60 seconds
- **Description**: Satellite heat detection clusters

#### Category 6: Infrastructure & Emergency Services (3 sources)

##### 20. **hospitals**
- **URL**: `https://publiclayers01.blob.core.windows.net/public-layers/referenceData/hospitals.json`
- **Type**: GeoJSON
- **Poll Interval**: 60 seconds
- **Cache TTL**: 60 seconds
- **Description**: Hospital locations

##### 21. **fireStation**
- **URL**: `https://publiclayers01.blob.core.windows.net/public-layers/referenceData/fireStations.json`
- **Type**: GeoJSON
- **Poll Interval**: 60 seconds
- **Cache TTL**: 60 seconds
- **Description**: Fire station locations

##### 22. **policeStation**
- **URL**: `https://publiclayers01.blob.core.windows.net/public-layers/referenceData/policeStations.json`
- **Type**: GeoJSON
- **Poll Interval**: 60 seconds
- **Cache TTL**: 60 seconds
- **Description**: Police station locations

#### Category 7: Utilities (1 source)

##### 23. **powerOutages**
- **URL**: `https://services.arcgis.com/BLN4oKB0N1YSgvY8/ArcGIS/rest/services/Power_Outages_(View)/FeatureServer/1/query?...&f=pgeojson`
- **Type**: ESRI → GeoJSON
- **Poll Interval**: 60 seconds
- **Cache TTL**: 60 seconds
- **Description**: Real-time power outage tracking

#### Category 8: Geographic & Administrative Boundaries (4 sources)

##### 24. **counties**
- **URL**: `https://services3.arcgis.com/fdvHcZVgB2QSRNkL/ArcGIS/rest/services/California_Counties/FeatureServer/0/query?...&f=geojson`
- **Type**: ESRI → GeoJSON
- **Geometry**: Point (centroids)
- **Poll Interval**: 60 seconds
- **Cache TTL**: 3600 seconds (static data)
- **Description**: California county boundaries

##### 25. **localResponsibilityArea**
- **URL**: `https://services1.arcgis.com/jUJYIo9tSA7EHvfZ/ArcGIS/rest/services/State_Responsibility_Area/FeatureServer/0/query?where=SRA='LRA'&...&f=pgeojson`
- **Type**: ESRI → GeoJSON
- **Poll Interval**: 60 seconds
- **Cache TTL**: 60 seconds
- **Query Filter**: `SRA='LRA'`
- **Description**: Local fire protection responsibility areas

##### 26. **stateResponsibilityArea**
- **URL**: Same as LRA
- **Type**: ESRI → GeoJSON
- **Poll Interval**: 60 seconds
- **Cache TTL**: 60 seconds
- **Query Filter**: `SRA='SRA'`
- **Description**: State (CAL FIRE) responsibility areas

##### 27. **federalResponsibilityArea**
- **URL**: Same as LRA
- **Type**: ESRI → GeoJSON
- **Poll Interval**: 60 seconds
- **Cache TTL**: 60 seconds
- **Query Filter**: `SRA='FRA'`
- **Description**: Federal responsibility areas

#### Category 9: Fire Management (1 source)

##### 28. **prescribedFires**
- **URL**: `https://services1.arcgis.com/jUJYIo9tSA7EHvfZ/arcgis/rest/services/CA_Consolidated_Prescribed_Fires_public_view/FeatureServer/0/query?...&f=pgeojson`
- **Type**: ESRI → GeoJSON
- **Poll Interval**: 60 seconds
- **Cache TTL**: 60 seconds
- **Description**: Planned prescribed fire operations

#### Category 10: Transportation (1 source)

##### 29. **bottlenecks**
- **URL**: `https://publiclayers01.blob.core.windows.net/public-layers/referenceData/bottlenecks.json`
- **Type**: GeoJSON
- **Poll Interval**: 60 seconds
- **Cache TTL**: 60 seconds
- **Description**: Traffic bottlenecks for evacuation planning

### Processing Pipeline

```
┌─────────────────────────────────────────────────────────┐
│  1. WATCH LOOP (per source)                             │
│     - Configurable interval (5s - 3600s)                │
│     - Prevents overlapping requests                     │
│     - Structured logging                                │
└────────────────────┬────────────────────────────────────┘
                     ▼
┌─────────────────────────────────────────────────────────┐
│  2. HTTP FETCH with Cache Optimization                  │
│     - Send ETag header (if available)                   │
│     - Send Last-Modified header (if available)          │
│     - Timeout: 20 seconds                               │
│     - Retries: 3 attempts with exponential backoff      │
└────────────────────┬────────────────────────────────────┘
                     ▼
                [304 Not Modified?] ──YES──▶ [Skip processing]
                     │
                     NO
                     ▼
┌─────────────────────────────────────────────────────────┐
│  3. VALIDATE                                             │
│     - JSON Schema validation (Ajv)                      │
│     - GeoJSON format validation                         │
│     - Required properties check                         │
└────────────────────┬────────────────────────────────────┘
                     ▼
┌─────────────────────────────────────────────────────────┐
│  4. TRANSFORM (Entity Processing)                       │
│     - Convert ESRI JSON → GeoJSON (if needed)           │
│     - Apply filters (includeFeature function)           │
│     - Pre-process properties (fetch related data)       │
│     - Map to entity schema                              │
│     - Post-process entities (notifications, dedup)      │
└────────────────────┬────────────────────────────────────┘
                     ▼
┌─────────────────────────────────────────────────────────┐
│  5. GENERATE OUTPUTS                                     │
│     - Aggregate GeoJSON file                            │
│     - Individual files (if configured)                  │
│     - Grouped files by ID (if configured)               │
│     - Vector tiles (tippecanoe)                         │
└────────────────────┬────────────────────────────────────┘
                     ▼
┌─────────────────────────────────────────────────────────┐
│  6. UPLOAD to Azure Blob Storage                        │
│     - Container: public-layers                          │
│     - Path: /{entityType}/...                           │
│     - Public access for web/mobile apps                 │
└─────────────────────────────────────────────────────────┘
```

### Entity Processing Example

```typescript
// Base entity transformation
class BaseEntity {
  constructor(feature: GeoJSON.Feature) {
    this.geometry = feature.geometry;
    this.properties = this.mapProperties(feature.properties);
  }
  
  // Override in subclasses
  mapProperties(props: any): any {
    return props;
  }
  
  toGeoJSON(): GeoJSON.Feature {
    return {
      type: 'Feature',
      geometry: this.geometry,
      properties: this.properties
    };
  }
}

// Example: Aircraft entity with special processing
class AircraftEntity extends BaseEntity {
  mapProperties(props: any) {
    return {
      id: props.AircraftID,
      name: props.AircraftName,
      type: props.AircraftType,
      altitude: props.Altitude,
      speed: props.Speed,
      heading: props.Heading,
      image2D: `https://.../${props.AircraftID}.png`,
      model3D: `https://.../${props.AircraftID}.glb`,
      timestamp: new Date().toISOString()
    };
  }
}
```

### Output Destination

**Target**: Azure Blob Storage (public-layers container)

**Output Structure**:
```
public-layers/
├─ aircraft/
│  ├─ aircraft.geojson                    (aggregate)
│  ├─ aircraft-{id}.geojson              (individual)
│  └─ tiles/
│     ├─ 4/2/5.pbf                       (vector tile)
│     └─ metadata.json
├─ incidents/
│  ├─ incidents.geojson
│  ├─ incidents-{id}.geojson
│  └─ tiles/...
├─ firePerimeters/
│  ├─ firePerimeters.geojson
│  ├─ grouped/
│  │  └─ perimeters-incident-{id}.geojson  (grouped by incident)
│  └─ tiles/...
└─ ... (27 more entity types)
```

**File Types**:
1. **Aggregate GeoJSON**: All features in one file
2. **Individual GeoJSON**: One file per feature (for incidents, aircraft, etc.)
3. **Grouped GeoJSON**: Features grouped by relationship (e.g., perimeters by incident)
4. **Vector Tiles**: Protocol Buffer format (.pbf) for efficient web rendering

**Access**: Public read access for web/mobile applications

### Infrastructure

- **Platform**: Azure Kubernetes Service (AKS)
- **Deployment**: Kustomize (GitOps)
- **Runtime**: Node.js (TypeScript)
- **Container**: Docker (multi-stage build)
- **Storage**: Azure Blob Storage
- **Monitoring**: Application logs + Azure Monitor
- **Tile Generation**: Tippecanoe (Mapbox tool)
- **CI/CD**: GitHub Actions

### Cache Optimization Strategy

**ETag Headers**:
```
Request:  If-None-Match: "abc123..."
Response: 304 Not Modified (if unchanged)
          OR
          200 OK + new data + ETag: "def456..."
```

**Benefits**:
- **Bandwidth Savings**: 60-90% reduction for stable sources
- **Processing Reduction**: Skip validation/transformation for unchanged data
- **Cost Savings**: Fewer egress charges from data providers
- **Faster Response**: 304 responses are near-instant

**Cache Hit Rates** (typical):
- Static data (counties, stations): 95-99%
- Active incidents: 30-60%
- Real-time aircraft: 5-10%

### Performance Characteristics

- **Sources Polled**: 29
- **Total API Calls/Hour**: 1,740 (60s interval) + 2,160 (5s aircraft) = ~3,900
- **Cache Hit Rate**: 40-70% overall
- **Actual Fetches/Hour**: ~1,500-2,000
- **Processing Latency**: 5-30 seconds (fetch → upload)
- **Output Files**: 100-200+ files (depends on active incidents/aircraft)
- **Total Storage**: 50-500 MB (varies with fire season)

### Use Cases

**Public Applications**:
- Emergency alert mobile apps
- Public-facing web maps (CAL FIRE website, news media)
- Real-time incident tracking
- Evacuation planning tools
- Smoke forecasting visualizations

**Developer Integration**:
```javascript
// Fetch aircraft data
const response = await fetch('https://publiclayers01.blob.core.windows.net/public-layers/aircraft/aircraft.geojson');
const geojson = await response.json();

// Add to map (Mapbox GL JS)
map.addSource('aircraft', { type: 'geojson', data: geojson });
map.addLayer({
  id: 'aircraft-points',
  type: 'symbol',
  source: 'aircraft',
  layout: { 'icon-image': '{type}-icon' }
});
```

---

## Cross-System Comparison

### Data Sources Summary

| System | Sources | Data Streams | Vendors | Update Methods |
|--------|---------|--------------|---------|----------------|
| Universal Location | 4 vendors | 6 collectors | Geotab, OLEG, Skymira, Radiomobile | Polling + Webhooks |
| Core ETLs | 1 source | 8 layers | NIFC (ArcGIS) | Incremental sync |
| Public GeoJSON | 29 sources | 29 entities | Multiple (RDI, NOAA, CAL FIRE, etc.) | HTTP polling |
| **TOTAL** | **34 unique** | **43 streams** | **32 providers** | **3 methods** |

### Architecture Patterns

| Aspect | Universal Location | Core ETLs | Public GeoJSON |
|--------|-------------------|-----------|----------------|
| **Pattern** | Event-driven serverless | Scheduled batch | Continuous polling |
| **Trigger** | EventBridge + Webhooks | EventBridge → Lambda → ECS | Watch loop |
| **Processing** | Stream (SQS queue) | Batch (ECS task) | Per-source loop |
| **Infrastructure** | AWS Lambda + SQS | ECS Fargate + RDS | Kubernetes (AKS) |
| **Concurrency** | High (parallel queue) | Single task per job | One worker per source |
| **Scalability** | Auto-scaling Lambda | Manual task scaling | Horizontal pod scaling |

### Update Strategies

| System | Method | Change Detection | Deduplication |
|--------|--------|------------------|---------------|
| Universal Location | Hash-based | SHA-256 hash comparison | Content + timestamp |
| Core ETLs | ServerGen | ArcGIS change tracking | Server-side |
| Public GeoJSON | Full refresh | ETag cache validation | Entity-level logic |

### Storage & Output

| System | Storage Type | Format | Query Support | Public Access |
|--------|-------------|--------|---------------|---------------|
| Universal Location | ArcGIS DB | ESRI Features | ArcGIS REST API | Internal/auth required |
| Core ETLs | PostgreSQL | PostGIS geometry | SQL + spatial queries | Internal only |
| Public GeoJSON | Blob Storage | GeoJSON + tiles | HTTP/file-based | Public |

### Use Case Matrix

| Use Case | Universal Location | Core ETLs | Public GeoJSON |
|----------|-------------------|-----------|----------------|
| **Real-time resource tracking** | ✅ Primary | ❌ | ❌ |
| **Operational GIS analysis** | ❌ | ✅ Primary | ❌ |
| **Public emergency info** | ❌ | ❌ | ✅ Primary |
| **Dispatch/CAD integration** | ✅ | ✅ | ❌ |
| **Web/mobile apps** | ⚠️ Limited | ⚠️ Via API | ✅ Primary |
| **Historical analysis** | ⚠️ Limited | ✅ | ❌ |
| **Spatial queries** | ⚠️ Via ArcGIS | ✅ SQL | ❌ |

### Data Freshness

| System | Fastest Update | Typical Update | Oldest Acceptable |
|--------|---------------|----------------|-------------------|
| Universal Location | Real-time (webhooks) | 1-15 minutes | 15 minutes |
| Core ETLs | 15 minutes | 15 minutes | 1 hour |
| Public GeoJSON | 5 seconds (aircraft) | 60 seconds | 3600 seconds |

### Critical Transformations by System

#### Universal Location
1. **OLEG**: Timestamp truncation (23→19 chars)
2. **Geotab**: Three-way join (3 API calls)
3. **Skymira**: Coordinate scaling (÷60,000)
4. **Radiomobile**: Reversed coordinates (lon,lat)

#### Core ETLs
1. **Geometry**: ESRI JSON → GeoJSON → PostGIS
2. **Dates**: ISO strings → PostgreSQL timestamps
3. **UUIDs**: GlobalID normalization
4. **Change tracking**: ServerGen comparison

#### Public GeoJSON
1. **ESRI sources**: Convert to GeoJSON
2. **Filtering**: Entity-specific inclusion logic
3. **Pre-processing**: Fetch related data (incident posts)
4. **Post-processing**: Notifications, deduplication
5. **Tiles**: GeoJSON → vector tiles (tippecanoe)

---

## Data Flow Diagrams

### System Integration Overview

```
                         ┌──────────────────────────────────────┐
                         │        DATA PROVIDERS                 │
                         │  (Vendors, ArcGIS, Public APIs)      │
                         └────────────┬─────────────────────────┘
                                      │
                 ┌────────────────────┼────────────────────┐
                 │                    │                    │
                 ▼                    ▼                    ▼
     ┌────────────────────┐  ┌────────────────┐  ┌──────────────────┐
     │  Universal Location│  │   Core ETLs     │  │ Public GeoJSON   │
     │      (AVL)         │  │    (NIFS)       │  │      ETL         │
     └─────────┬──────────┘  └────────┬───────┘  └────────┬─────────┘
               │                      │                     │
               ▼                      ▼                     ▼
     ┌────────────────────┐  ┌────────────────┐  ┌──────────────────┐
     │  ArcGIS Features   │  │  PostgreSQL    │  │  Azure Blob      │
     │  (Multi-tenant)    │  │  + PostGIS     │  │  Storage         │
     └─────────┬──────────┘  └────────┬───────┘  └────────┬─────────┘
               │                      │                     │
               │                      │                     │
     ┌─────────┴──────────────────────┴─────────────────────┴─────────┐
     │                    CONSUMER APPLICATIONS                         │
     │  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────────┐  │
     │  │   CAD    │  │ GIS Apps │  │ Web Maps │  │ Mobile Apps  │  │
     │  │ Systems  │  │ (ArcGIS) │  │ (Public) │  │   (Public)   │  │
     │  └──────────┘  └──────────┘  └──────────┘  └──────────────┘  │
     └─────────────────────────────────────────────────────────────────┘
```

### Data Freshness Timeline

```
Time →  0s        5s       15s       60s              900s (15min)      3600s (1hr)
        │         │         │         │                │                │
Aircraft├─────────┤ (5s)                                                │
        │                                                                │
AVL     ├─────────────────────────────┤ (varies by vendor)             │
        │                             ├─────────────────┤ (up to 15min)│
        │                                                                │
Incidents         ├─────────────────────────────────────┤ (60s)        │
                  │                                                     │
NIFS ETL          │                                      ├───────────────┤ (15min)
                  │                                                     │
Counties          │                                                     ├────────┤ (1hr)
                  │                                                              │
```

---

## Monitoring & Observability

### Metrics Collection

| System | Platform | Log Retention | Metrics | Alerting |
|--------|----------|---------------|---------|----------|
| Universal Location | CloudWatch | 7 days | Lambda invocations, Queue depth, Error rate | SNS + Sentry |
| Core ETLs | CloudWatch | Varies | Task duration, Sync success, Feature counts | SNS + Alarms |
| Public GeoJSON | Azure Monitor | Varies | Fetch success, Cache hit rate, Processing time | Custom |

### Common Issues & Detection

| Issue Type | Universal Location | Core ETLs | Public GeoJSON |
|------------|-------------------|-----------|----------------|
| **Source unavailable** | HTTP errors in logs | HTTP 401/403/500 | 3+ consecutive failures |
| **Stale data** | Tracking type = '2' | No serverGen change | Old ETag |
| **Transform errors** | DLQ messages | Geometry conversion fail | Schema validation fail |
| **High latency** | Queue depth > 100 | Task timeout | Fetch time > 30s |

---

## Security & Compliance

### Authentication Methods

| System | Method | Storage | Rotation |
|--------|--------|---------|----------|
| Universal Location | Token (OLEG), User/Pass (Geotab, Skymira), API Key (Radiomobile) | Secrets Manager | Manual |
| Core ETLs | Token-based (ArcGIS) | Secrets Manager | Manual |
| Public GeoJSON | Mostly public APIs | N/A | N/A |

### Network Security

| System | VPC | Encryption in Transit | Encryption at Rest |
|--------|-----|----------------------|-------------------|
| Universal Location | No (public internet) | TLS 1.2+ | KMS |
| Core ETLs | Yes (private subnets) | TLS 1.2+ | KMS + RDS encryption |
| Public GeoJSON | Kubernetes network policies | TLS 1.2+ | Azure Storage encryption |

### Data Access Control

| System | Internal Access | Public Access | Authentication Required |
|--------|----------------|---------------|------------------------|
| Universal Location | ArcGIS users | No | Yes |
| Core ETLs | Database roles | No | Yes |
| Public GeoJSON | Container-level | Yes (read-only) | No |

---
### Related Documents

- Universal Location: [`UNIVERSAL_LOCATION_AVL_CATALOG.md`](https://gist.github.com/anton-petrushin-ivelum/2573d79d75762805cec3502d6f08f8b8)
- Core ETLs: [`CORE_ETLS_SOURCES_CATALOG.md`](https://gist.github.com/anton-petrushin-ivelum/3d0bdd3a645961508b9355c23159ff60)
- Public GeoJSON: [`PUBLIC_GEOJSON_ETL_SOURCES_CATALOG.md`](https://gist.github.com/anton-petrushin-ivelum/420b0c2d96d4ac012a37e7060cf59e3e)
- Infrastructure: See `infra/` directories in each repo