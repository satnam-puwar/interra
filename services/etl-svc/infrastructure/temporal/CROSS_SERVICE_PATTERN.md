# Cross-Service Temporal Pattern

## Overview

This document explains how ETL service workflows orchestrate activities across multiple services using Temporal's task queue pattern.

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                      Temporal Server                            │
│                                                                 │
│  ┌──────────────┐      ┌──────────────┐      ┌──────────────┐ │
│  │ etl-task-    │      │ cad-task-    │      │ incident-    │ │
│  │ queue        │      │ queue        │      │ task-queue   │ │
│  └──────────────┘      └──────────────┘      └──────────────┘ │
│         ↓                      ↓                      ↓         │
└─────────────────────────────────────────────────────────────────┘
          ↓                      ↓                      ↓
┌──────────────────┐   ┌──────────────────┐   ┌──────────────────┐
│  ETL Service     │   │  CAD Service     │   │  Incident Svc    │
│                  │   │                  │   │                  │
│  ┌────────────┐  │   │  ┌────────────┐  │   │  ┌────────────┐  │
│  │ Worker     │  │   │  │ Worker     │  │   │  │ Worker     │  │
│  │            │  │   │  │            │  │   │  │            │  │
│  │ Workflows: │  │   │  │ Activities:│  │   │  │ Activities:│  │
│  │ - Cloud    │  │   │  │ - Load     │  │   │  │ - Create   │  │
│  │   Pull     │  │   │  │   Calls    │  │   │  │   Incident │  │
│  │            │  │   │  │            │  │   │  │            │  │
│  │ Activities:│  │   │  └────────────┘  │   │  └────────────┘  │
│  │ - Extract  │  │   │                  │   │                  │
│  │ - Ingest   │  │   │                  │   │                  │
│  └────────────┘  │   └──────────────────┘   └──────────────────┘
└──────────────────┘
```

## How It Works

### 1. Shared Contracts (`@intterra/temporal-contracts`)

All activity interfaces and task queue constants are defined in a shared library:

```typescript
// lib/temporal-contracts/src/registry.ts
export const TASK_QUEUES = {
  etl: 'etl-task-queue',
  cad: 'cad-task-queue',
  incident: 'incident-task-queue',
} as const;

// lib/temporal-contracts/src/cad/load-calls-for-service.ts
export const LOAD_CALLS_FOR_SERVICE_ACTIVITY = 'cad.loadCallsForService';

export interface LoadCallsForServiceInput {
  calls: unknown[];
  source: string;
  batchId: string;
}

export interface LoadCallsForServiceOutput {
  loaded: number;
  skipped: number;
  errors?: unknown[];
}
```

### 2. Service Implementation (CAD Service)

The CAD service implements the activity contract:

```typescript
// services/cad-svc/infrastructure/temporal/activities/load-calls-for-service.activity.ts
import type { LoadCallsForServiceInput, LoadCallsForServiceOutput } from '@intterra/temporal-contracts/cad';

export async function loadCallsForService(
  input: LoadCallsForServiceInput,
): Promise<LoadCallsForServiceOutput> {
  // Actual implementation that persists to CAD database
  // ...
}
```

The CAD worker registers activities on its task queue:

```typescript
// services/cad-svc/adapters/temporal-worker/worker.ts
const worker = await Worker.create({
  connection,
  namespace: config.temporal.namespace,
  taskQueue: TASK_QUEUES.cad, // Listen to cad-task-queue
  activities: {
    loadCallsForService, // Register activity
  },
});
```

### 3. Workflow Orchestration (ETL Service)

The ETL workflow orchestrates both local and remote activities:

```typescript
// services/etl-svc/infrastructure/temporal/workflows/cloud-pull-to-cad.workflow.ts
import { proxyActivities } from '@temporalio/workflow';
import { TASK_QUEUES } from '@intterra/temporal-contracts';
import type { LoadCallsForServiceInput, LoadCallsForServiceOutput } from '@intterra/temporal-contracts/cad';

// Local activities (run on ETL worker)
const { fetchFromDatabase } = proxyActivities<typeof etlActivities>({
  startToCloseTimeout: '10 minutes',
  // No taskQueue specified = uses workflow's task queue (etl-task-queue)
});

// Remote activities (run on CAD worker)
const cadActivities = proxyActivities<{
  loadCallsForService(input: LoadCallsForServiceInput): Promise<LoadCallsForServiceOutput>;
}>({
  taskQueue: TASK_QUEUES.cad, // Execute on CAD worker
  startToCloseTimeout: '10 minutes',
});

export async function cloudPullToCADWorkflow(input: CloudPullToCADWorkflowInput) {
  // 1. Extract data (runs on ETL worker)
  const fetchResult = await fetchFromDatabase(config);
  
  // 2. Load to CAD (runs on CAD worker - different service!)
  const loadResult = await cadActivities.loadCallsForService({
    calls: fetchResult.data,
    source: input.profileName,
    batchId: `${input.profileId}-${Date.now()}`,
  });
  
  return { success: true, recordsLoaded: loadResult.loaded };
}
```

## Benefits

### 1. **Service Autonomy**
- Each service owns its domain logic
- CAD service owns how calls are persisted
- ETL service doesn't need to know CAD's database schema

### 2. **Clear Separation of Concerns**
- ETL: Extraction, transformation, orchestration
- CAD: Domain-specific persistence and validation
- Incident: Domain-specific operations

### 3. **Independent Scaling**
- Scale CAD workers independently based on load
- Scale ETL workers for extraction workload
- No tight coupling between services

### 4. **Better Fault Isolation**
- CAD persistence failures don't crash ETL worker
- Each service can have its own retry policies
- Service-specific monitoring and alerting

### 5. **Type Safety**
- Shared contracts ensure type consistency
- Compile-time errors if contracts change
- Auto-completion in IDEs

## Running the Services

### ETL Service

```bash
# Run both HTTP server and Temporal worker
cd services/etl-svc
pnpm start:both

# Or separately:
pnpm start:server  # HTTP API only
pnpm start:worker  # Temporal worker only
```

### CAD Service

```bash
# Run both HTTP server and Temporal worker
cd services/cad-svc
pnpm start:both

# Or separately:
pnpm start:server  # HTTP API only
pnpm start:worker  # Temporal worker only
```

## Environment Variables

### ETL Service
```bash
TEMPORAL_ADDRESS=localhost:7233
TEMPORAL_NAMESPACE=default
```

### CAD Service
```bash
TEMPORAL_ADDRESS=localhost:7233
TEMPORAL_NAMESPACE=default
```

## Adding New Cross-Service Activities

### Step 1: Define Contract

```typescript
// lib/temporal-contracts/src/incident/create-incident.ts
export const CREATE_INCIDENT_ACTIVITY = 'incident.createIncident';

export interface CreateIncidentInput {
  title: string;
  description: string;
  // ...
}

export interface CreateIncidentOutput {
  incidentId: string;
  success: boolean;
}
```

### Step 2: Update Registry

```typescript
// lib/temporal-contracts/src/registry.ts
import { CREATE_INCIDENT_ACTIVITY } from './incident';

export const ACTIVITY_REGISTRY = {
  // ...
  incident: {
    createIncident: CREATE_INCIDENT_ACTIVITY,
  },
} as const;

export const TASK_QUEUES = {
  // ...
  incident: 'incident-task-queue',
} as const;
```

### Step 3: Implement in Service

```typescript
// services/incident-svc/infrastructure/temporal/activities/create-incident.activity.ts
import type { CreateIncidentInput, CreateIncidentOutput } from '@intterra/temporal-contracts/incident';

export async function createIncident(input: CreateIncidentInput): Promise<CreateIncidentOutput> {
  // Implementation
}
```

### Step 4: Register in Worker

```typescript
// services/incident-svc/adapters/temporal-worker/worker.ts
const worker = await Worker.create({
  taskQueue: TASK_QUEUES.incident,
  activities: {
    createIncident,
  },
});
```

### Step 5: Use in Workflow

```typescript
// Any workflow in any service
import { TASK_QUEUES } from '@intterra/temporal-contracts';
import type { CreateIncidentInput, CreateIncidentOutput } from '@intterra/temporal-contracts/incident';

const incidentActivities = proxyActivities<{
  createIncident(input: CreateIncidentInput): Promise<CreateIncidentOutput>;
}>({
  taskQueue: TASK_QUEUES.incident,
  startToCloseTimeout: '5 minutes',
});

// In workflow
const result = await incidentActivities.createIncident({
  title: 'Test Incident',
  description: 'Created from workflow',
});
```

## Best Practices

1. **Always use shared contracts** - Never hardcode activity names or types
2. **Version your contracts** - Consider versioning strategy for breaking changes
3. **Document activity behavior** - Include expected behavior, error cases, idempotency
4. **Set appropriate timeouts** - Different activities have different performance characteristics
5. **Use meaningful task queue names** - Follow pattern: `{service}-task-queue`
6. **Handle errors gracefully** - Activities should return error information, not just throw
7. **Log activity execution** - Include input/output for debugging
8. **Test cross-service flows** - Integration tests should span services

## Troubleshooting

### Activity Not Found
- Ensure target service's worker is running
- Check task queue name matches in contract and worker
- Verify activity is registered in worker

### Type Errors
- Ensure all services use same version of `@intterra/temporal-contracts`
- Run `pnpm install` in all affected services
- Check TypeScript paths are configured correctly

### Workflow Failures
- Check Temporal UI for detailed error messages
- Verify activity timeouts are appropriate
- Check activity logs in target service

