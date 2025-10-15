# Cosmos DB: Notification Jobs and History

This document explains how proximity alerts use Azure Cosmos DB for queuing notification jobs and recording notification delivery history, plus suggested enhancements for the future.

- Scope: services/proximity-alerts
- Related code:
  - app/services/cosmos.service.ts
  - app/services/notification-queue.service.ts
  - app/services/location-processor.service.ts
  - app/services/loi-update-processor.service.ts
  - types/jobs.ts

## Containers

- notification_jobs
  - Partition key: /shardId
  - Purpose: queue of notifications to be processed by a downstream notification worker
- notification_history
  - Partition key: /userId
  - Purpose: record of delivered notifications for deduplication and audit

## Document shapes

- NotificationJob (types/jobs.ts)
  - id: string (UUID-like, currently `${userId}-${incidentId}-${Date.now()}`)
  - userId: string
  - incidentId: string
  - shardId: number (0–9)
  - status: 'PENDING' | 'PROCESSING' | 'DONE' | 'FAILED'
  - createdAt: ISO string
  - updatedAt: ISO string
  - errorMessage?: string
  - retryCount?: number
  - metadata?: Record<string, unknown>
    - notificationType: 'entry' | 'reminder_inside' | 'exit' (currently only 'entry' and 'reminder_inside' are used)

- NotificationHistory (types/jobs.ts)
  - id: string (UUID)
  - userId: string
  - incidentId: string
  - deliveredAt: ISO string
  - provider: string (e.g., email/sms/push)
  - status: 'SUCCESS' | 'FAILED'
  - errorMessage?: string
  - metadata?: Record<string, unknown>

## When we write to each container

- notification_jobs (enqueue)
  - Triggered by proximity transitions that should notify and have a notificationType set.
  - Entry points
    - NotificationQueueService.enqueueTransitions(items)
    - Called by LocationProcessorService and LoiUpdateProcessorService after evaluating transitions.
  - Dedup logic before write (CosmosService.shouldEnqueue):
    - historyExists(userId, incidentId) in notification_history
    - jobExists(userId, incidentId) with status IN ('PENDING','PROCESSING') in notification_jobs
    - Only writes a new job if both are false.
  - Write path
    - CosmosService.enqueueNotification(userId, incidentId, notificationType)
    - Creates a PENDING job with shardId and metadata.notificationType.

- notification_history (record delivery)
  - Not written by the AF2 processors at enqueue time.
  - Intended to be written by the downstream notification worker after attempting delivery.
  - Typical flow (in worker):
    - Update job status to PROCESSING → DONE/FAILED (CosmosService.updateJobStatus)
    - Create a notification_history record via CosmosService.createHistory

## Lifecycle and statuses

- Jobs: PENDING → PROCESSING → DONE/FAILED
- History: Created once delivery outcome is known (SUCCESS/FAILED)

## Where logic lives

- Cosmos bootstrap + operations: app/services/cosmos.service.ts
- Final dedup + enqueue batching: app/services/notification-queue.service.ts
- Transition evaluation, shouldNotify, notificationType:
  - app/services/perimeter-state.service.ts
  - app/services/location-processor.service.ts
  - app/services/loi-update-processor.service.ts

## Environment variables

- COSMOS_ENDPOINT, COSMOS_KEY, COSMOS_DB
- COSMOS_CONNECTION_STRING (alternative; parsed into above)
- COSMOS_AUTO_PROVISION ('true' by default; creates DB/containers if quota allows)
- SKIP_COSMOS_VERIFY ('true' to skip infra verification checks during local runs)
- PERIMETER_REMINDER_INTERVAL_MS (controls reminder cadence used by transition logic)

## Important behavior and caveats

- Dedup behavior today:
  - A history record for (userId, incidentId) OR an in-flight job (PENDING/PROCESSING) prevents enqueueing a new job.
  - This is conservative and may suppress desired periodic reminders if history is written per incident without time scoping.
- Notification types:
  - entry and reminder_inside are produced; exit transitions are tracked for state but not notified (per requirements).

## Example job document

{
  "id": "<userId>-<incidentId>-<epochMs>",
  "userId": "11111111-1111-1111-1111-111111111111",
  "incidentId": "incident-123",
  "shardId": 3,
  "status": "PENDING",
  "createdAt": "2025-10-15T12:00:00.000Z",
  "updatedAt": "2025-10-15T12:00:00.000Z",
  "metadata": {
    "notificationType": "entry"
  }
}

## Example history record

{
  "id": "history-uuid",
  "userId": "11111111-1111-1111-1111-111111111111",
  "incidentId": "incident-123",
  "deliveredAt": "2025-10-15T12:02:15.000Z",
  "provider": "push",
  "status": "SUCCESS",
  "metadata": {
    "notificationType": "entry",
    "jobId": "<linked-job-id>"
  }
}

## Suggested enhancements (future)

- Per-type and time-windowed dedup
  - Include notificationType in shouldEnqueue and historyExists checks so that reminders aren’t blocked by an entry history.
  - Optionally add a minimum interval check against the latest history.deliveredAt for the same type before enqueuing a reminder.
- Deterministic, type-aware job IDs
  - Encode (userId, incidentId, notificationType, timeBucket) to make createJobIdempotent truly idempotent for the same window.
- Retry, backoff, and DLQ
  - Add retryCount, nextAttemptAt fields; move exhausted failures to a dead-letter container for analysis.
- TTL and retention
  - Configure per-container TTL for auto-cleanup of old jobs and history based on compliance needs.
- Indexing policy
  - Consider composite indexes for common queries: (userId, incidentId, status, createdAt) on jobs; (userId, deliveredAt) on history.
- Observability
  - Emit metrics: enqueue rate, dedup hit rate, delivery success/failure by notificationType, job age percentiles.
  - Add tracing context (correlation/jobId) to logs and history.metadata.
- Partitioning revisit
  - Current /shardId (jobs) is simple; as volume grows, consider partitioning by userId or incidentId to localize queries.
- Schema versioning
  - Add a version field to documents to allow safe evolution of shapes.
- Security and privacy
  - Ensure metadata doesn’t contain PII; document any sensitive fields and apply data minimization.
- Worker responsibilities (codify contract)
  - Explicitly document and enforce: claim job → set PROCESSING → deliver → set DONE/FAILED → write history.

## Quick references

- Check code paths in:
  - app/services/cosmos.service.ts (shouldEnqueue, enqueueNotification, updateJobStatus, createHistory)
  - app/services/notification-queue.service.ts (enqueueTransitions)
  - app/services/perimeter-state.service.ts (transition + notificationType decisions)
- Local testing aids:
  - azure-functions/af2-location-processor/scripts/query-cosmos-jobs.ts for listing jobs/history
