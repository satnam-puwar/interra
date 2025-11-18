# ETL Service - Data Warehouse Architecture

## Overview

The ETL service acts as a **central data warehouse** for external integrations. Instead of directly pushing data to other services, it:

1. **Extracts** data from external sources
2. **Transforms** data to a standardized format
3. **Stores** data in the warehouse (PostgreSQL)
4. **Publishes events** to Azure Service Bus announcing data availability
5. **Exposes APIs** for other services to fetch data

## Architecture Benefits

✅ **Decoupling**: Services don't depend on ETL timing - they pull when ready
✅ **Reliability**: Data persists even if downstream services are unavailable
✅ **Audit Trail**: Complete history of all integrated data
✅ **Reprocessing**: Failed integrations can be retried without re-fetching from source
✅ **Query Flexibility**: Services can query warehouse with filters
✅ **Data Quality**: Validation happens once in the warehouse

## Data Flow

```
External API
    ↓
[Temporal Workflow]
    ↓
Extract → Transform
    ↓
[Warehouse Storage]
    ↓
[Event Published to Service Bus]
    ↓
[incident-svc / attachment-svc subscribe]
    ↓
[Services fetch from warehouse API]
    ↓
[Services process and store locally]
    ↓
[Services ACK sync completion]
```

## Warehouse Schema

### warehouse.incidents
Stores transformed incident data ready for consumption by incident-svc.

**Key Fields:**
- `external_id` + `external_source`: Unique identifier from source system
- `tenant_id`: Multi-tenant isolation
- `raw_data`: Original JSON from source (for debugging)
- `synced_to_incident_svc`: Flag indicating if incident-svc has processed this
- `synced_at`: Timestamp of successful sync

### warehouse.attachments
Stores transformed attachment data ready for consumption by attachment-svc.

**Key Fields:**
- `file_content`: Binary file data (or NULL if file_url is provided)
- `file_url`: External URL to fetch file (alternative to storing binary)
- `related_incident_external_id`: Links attachment to incident
- `synced_to_attachment_svc`: Flag indicating if attachment-svc has processed this

### warehouse.sync_log
Tracks synchronization attempts from warehouse to target services.

**Purpose:**
- Monitor sync success/failure rates
- Retry failed syncs
- Audit trail for data flow

## Event Schema

### Incident Data Available Event

**Topic/Queue:** `etl.warehouse.incidents.available`

**Message Format:**
```json
{
  "eventType": "warehouse.incidents.available",
  "tenantId": "550e8400-e29b-41d4-a716-446655440000",
  "workflowConfigId": "660e8400-e29b-41d4-a716-446655440000",
  "externalSource": "external-cad-system",
  "incidentIds": [
    "770e8400-e29b-41d4-a716-446655440000",
    "880e8400-e29b-41d4-a716-446655440000"
  ],
  "count": 2,
  "timestamp": "2025-11-14T10:30:00Z"
}
```

### Attachment Data Available Event

**Topic/Queue:** `etl.warehouse.attachments.available`

**Message Format:**
```json
{
  "eventType": "warehouse.attachments.available",
  "tenantId": "550e8400-e29b-41d4-a716-446655440000",
  "workflowConfigId": "660e8400-e29b-41d4-a716-446655440000",
  "externalSource": "external-cad-system",
  "attachmentIds": [
    "990e8400-e29b-41d4-a716-446655440000"
  ],
  "count": 1,
  "timestamp": "2025-11-14T10:30:00Z"
}
```

## Warehouse API Endpoints

### Get Incidents from Warehouse

**Endpoint:** `GET /warehouse/incidents`

**Query Parameters:**
- `tenantId` (required): Tenant UUID
- `externalSource`: Filter by source system
- `synced`: Filter by sync status (true/false)
- `since`: Get incidents created after this timestamp
- `limit`: Max results (default: 100)

**Response:**
```json
{
  "incidents": [
    {
      "id": "770e8400-e29b-41d4-a716-446655440000",
      "tenantId": "550e8400-e29b-41d4-a716-446655440000",
      "externalId": "INC-2025-001",
      "externalSource": "external-cad-system",
      "incidentNumber": "INC-2025-001",
      "description": "Structure fire at 123 Main St",
      "status": "active",
      "locationAddress": "123 Main St, City, State",
      "occurredAt": "2025-11-14T10:00:00Z",
      "syncedToIncidentSvc": false,
      "createdAt": "2025-11-14T10:30:00Z"
    }
  ],
  "count": 1
}
```

### Mark Incidents as Synced

**Endpoint:** `POST /warehouse/incidents/mark-synced`

**Request:**
```json
{
  "incidentIds": [
    "770e8400-e29b-41d4-a716-446655440000"
  ],
  "tenantId": "550e8400-e29b-41d4-a716-446655440000"
}
```

**Response:**
```json
{
  "marked": 1
}
```

### Get Attachments from Warehouse

**Endpoint:** `GET /warehouse/attachments`

Similar pattern to incidents endpoint.

### Mark Attachments as Synced

**Endpoint:** `POST /warehouse/attachments/mark-synced`

Similar pattern to incidents endpoint.

## Temporal Workflow Updates

### New Activity: storeInWarehouse

Replaces the old `storeIncidents` and `storeAttachments` activities.

```typescript
async function storeInWarehouse(
  data: {
    entityType: 'incident' | 'attachment';
    entities: Array<TransformedEntity>;
    externalSource: string;
    tenantId: UUID;
    workflowConfigId: UUID;
  }
): Promise<{ storedIds: UUID[] }> {
  // Store in warehouse
  const storedIds = await warehouseRepository.bulkInsert(data.entities);
  
  return { storedIds };
}
```

### New Activity: publishDataAvailableEvent

Publishes event after data is stored in warehouse.

```typescript
async function publishDataAvailableEvent(
  data: {
    entityType: 'incident' | 'attachment';
    entityIds: UUID[];
    externalSource: string;
    tenantId: UUID;
    workflowConfigId: UUID;
  }
): Promise<void> {
  await serviceBusPublisher.publish({
    eventType: `warehouse.${data.entityType}s.available`,
    tenantId: data.tenantId,
    workflowConfigId: data.workflowConfigId,
    externalSource: data.externalSource,
    [`${data.entityType}Ids`]: data.entityIds,
    count: data.entityIds.length,
    timestamp: new Date().toISOString(),
  });
}
```

## Service Integration Pattern

### incident-svc Integration

1. **Subscribe** to `etl.warehouse.incidents.available` topic
2. **Receive** event with incident IDs
3. **Fetch** incidents from ETL warehouse API: `GET /warehouse/incidents`
4. **Transform** to local incident entity
5. **Store** in incident-svc database
6. **Acknowledge** sync: `POST /warehouse/incidents/mark-synced`

### attachment-svc Integration

Same pattern as incident-svc but for attachments.

## Benefits of This Approach

### For ETL Service
- Single responsibility: manage external integrations
- No coupling to downstream service schemas
- Can retry failed integrations easily
- Historical data available for analysis

### For Consuming Services  
- Pull data when ready (no timing dependencies)
- Filter and paginate warehouse queries
- Handle failures gracefully (retry fetching)
- Control their own schema migrations

### For Operations
- Clear audit trail of data flow
- Monitor sync lag (data in warehouse but not synced)
- Reprocess data without re-fetching from external source
- Better error handling and recovery

## Implementation Phases

### Phase 1: Warehouse Storage ✅
- [x] Create warehouse schema
- [x] Create warehouse tables
- [ ] Create warehouse repository interfaces
- [ ] Create warehouse repository implementations

### Phase 2: Warehouse APIs
- [ ] GET /warehouse/incidents
- [ ] GET /warehouse/attachments  
- [ ] POST /warehouse/incidents/mark-synced
- [ ] POST /warehouse/attachments/mark-synced

### Phase 3: Updated Temporal Activities
- [ ] Replace storeIncidents/storeAttachments with storeInWarehouse
- [ ] Add publishDataAvailableEvent activity
- [ ] Update workflow to use new activities

### Phase 4: Service Bus Events
- [ ] Create warehouse event topics
- [ ] Publish data-available events
- [ ] Update event schemas

### Phase 5: Service Integration
- [ ] Update incident-svc to subscribe and pull from warehouse
- [ ] Update attachment-svc to subscribe and pull from warehouse
- [ ] Add sync monitoring dashboards

## Configuration

### Service Bus Topics

Update `.env` with new topics:

```env
# Warehouse event topics
AZURE_SERVICE_BUS_WAREHOUSE_INCIDENTS_TOPIC=etl.warehouse.incidents.available
AZURE_SERVICE_BUS_WAREHOUSE_ATTACHMENTS_TOPIC=etl.warehouse.attachments.available
```

### Database

The warehouse schema requires additional space. Monitor:
- Table growth rates
- Query performance
- Index usage

Consider partitioning large tables by `tenant_id` and `created_at`.

## Migration Strategy

### Transitioning from Direct Push to Warehouse

1. **Dual Write Period**: Write to both warehouse and publish old-style events
2. **Service Migration**: Update services one-by-one to use warehouse API
3. **Monitoring**: Compare sync rates and data quality
4. **Cutover**: Disable old-style event publishing
5. **Cleanup**: Remove deprecated Service Bus queues

## Monitoring

### Key Metrics

- **Warehouse Growth Rate**: Rows/day per table
- **Sync Lag**: Time between warehouse insert and sync completion
- **Sync Success Rate**: % of records successfully synced
- **API Response Time**: Warehouse API performance
- **Event Publish Rate**: Messages/second to Service Bus

### Alerts

- Sync lag > 5 minutes
- Sync success rate < 95%
- Warehouse API errors > 1%
- Service Bus publishing failures

## Future Enhancements

- **Change Data Capture (CDC)**: Stream warehouse changes in real-time
- **GraphQL API**: More flexible querying for complex data needs
- **Data Retention Policies**: Archive old synced data
- **Analytics**: Built-in reporting on integration patterns
- **Data Quality Checks**: Validation before storing in warehouse
