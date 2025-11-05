# Optional Event Data Implementation

## Overview

The event-log system now supports events **without** data payloads. This is useful for simple lifecycle events like logout, session expiry, or state transitions that don't require additional context.

## Changes Made

### 1. Client Library (`@intterra/event-log`)

Made `eventData` optional in all event creation interfaces:

**Event Interface**
```typescript
export interface Event<T extends Record<string, unknown> = Record<string, unknown>> {
  userId: string;
  tenantId: string;
  service: string;
  eventType: string;
  eventData?: T;  // ✅ Now optional
  // ... other fields
}
```

**Builder Pattern**
```typescript
// Can build events without calling withEventData()
const event = createEvent()
  .withUserId('user-123')
  .withTenantId('tenant-456')
  .withService('identity-svc')
  .withEventType('user.logout')
  .build();  // eventData will be undefined
```

**Object Pattern**
```typescript
// Can omit eventData from params
const event = buildEvent({
  userId: 'user-123',
  tenantId: 'tenant-456',
  service: 'identity-svc',
  eventType: 'user.logout',
  // No eventData field needed
});
```

### 2. Service Layer

**Domain Entities**
- `EventLog.eventData` - optional
- `CreateEventLogRequest.eventData` - optional
- `PIIClassificationRequest.eventData` - optional

**Database Schema**
- `EventLogsTable.eventData` - nullable (`Record<string, unknown> | null`)

**Repository Pattern**
- Insert: `eventData: request.eventData ?? null` (undefined → null for DB)
- Return: `eventData: result.eventData ?? undefined` (null → undefined for domain)

### 3. Database Migration

Created `V008__make_event_data_nullable.sql`:

```sql
ALTER TABLE "event_log"."event_logs"
  ALTER COLUMN event_data DROP NOT NULL;
```

### 4. PII Classification

The create-log handler already checks for null/undefined eventData before attempting PII classification:

```typescript
if (this.piiClassificationService && message.eventData != null) {
  // Only classify when eventData exists
}
```

## Usage Examples

### Simple Events (No Data)

```typescript
// User logout
const logoutEvent = buildEvent({
  userId: 'user-123',
  tenantId: 'tenant-456',
  service: 'identity-svc',
  eventType: 'user.logout',
});

// Session expired
const sessionEvent = buildEvent({
  userId: 'user-123',
  tenantId: 'tenant-456',
  service: 'identity-svc',
  eventType: 'session.expired',
});

// Health check ping
const healthEvent = buildEvent({
  userId: 'system',
  tenantId: 'system',
  service: 'api-gateway',
  eventType: 'health.check',
});
```

### Events With Data (As Before)

```typescript
const loginEvent = buildEvent<{ method: string }>({
  userId: 'user-123',
  tenantId: 'tenant-456',
  service: 'identity-svc',
  eventType: 'user.login',
  eventData: {
    method: 'password',
  },
});
```

## Type Safety

TypeScript enforces correct usage:

```typescript
// ✅ Valid - no eventData
const event1 = buildEvent({
  userId: 'user-123',
  tenantId: 'tenant-456',
  service: 'identity-svc',
  eventType: 'user.logout',
});

// ✅ Valid - with eventData
const event2 = buildEvent<{ test: string }>({
  userId: 'user-123',
  tenantId: 'tenant-456',
  service: 'identity-svc',
  eventType: 'test.event',
  eventData: { test: 'value' },
});

// ⚠️ TypeScript error - accessing undefined
const data = event1.eventData.someField;  // Error: 'eventData' is possibly undefined

// ✅ Safe access with optional chaining
const data = event1.eventData?.someField;
```

## Testing

Added comprehensive tests:

**Client Library**
- `should publish event without eventData` - Builder pattern
- `should create event without eventData using buildEvent` - Object pattern

**Service Repository**
- `should create event without eventData` - Database persistence

**Message Handler**
- Already handles `message.eventData != null` check before PII classification

## When to Use Events Without Data

Good candidates for data-less events:

- **Authentication**: `user.logout`, `session.expired`, `token.revoked`
- **Health**: `service.started`, `service.stopped`, `health.check`
- **Lifecycle**: `resource.deleted`, `cache.cleared`, `job.completed`
- **State Changes**: `status.changed` (if status is in eventType)

Events that should include data:

- **User Actions**: Login attempts, CRUD operations
- **Business Events**: Transactions, approvals, notifications
- **Error Events**: Failures, validation errors
- **Analytics**: User interactions, feature usage

## Database Considerations

### Storage
- Events without data: `event_data` column stores `NULL`
- No storage overhead for missing data
- JSONB GIN index remains efficient

### Queries
```sql
-- Find events without data
SELECT * FROM event_log.event_logs
WHERE event_data IS NULL;

-- Find events with specific data
SELECT * FROM event_log.event_logs
WHERE event_data @> '{"status": "success"}';
```

## Migration Path

### For Existing Services

1. **Update client library**: `pnpm install @intterra/event-log@latest`
2. **Run migration**: Apply `V008__make_event_data_nullable.sql`
3. **Update code**: Remove empty `eventData: {}` objects where appropriate

### Backwards Compatibility

✅ **Fully backwards compatible**
- Existing events with data continue to work
- Old code passing `eventData: {}` still works
- No breaking changes to API

## Performance Impact

✅ **Positive impact**
- Less data serialization for simple events
- Smaller message payloads on Service Bus
- Reduced JSONB storage and indexing overhead

## Best Practices

1. **Use specific event types** instead of generic ones with data flags
   - ✅ Good: `user.logout` (no data)
   - ❌ Bad: `user.action` with `{ action: 'logout' }`

2. **Optional chaining** when accessing eventData
   ```typescript
   const value = event.eventData?.fieldName;
   ```

3. **Type guards** for conditional logic
   ```typescript
   if (event.eventData) {
     // Safe to access event.eventData here
   }
   ```

4. **Generic defaults** for flexibility
   ```typescript
   function processEvent<T = Record<string, unknown>>(event: Event<T>) {
     // Works with any event type
   }
   ```

## Files Modified

### Client Library (`lib/event-log/`)
- `src/event.ts` - Made eventData optional in Event<T>, CreateEventParams<T>, EventBuilder<T>
- `src/event-log-client.spec.ts` - Added tests for events without data
- `README.md` - Added examples section

### Service (`services/event-log-svc/`)
- `domain/entities/event-log.entity.ts` - Optional eventData in EventLog, CreateEventLogRequest
- `domain/entities/pii-classification.entity.ts` - Optional eventData in PIIClassificationRequest
- `infrastructure/database/schemas/event-logs-table.ts` - Nullable eventData column
- `infrastructure/repositories/kysely-event-log.repo.ts` - Null ↔ undefined conversion
- `infrastructure/repositories/kysely-event-log.repo.spec.ts` - Added test
- `infrastructure/database/migrations/V008__make_event_data_nullable.sql` - New migration

### Documentation
- This file: `docs/OPTIONAL_EVENT_DATA.md`

## Summary

The event-log system now correctly handles events with and without data payloads. The implementation:

✅ Maintains type safety with optional types  
✅ Provides null/undefined conversion at the database boundary  
✅ Includes comprehensive test coverage  
✅ Documents usage patterns and best practices  
✅ Remains fully backwards compatible  
✅ Improves performance for simple events  

Events like `user.logout`, `session.expired`, or `health.check` can now be published without unnecessary empty data objects.
