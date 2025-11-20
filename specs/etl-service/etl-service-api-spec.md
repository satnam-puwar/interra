# ETL Service API Specification

## Overview
The ETL Service provides a comprehensive platform for managing data integration profiles, orchestrating data extraction, transformation, and loading workflows, and storing transformed entities in an Operational Data Store (ODS) for downstream consumption.

## Base URL
```
Development: http://localhost:3007
Staging: https://etl-svc-staging.intterra.io
Production: https://etl-svc.intterra.io
```

## Authentication
All endpoints except health checks require a valid JWT token in the Authorization header:
```
Authorization: Bearer <jwt_token>
```

## Multi-Tenancy
The service operates in a multi-tenant context. Tenant resolution follows this priority:
1. `X-Tenant-Id` header (explicit tenant override, requires appropriate permissions)
2. Authenticated user's tenant (from JWT token)

## Standard Response Format

### Success Response
```json
{
  "success": true,
  "data": <response_data>,
  "meta": {
    "timestamp": "2025-11-20T10:30:00Z",
    "correlation_id": "uuid"
  }
}
```

### Error Response  
```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human readable error message",
    "details": {}
  },
  "meta": {
    "timestamp": "2025-11-20T10:30:00Z", 
    "correlation_id": "uuid"
  }
}
```

## Domain Schemas

### ODSEntityType
Enum of entity types stored in the Operational Data Store:
- `incident`: Incident/event records
- `unit`: Unit/vehicle/apparatus records
- `personnel`: Personnel/staff records
- `attachment`: File attachments
- `asset`: Asset/equipment records
- `location`: Location/address records
- `unknown`: Unclassified entities

### IntegrationProfileType
Enum of supported integration types:
- `cloud_pull`: Pull data from external cloud sources on a schedule

### DestinationService
Target service for synced entities:
- `cad`: Computer-Aided Dispatch service
- `attachment`: Attachment service
- `incident`: Incident service

### DataSourceType
Type of external data source:
- `database`: Direct database connection (PostgreSQL, MySQL, SQL Server, Oracle)
- `web_service`: REST API endpoint
- `esri_service`: ArcGIS REST API service
- `file_location`: File storage (SFTP, S3, Azure Blob)

### ScheduleType
How often to run the integration:
- `interval`: Run at regular intervals (e.g., every 5 minutes)
- `specific_time`: Run at specific times of day (e.g., 2:00 AM daily)
- `one_time`: Run once at a specific date/time

### DatabaseConfig
```typescript
{
  host: string;              // Database host
  port: number;              // Database port
  database: string;          // Database name
  username: string;          // Database username
  password: string;          // Database password (encrypted at rest)
  dbType: 'postgresql' | 'mysql' | 'sqlserver' | 'oracle';
  query: string;             // SQL query to extract data
  version: 1;                // Config schema version
}
```

### WebServiceConfig
```typescript
{
  endpoint: string;          // API endpoint URL
  method: 'GET' | 'POST';    // HTTP method
  credentials?: {            // Optional credentials (encrypted at rest)
    username?: string;
    password?: string;
    apiKey?: string;
    token?: string;
    version: 1;
  };
  headers?: Record<string, string>;    // Optional HTTP headers
  queryParams?: Record<string, string>; // Optional query parameters
  requestBody?: Record<string, unknown>; // Optional request body for POST
  version: 1;                // Config schema version
}
```

### ESRIConfig
```typescript
{
  serviceUrl: string;        // ArcGIS REST API URL
  credentials?: {            // Optional credentials (encrypted at rest)
    username?: string;
    password?: string;
    token?: string;
    version: 1;
  };
  layerId?: number;          // Optional layer ID
  outFields?: string;        // Fields to retrieve (* for all)
  where?: string;            // Optional WHERE clause
  paging?: {                 // Pagination settings
    enabled: boolean;
    pageSize: number;
  };
  version: 1;                // Config schema version
}
```

### FileLocationConfig
```typescript
{
  locationType: 'sftp' | 's3' | 'azure_blob';
  credentials: {             // Connection credentials (encrypted at rest)
    // For SFTP
    host?: string;
    port?: number;
    username?: string;
    password?: string;
    privateKey?: string;
    // For S3
    accessKeyId?: string;
    secretAccessKey?: string;
    region?: string;
    bucket?: string;
    // For Azure
    connectionString?: string;
    containerName?: string;
    version: 1;
  };
  filePath: string;          // Path/pattern to file(s)
  fileFormat: 'json' | 'csv' | 'xml';
  version: 1;                // Config schema version
}
```

### ScheduleConfig
```typescript
{
  // For interval type
  intervalMinutes?: number;  // Run every N minutes
  // For specific_time type
  time?: string;             // Time in HH:mm format (24-hour)
  timezone?: string;         // IANA timezone (e.g., 'America/New_York')
  daysOfWeek?: number[];     // 0=Sunday, 6=Saturday
  // For one_time type
  executeAt?: string;        // ISO 8601 datetime
  version: 1;                // Config schema version
}
```

### IntegrationProfile
```typescript
{
  id: string;                          // UUID
  tenantId: string;                    // UUID
  type: IntegrationProfileType;
  isActive: boolean;
  destinationService: DestinationService | null;
  profileName: string | null;          // Human-readable name
  dataSourceType: DataSourceType | null;
  dbConfig: DatabaseConfig | null;
  webServiceConfig: WebServiceConfig | null;
  esriConfig: ESRIConfig | null;
  fileLocationConfig: FileLocationConfig | null;
  scheduleType: ScheduleType | null;
  scheduleConfig: ScheduleConfig | null;
  createdAt: string;                   // ISO 8601 datetime
  updatedAt: string;                   // ISO 8601 datetime
}
```

### ODSEntity
```typescript
{
  id: string;                          // UUID
  integrationId: string;               // UUID of the integration profile
  entityType: ODSEntityType;
  externalId: string;                  // ID from external system
  rawEntity: Record<string, unknown>;  // Raw data from source
  transformedEntity: Record<string, unknown>; // Transformed data
  createdAt: string;                   // ISO 8601 datetime
}
```

---

## API Endpoints

### Health Endpoints

#### GET /health
Basic health check endpoint.

**Authorization:** Public (no auth required)

**Response**: 200 OK
```json
{
  "status": "healthy",
  "service": "etl-svc",
  "version": "1.0.0",
  "timestamp": "2025-11-20T10:30:00Z"
}
```

---

### Integration Profile Endpoints

#### POST /integration-profiles
Create a new integration profile.

**Authorization:** Requires `integration-profile:create` permission

**Headers:**
- `X-Tenant-Id` (string, optional): Tenant UUID. Defaults to authenticated user's tenant.

**Request Body:**
```json
{
  "type": "cloud_pull",
  "isActive": false,
  "destinationService": "cad",
  "profileName": "City CAD Incidents",
  "dataSourceType": "database",
  "dbConfig": {
    "host": "db.example.com",
    "port": 5432,
    "database": "cad_prod",
    "username": "readonly_user",
    "password": "secure_password",
    "dbType": "postgresql",
    "query": "SELECT * FROM incidents WHERE updated_at > NOW() - INTERVAL '5 minutes'",
    "version": 1
  },
  "scheduleType": "interval",
  "scheduleConfig": {
    "intervalMinutes": 5,
    "version": 1
  }
}
```

**Response**: 201 Created
```json
{
  "profile": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "tenantId": "tenant-uuid",
    "type": "cloud_pull",
    "isActive": false,
    "destinationService": "cad",
    "profileName": "City CAD Incidents",
    "dataSourceType": "database",
    "dbConfig": { /* DatabaseConfig */ },
    "webServiceConfig": null,
    "esriConfig": null,
    "fileLocationConfig": null,
    "scheduleType": "interval",
    "scheduleConfig": { /* ScheduleConfig */ },
    "createdAt": "2025-11-20T10:30:00Z",
    "updatedAt": "2025-11-20T10:30:00Z"
  }
}
```

**Validation Errors**: 400 Bad Request
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request body",
    "details": {
      "dbConfig.host": "Required when dataSourceType is 'database'"
    }
  }
}
```

#### GET /integration-profiles
List integration profiles with filtering and pagination.

**Authorization:** Requires `integration-profile:read` permission

**Headers:**
- `X-Tenant-Id` (string, optional): Tenant UUID. Defaults to authenticated user's tenant.

**Query Parameters:**
- `page` (integer, optional): Page number (1-based). Default: 1
- `limit` (integer, optional): Items per page (1-100). Default: 20
- `type` (string, optional): Filter by integration type
- `isActive` (boolean, optional): Filter by active status

**Response**: 200 OK
```json
{
  "profiles": [
    {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "tenantId": "tenant-uuid",
      "type": "cloud_pull",
      "isActive": true,
      "destinationService": "cad",
      "profileName": "City CAD Incidents",
      "dataSourceType": "database",
      "dbConfig": { /* DatabaseConfig */ },
      "webServiceConfig": null,
      "esriConfig": null,
      "fileLocationConfig": null,
      "scheduleType": "interval",
      "scheduleConfig": { /* ScheduleConfig */ },
      "createdAt": "2025-11-20T10:30:00Z",
      "updatedAt": "2025-11-20T10:30:00Z"
    }
  ],
  "total": 1,
  "page": 1,
  "limit": 20
}
```

#### GET /integration-profiles/{id}
Get a specific integration profile by ID.

**Authorization:** Requires `integration-profile:read` permission

**Headers:**
- `X-Tenant-Id` (string, optional): Tenant UUID. Defaults to authenticated user's tenant.

**Path Parameters:**
- `id` (string, required): Integration profile UUID

**Response**: 200 OK
```json
{
  "profile": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "tenantId": "tenant-uuid",
    "type": "cloud_pull",
    "isActive": true,
    "destinationService": "cad",
    "profileName": "City CAD Incidents",
    "dataSourceType": "database",
    "dbConfig": { /* DatabaseConfig */ },
    "webServiceConfig": null,
    "esriConfig": null,
    "fileLocationConfig": null,
    "scheduleType": "interval",
    "scheduleConfig": { /* ScheduleConfig */ },
    "createdAt": "2025-11-20T10:30:00Z",
    "updatedAt": "2025-11-20T10:30:00Z",
    "workflowConfig": {
      "profileId": "550e8400-e29b-41d4-a716-446655440000",
      "profileType": "cloud_pull",
      "tenantId": "tenant-uuid",
      "destinationService": "cad",
      /* ... additional workflow configuration */
    }
  }
}
```

**Response**: 404 Not Found
```json
{
  "error": {
    "code": "NOT_FOUND",
    "message": "Integration profile not found"
  }
}
```

#### PATCH /integration-profiles/{id}
Update an integration profile.

**Authorization:** Requires `integration-profile:update` permission

**Headers:**
- `X-Tenant-Id` (string, optional): Tenant UUID. Defaults to authenticated user's tenant.

**Path Parameters:**
- `id` (string, required): Integration profile UUID

**Request Body:**
```json
{
  "isActive": true,
  "profileName": "Updated Profile Name",
  "scheduleConfig": {
    "intervalMinutes": 10,
    "version": 1
  }
}
```
Note: All fields are optional. Only provided fields will be updated.

**Response**: 200 OK
```json
{
  "profile": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "tenantId": "tenant-uuid",
    "type": "cloud_pull",
    "isActive": true,
    "destinationService": "cad",
    "profileName": "Updated Profile Name",
    "dataSourceType": "database",
    "dbConfig": { /* DatabaseConfig */ },
    "webServiceConfig": null,
    "esriConfig": null,
    "fileLocationConfig": null,
    "scheduleType": "interval",
    "scheduleConfig": { "intervalMinutes": 10, "version": 1 },
    "updatedAt": "2025-11-20T11:00:00Z"
  }
}
```

**Important Behaviors:**
- Activating a profile (setting `isActive: true`) will automatically create and start a Temporal schedule
- Deactivating a profile (setting `isActive: false`) will pause the Temporal schedule
- Updating `dataSourceType` requires providing the corresponding config (`dbConfig`, `webServiceConfig`, etc.)
- Schedule changes will update the Temporal schedule if the profile is active

#### DELETE /integration-profiles/{id}
Delete an integration profile.

**Authorization:** Requires `integration-profile:delete` permission

**Headers:**
- `X-Tenant-Id` (string, optional): Tenant UUID. Defaults to authenticated user's tenant.

**Path Parameters:**
- `id` (string, required): Integration profile UUID

**Response**: 200 OK
```json
{
  "success": true
}
```

**Important Behaviors:**
- Deleting a profile will automatically delete its Temporal schedule if it exists
- This is a hard delete operation
- All associated workflow history remains in Temporal

#### POST /integration-profiles/{id}/trigger
Manually trigger a workflow run for an integration profile.

**Authorization:** Requires `integration-profile:trigger` permission

**Headers:**
- `X-Tenant-Id` (string, optional): Tenant UUID. Defaults to authenticated user's tenant.

**Path Parameters:**
- `id` (string, required): Integration profile UUID

**Response**: 200 OK
```json
{
  "workflowId": "workflow-550e8400-e29b-41d4-a716-446655440000",
  "runId": "run-uuid",
  "success": true
}
```

**Validation Errors**: 400 Bad Request
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Profile must be active to trigger workflow"
  }
}
```

#### POST /integration-profiles/{id}/test-run
Test an integration profile configuration by running a limited data fetch.

**Authorization:** Requires `integration-profile:test` permission

**Headers:**
- `X-Tenant-Id` (string, optional): Tenant UUID. Defaults to authenticated user's tenant.

**Path Parameters:**
- `id` (string, required): Integration profile UUID

**Query Parameters:**
- `maxRecords` (integer, optional): Maximum number of records to fetch. Default: 10

**Response**: 200 OK
```json
{
  "success": true,
  "recordCount": 10,
  "dataSourceType": "database",
  "sampleData": [
    {
      "id": 12345,
      "incident_number": "2025-00001",
      "description": "Structure Fire",
      "created_at": "2025-11-20T10:00:00Z"
    }
    /* ... up to maxRecords */
  ]
}
```

**Response**: 400 Bad Request
```json
{
  "success": false,
  "error": "Failed to connect to database: Connection refused"
}
```

---

### ODS Entity Endpoints

#### GET /ods/entities
List entities from the Operational Data Store.

**Authorization:** Requires `ods:read` permission

**Headers:**
- `X-Tenant-Id` (string, optional): Tenant UUID. Defaults to authenticated user's tenant.

**Query Parameters:**
- `entityType` (string, optional): Filter by entity type (ODSEntityType)
- `integrationId` (string, optional): Filter by integration profile UUID
- `since` (string, optional): Filter by creation date (ISO 8601 datetime)
- `limit` (integer, optional): Items per page (1-1000). Default: 100
- `offset` (integer, optional): Pagination offset. Default: 0

**Response**: 200 OK
```json
{
  "entities": [
    {
      "id": "entity-uuid",
      "integrationId": "profile-uuid",
      "entityType": "incident",
      "externalId": "2025-00001",
      "rawEntity": {
        "incident_number": "2025-00001",
        "description": "Structure Fire",
        "address": "123 Main St"
      },
      "transformedEntity": {
        "incidentNumber": "2025-00001",
        "description": "Structure Fire",
        "location": {
          "address": "123 Main St"
        }
      },
      "createdAt": "2025-11-20T10:30:00Z"
    }
  ],
  "total": 1,
  "limit": 100,
  "offset": 0
}
```

---

## Error Codes

### Validation Errors (400)
- `VALIDATION_ERROR`: Request validation failed
- `BAD_VALUE`: Invalid value provided for a field

### Authorization Errors (401/403)
- `UNAUTHORIZED`: Missing or invalid authentication
- `FORBIDDEN`: Insufficient permissions for the requested operation

### Not Found Errors (404)
- `NOT_FOUND`: Requested resource not found

### Conflict Errors (409)
- `UNIQUE_CONSTRAINT_VIOLATION`: Duplicate key violation

### Server Errors (500)
- `INTERNAL_ERROR`: Unexpected server error
- `CONFIGURATION_ERROR`: Service misconfiguration
- `CACHE_ERROR`: Cache operation failed

---

## Temporal Workflow Integration

The ETL service integrates with Temporal for workflow orchestration. Each active integration profile has:

1. **Workflow ID**: `workflow-{profile_id}`
2. **Schedule ID**: `schedule-{profile_id}`

### Workflow Execution Flow
1. Schedule triggers workflow execution based on `scheduleType` and `scheduleConfig`
2. Workflow fetches data from the configured data source
3. Data is ingested into the ODS (Operational Data Store)
4. Entities are optionally forwarded to the configured `destinationService`
5. Workflow completes and waits for next scheduled execution

### Manual Workflow Execution
Workflows can be manually triggered via the `/integration-profiles/{id}/trigger` endpoint, bypassing the schedule.

### Temporal UI Access
Workflow execution history and schedule details can be viewed in the Temporal UI at:
```
Development: http://localhost:8233
```

---

## Data Encryption

Sensitive configuration data is encrypted at rest:
- Database credentials (`DatabaseConfig.password`)
- API credentials (`WebServiceConfig.credentials`, `ESRIConfig.credentials`, `FileLocationConfig.credentials`)

Encryption uses AES-256-GCM with keys managed via environment variables.

---

## Versioning

Configuration schemas include a `version` field to support backward compatibility and migrations:
- Current version: `1`
- Future schema changes will increment the version
- The service can handle multiple versions simultaneously

---

## Rate Limiting

API endpoints are rate-limited per tenant:
- Default: 100 requests per minute per tenant
- Exceeded limits return `429 Too Many Requests`

---

## Event Logging

All integration profile operations emit events to the Event Log service:
- `integration-profile.create`
- `integration-profile.update`
- `integration-profile.delete`
- `integration-profile.trigger`

Events include:
- User who performed the action
- Timestamp
- Profile details
- Schedule status changes
