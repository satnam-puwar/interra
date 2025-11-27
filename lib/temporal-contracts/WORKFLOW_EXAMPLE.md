# Workflow Example: Ingesting CAD Calls for Service

This document shows the **conceptual pattern** of how the ETL → CAD workflow will work once activities are implemented.

**Note**: This is a structural example. Actual data shapes and implementation details will be defined when building the real ingestion activities.

## Workflow Flow

```
┌─────────────────────────────────────────────────────────────────┐
│ Workflow: ingestCallsForServiceWorkflow                        │
│ (Executed by Temporal Server)                                  │
└─────────────────────────────────────────────────────────────────┘
                          │
                          │
         ┌────────────────┼────────────────┐
         │                │                │
         ▼                ▼                ▼
    ┌────────┐      ┌──────────┐     ┌────────┐
    │Extract │      │Transform │     │  Load  │
    │Activity│      │ Activity │     │Activity│
    └────────┘      └──────────┘     └────────┘
         │                │                │
         │                │                │
    ┌────▼────┐      ┌────▼────┐     ┌────▼────┐
    │ETL Task │      │ETL Task │     │CAD Task │
    │  Queue  │      │  Queue  │     │  Queue  │
    └────┬────┘      └────┬────┘     └────┬────┘
         │                │                │
         │                │                │
    ┌────▼────┐      ┌────▼────┐     ┌────▼────┐
    │ ETL-SVC │      │ ETL-SVC │     │ CAD-SVC │
    │ Worker  │      │ Worker  │     │ Worker  │
    └─────────┘      └─────────┘     └─────────┘
```

## Step-by-Step Execution

### 1. Workflow Starts
```typescript
// Triggered by: cron schedule, API call, or manual trigger
await temporal.workflow.start('ingestCallsForServiceWorkflow', {
  args: ['source-123'],
  taskQueue: 'etl-task-queue',
  workflowId: `ingest-cfs-${Date.now()}`,
});
```

### 2. Extract Activity (ETL Service)

**What happens:**
- Workflow calls `etlActivities.extract()`
- Temporal routes to `etl-task-queue`
- ETL worker picks up the task
- Activity fetches data from external source (API, SFTP, database)

**Code:**
```typescript
const extractResult = await etlActivities.extract({
  sourceId: 'source-123',
  dataType: 'cfs',
  // ... additional params as needed
});

// extractResult.data contains raw records from the source
```

### 3. Transform Activity (ETL Service)

**What happens:**
- Workflow calls `etlActivities.transform()`
- Temporal routes to `etl-task-queue`
- ETL worker transforms data to CAD format
- Validates and shapes data according to CAD's contract

**Code:**
```typescript
const transformResult = await etlActivities.transform({
  data: extractResult.data,
  targetService: 'cad',
  targetType: 'calls-for-service',
});

// transformResult.data contains data shaped for CAD service
// transformResult.metadata has counts and any errors
```

### 4. Load Activity (CAD Service) 🎯

**What happens:**
- Workflow calls `cadActivities.loadCallsForService()`
- Temporal routes to `cad-task-queue` (different service!)
- CAD worker picks up the task
- Activity persists data to CAD database

**Code:**
```typescript
const loadResult = await cadActivities.loadCallsForService({
  calls: transformResult.data,
  source: 'source-123',
  batchId: 'batch-xyz',
});

// loadResult contains counts of loaded/skipped/errored records
```

### 5. Workflow Completes

**What happens:**
- All activities successful
- Workflow returns final result
- Full execution visible in Temporal UI

## Error Handling

### Activity Fails
If any activity throws an error, Temporal automatically retries based on retry policy:

```typescript
const cadActivities = proxyActivities<{/*...*/}>({
  taskQueue: TASK_QUEUES.cad,
  startToCloseTimeout: '5 minutes',
  retry: {
    initialInterval: '1s',
    maximumInterval: '1m',
    backoffCoefficient: 2,
    maximumAttempts: 5,
  },
});
```

### Service Down
If CAD service is down:
1. Load activity times out
2. Temporal retries automatically
3. Workflow stays in progress
4. Once CAD service recovers, activity completes
5. Workflow continues

### Partial Failures
Transform activity reports some records failed:
```typescript
// Check metadata for errors/warnings
if (transformResult.metadata?.errors) {
  // Log errors, send notification, or compensate
  // Decision: continue with valid records or fail entire workflow?
}

// Continue with successfully transformed records
if (transformResult.data.length > 0) {
  await cadActivities.loadCallsForService({
    calls: transformResult.data,
    source: 'source-123',
    batchId: 'batch-xyz',
  });
}
```

## Benefits Demonstrated

1. **Decoupling**: ETL doesn't need to know about CAD's internal implementation
2. **Resilience**: Automatic retries if CAD is temporarily unavailable
3. **Observability**: See each step in Temporal UI with inputs/outputs
4. **Scalability**: Scale ETL and CAD workers independently
5. **Type Safety**: Compile-time checking that CAD gets correctly shaped data

## Future Extensions

### Multiple Target Services
```typescript
// Load to both CAD and Incident services in parallel
const [cadResult, incidentResult] = await Promise.all([
  cadActivities.loadCallsForService({
    calls: transformedCfsData,
    source: sourceId,
    batchId,
  }),
  incidentActivities.loadIncidents({
    incidents: transformedIncidentData,
    source: sourceId,
    batchId,
  }),
]);
```

### Conditional Loading
```typescript
// Business logic in workflow to decide what to load
if (transformResult.data.length > 0) {
  await cadActivities.loadCallsForService({
    calls: transformResult.data,
    source: sourceId,
    batchId,
  });
}
```

### Scheduled Workflows
```typescript
// In etl-svc config: run every hour
await temporal.schedule.create({
  scheduleId: 'ingest-cfs-hourly',
  spec: {
    cron: '0 * * * *',  // Every hour
  },
  action: {
    type: 'startWorkflow',
    workflowType: 'ingestCallsForServiceWorkflow',
    args: ['source-123'],
    taskQueue: 'etl-task-queue',
  },
});
```

## Implementation Checklist

When you're ready to implement this workflow:

- [ ] Implement `extract` activity in `etl-svc`
- [ ] Implement `transform` activity in `etl-svc`
- [ ] Implement `loadCallsForService` activity in `cad-svc`
- [ ] Create ETL Temporal worker
- [ ] Create CAD Temporal worker
- [ ] Create `ingestCallsForServiceWorkflow` in `etl-svc`
- [ ] Add workflow tests
- [ ] Configure retry policies
- [ ] Set up monitoring/alerting
- [ ] Deploy workers to both services
- [ ] Create schedule (if needed)

