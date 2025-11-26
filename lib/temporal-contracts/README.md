# @intterra/temporal-contracts

Shared TypeScript interfaces for Temporal activities across microservices.

## Purpose

This library provides **type-safe contracts** for activities that are executed across different services using Temporal. It contains **only interfaces and constants** - the actual activity implementations live in their respective services.

**Current Status**: This is a structural placeholder. Interface definitions are intentionally generic and will be refined when implementing actual activities.

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│                     Temporal Server                         │
│  - Orchestrates workflows                                   │
│  - Routes activity tasks to service-specific queues         │
└─────────────────────────────────────────────────────────────┘
                          │
           ┌──────────────┼──────────────┐
           │              │              │
     ┌─────▼─────┐  ┌────▼─────┐  ┌────▼─────┐
     │ ETL Worker│  │CAD Worker│  │ ... More │
     │           │  │          │  │  Workers │
     │ Queue:    │  │Queue:    │  │          │
     │ etl-*     │  │cad-*     │  │          │
     └───────────┘  └──────────┘  └──────────┘
           │              │              │
     ┌─────▼─────┐  ┌────▼─────┐  ┌────▼─────┐
     │  etl-svc  │  │ cad-svc  │  │other-svc │
     │Activities:│  │Activities│  │Activities│
     │-extract() │  │-load()   │  │-process()│
     │-transform│  │          │  │          │
     └───────────┘  └──────────┘  └──────────┘
```

## Key Concepts

### 1. **Shared Interfaces Only**
- This library contains TypeScript interfaces and type definitions
- No implementation code
- Ensures type safety across service boundaries

### 2. **Activity Implementations in Services**
- Each service implements its own activities
- Activities are registered with service-specific Temporal workers
- Services listen to their own task queues

### 3. **Cross-Service Workflows**
- Workflows (typically in `etl-svc`) can orchestrate activities across multiple services
- Temporal handles routing, retries, and failure scenarios
- Full observability in Temporal UI

## Structure

```
lib/temporal-contracts/
├── src/
│   ├── etl/
│   │   ├── extract.ts          # ETL: Extract activity interface
│   │   ├── transform.ts        # ETL: Transform activity interface
│   │   └── index.ts
│   ├── cad/
│   │   ├── load-calls-for-service.ts  # CAD: Load activity interface
│   │   └── index.ts
│   └── registry.ts             # Central registry of all activities
├── index.ts                    # Main exports
├── package.json
└── README.md
```

## Usage Examples

### 1. Implementing an Activity in a Service

When you're ready to implement actual activities, do this in the service itself:

```typescript
// In cad-svc/infrastructure/temporal/activities/load-calls-for-service.ts
import type {
  LoadCallsForServiceInput,
  LoadCallsForServiceOutput,
} from '@intterra/temporal-contracts/cad';

/**
 * Load calls for service data into the CAD system
 * This activity implementation lives in cad-svc
 */
export async function loadCallsForService(
  input: LoadCallsForServiceInput
): Promise<LoadCallsForServiceOutput> {
  const { calls, source, batchId } = input;
  
  // TODO: Implement actual loading logic
  // - Validate data
  // - Persist to database
  // - Handle duplicates/errors
  
  return {
    loaded: calls.length,
    skipped: 0,
    errors: [],
  };
}
```

### 2. Registering Activities with a Worker

```typescript
// In cad-svc/adapters/temporal-worker/worker.ts
import { Worker } from '@temporalio/worker';
import { TASK_QUEUES } from '@intterra/temporal-contracts';
import * as activities from '../../infrastructure/temporal/activities';

export async function createWorker() {
  const worker = await Worker.create({
    taskQueue: TASK_QUEUES.cad,  // Listen to CAD task queue
    workflowsPath: require.resolve('../../workflows'),
    activities: {
      // Register CAD-specific activities
      loadCallsForService: activities.loadCallsForService,
      // ... more activities
    },
  });
  
  return worker;
}
```

### 3. Creating a Cross-Service Workflow

```typescript
// In etl-svc/workflows/ingest-cfs-workflow.ts
import { proxyActivities } from '@temporalio/workflow';
import { TASK_QUEUES } from '@intterra/temporal-contracts';
import type {
  ExtractInput,
  ExtractOutput,
  TransformInput,
  TransformOutput,
} from '@intterra/temporal-contracts/etl';
import type {
  LoadCallsForServiceInput,
  LoadCallsForServiceOutput,
} from '@intterra/temporal-contracts/cad';

// Proxy ETL activities (same service)
const etlActivities = proxyActivities<{
  extract(input: ExtractInput): Promise<ExtractOutput>;
  transform(input: TransformInput): Promise<TransformOutput>;
}>({
  taskQueue: TASK_QUEUES.etl,
  startToCloseTimeout: '10 minutes',
});

// Proxy CAD activities (different service!)
const cadActivities = proxyActivities<{
  loadCallsForService(input: LoadCallsForServiceInput): Promise<LoadCallsForServiceOutput>;
}>({
  taskQueue: TASK_QUEUES.cad,
  startToCloseTimeout: '5 minutes',
});

export async function ingestCallsForServiceWorkflow(sourceId: string): Promise<void> {
  // Step 1: Extract raw data (runs in etl-svc)
  const extractResult = await etlActivities.extract({
    sourceId,
    dataType: 'cfs',
  });
  
  // Step 2: Transform data (runs in etl-svc)
  const transformResult = await etlActivities.transform({
    data: extractResult.data,
    targetService: 'cad',
    targetType: 'calls-for-service',
  });
  
  // Step 3: Load data (runs in cad-svc!)
  const loadResult = await cadActivities.loadCallsForService({
    calls: transformResult.data,
    source: sourceId,
    batchId: `batch-${Date.now()}`,
  });
  
  // Workflow completes - full cross-service orchestration!
  console.log(`Loaded ${loadResult.loaded} calls, skipped ${loadResult.skipped}`);
}
```

## Adding New Activity Contracts

When you need to add a new activity:

1. **Create the interface file** in the appropriate service directory:
   ```typescript
   // lib/temporal-contracts/src/incident/load-incidents.ts
   export const LOAD_INCIDENTS_ACTIVITY = 'incident.loadIncidents';
   
   export interface LoadIncidentsInput {
     incidents: unknown[];
     source: string;
     batchId: string;
     [key: string]: unknown;
   }
   
   export interface LoadIncidentsOutput {
     loaded: number;
     skipped: number;
     errors?: unknown[];
   }
   ```

2. **Export from service index**:
   ```typescript
   // lib/temporal-contracts/src/incident/index.ts
   export * from './load-incidents';
   ```

3. **Register in the activity registry**:
   ```typescript
   // lib/temporal-contracts/src/registry.ts
   import { LOAD_INCIDENTS_ACTIVITY } from './incident';
   
   export const ACTIVITY_REGISTRY = {
     // ... existing
     incident: {
       loadIncidents: LOAD_INCIDENTS_ACTIVITY,
     },
   };
   ```

4. **Export from main index** (if creating a new service):
   ```typescript
   // lib/temporal-contracts/index.ts
   export * from './src/incident';
   ```

## Best Practices

### Activity Interface Design

1. **Use descriptive names**: `loadCallsForService` not `load`
2. **Include metadata**: Return counts, errors, warnings
3. **Support idempotency**: Include keys to prevent duplicate processing
4. **Version carefully**: Breaking changes require coordination

### Activity Naming Convention

Use the pattern: `{service}.{action}`

Examples:
- `etl.extract`
- `etl.transform`
- `cad.loadCallsForService`
- `incident.createIncident`

### Task Queue Naming

Use the pattern: `{service}-task-queue`

Examples:
- `etl-task-queue`
- `cad-task-queue`
- `incident-task-queue`

## Benefits of This Pattern

✅ **Type Safety**: Compile-time checking across service boundaries  
✅ **Discoverability**: See all available activities in one place  
✅ **Service Autonomy**: Each service owns its activity implementations  
✅ **Independent Scaling**: Scale workers per service based on load  
✅ **Resilience**: Temporal handles retries, timeouts, and failures  
✅ **Observability**: Full workflow visibility in Temporal UI  
✅ **Flexibility**: Easy to add new services and activities  

## Future Implementation Steps

When you're ready to implement the actual ETL workflows:

1. ✅ **Contracts defined** (you are here)
2. ⏳ **Implement activities** in each service (`etl-svc`, `cad-svc`, etc.)
3. ⏳ **Create Temporal workers** in each service
4. ⏳ **Build workflows** to orchestrate cross-service activities
5. ⏳ **Deploy and monitor** through Temporal UI

## Questions?

For more information on Temporal workflows and activities:
- [Temporal TypeScript SDK](https://docs.temporal.io/dev-guide/typescript)
- [Temporal Activity Reference](https://docs.temporal.io/activities)
- [Temporal Workflows Reference](https://docs.temporal.io/workflows)

