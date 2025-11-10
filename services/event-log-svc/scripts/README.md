# Event Log Service - Test Scripts

This directory contains scripts for testing the Event Log Service message processing workflow.

## Prerequisites

1. **Azure Service Bus Setup**: You need access to an Azure Service Bus namespace with a topic configured.

2. **Environment Variables**: Set your Azure Service Bus connection string:
   ```bash
   export AZURE_SERVICE_BUS_CONNECTION_STRING="Endpoint=sb://your-namespace.servicebus.windows.net/;SharedAccessKeyName=RootManageSharedAccessKey;SharedAccessKey=your-key-here"
   ```

3. **Optional**: Override the topic name if different from default:
   ```bash
   export AZURE_SERVICE_BUS_TOPIC_NAME="eventlog.createLogRequest"
   ```

## Quick Start

### Send a Basic Test Message

```bash
npx tsx services/event-log-svc/scripts/send-test-message.ts basic
```

### Send a Message with PII Data

```bash
npx tsx services/event-log-svc/scripts/send-test-message.ts pii
```

### Send All Test Messages

```bash
npx tsx services/event-log-svc/scripts/send-test-message.ts all
```

## Available Message Types

| Type       | Description                                    | PII Content |
|------------|------------------------------------------------|-------------|
| `basic`    | Simple user login event                        | None        |
| `pii`      | User registration with personal data (email, phone, SSN, address) | High |
| `incident` | Incident creation with reporter contact info   | Medium      |
| `export`   | Data export request (GDPR/CCPA compliance)     | Medium      |
| `error`    | Error/failure event notification               | None        |
| `all`      | Sends all of the above messages sequentially   | Mixed       |

## Message Schema

All messages must conform to the `CreateLogMessage` schema:

```typescript
{
  userId: string;          // UUID format
  tenantId: string;        // UUID format
  service: string;         // Service name (max 100 chars)
  eventType: string;       // Event type identifier (max 200 chars)
  eventData: Record<string, unknown>; // Event payload
  correlationId?: string;  // Optional UUID for tracing
  sessionId?: string;      // Optional session identifier
  ipAddress?: string;      // Optional IP address
  userAgent?: string;      // Optional user agent string
  occurredAt: string;      // ISO 8601 date-time
}
```

## Example Messages

See `test-messages-examples.json` for complete examples of each message type.

### Minimal Example

```json
{
  "userId": "123e4567-e89b-12d3-a456-426614174000",
  "tenantId": "123e4567-e89b-12d3-a456-426614174001",
  "service": "test-service",
  "eventType": "test.event",
  "eventData": {
    "message": "Hello, World!",
    "timestamp": "2025-11-04T18:00:00Z"
  },
  "occurredAt": "2025-11-04T18:00:00Z"
}
```

### PII Example

```json
{
  "userId": "123e4567-e89b-12d3-a456-426614174000",
  "tenantId": "123e4567-e89b-12d3-a456-426614174001",
  "service": "identity-svc",
  "eventType": "user.registration",
  "eventData": {
    "email": "john.doe@example.com",
    "firstName": "John",
    "lastName": "Doe",
    "phone": "+1-555-0123",
    "ssn": "123-45-6789",
    "address": {
      "street": "123 Main St",
      "city": "Springfield",
      "state": "IL",
      "zipCode": "62701"
    }
  },
  "correlationId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "sessionId": "session-12345",
  "ipAddress": "192.168.1.100",
  "userAgent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
  "occurredAt": "2025-11-04T18:00:00Z"
}
```

## What Happens When You Send a Message

1. **Message Sent**: The script sends your message to the Azure Service Bus topic
2. **Service Bus Processing**: Azure Service Bus queues the message
3. **Consumer Picks Up**: The event-log-svc consumer processes the message
4. **PII Classification**: (If enabled) The service automatically detects PII in the eventData
5. **Event Log Created**: A new event log entry is created in the database
6. **PII Access Logged**: (If PII detected) An access log entry is created for compliance tracking

## Monitoring Results

### Check Service Logs

If running via Docker:
```bash
docker logs -f horizon-platform-event-log-svc-api
```

### Check the Database

```sql
-- View recent events
SELECT id, event_type, service, created_at, pii_classification
FROM event_log.event_logs
ORDER BY created_at DESC
LIMIT 10;

-- View PII access logs
SELECT id, event_log_id, access_type, pii_fields, risk_score, accessed_at
FROM event_log.pii_access_log
ORDER BY accessed_at DESC
LIMIT 10;
```

### Expected Log Output

```
✅ Event log created: abc123... for tenant 123e4567... (245ms)
🔍 PII classification completed for event user.registration: 5 PII fields detected
📋 PII access logged for event abc123... with 5 PII fields
```

## Testing PII Features

The `pii` message type is specifically designed to test:

- **PII Detection**: Email, phone, SSN, addresses
- **Sensitivity Scoring**: Different levels for different data types
- **Access Logging**: Automatic tracking of PII field access
- **Risk Scoring**: Calculated based on PII type and volume
- **Compliance Flags**: GDPR, CCPA, HIPAA markers

## Troubleshooting

### Connection String Issues

If you see errors about connection strings:
```
❌ ERROR: Please set AZURE_SERVICE_BUS_CONNECTION_STRING environment variable
```

Make sure you've exported the connection string:
```bash
export AZURE_SERVICE_BUS_CONNECTION_STRING="Endpoint=sb://..."
```

### Message Validation Errors

If messages are rejected with validation errors, ensure:
- All UUIDs are in valid format
- `occurredAt` is in ISO 8601 format
- Required fields are present
- `eventData` is a valid JSON object

### Service Not Processing Messages

Check that:
1. The event-log-svc is running
2. The Service Bus connection string is valid
3. The topic and subscription exist
4. The subscription has no dead-letter messages

Query dead-letter messages:
```bash
# Using Azure CLI
az servicebus topic subscription show \
  --namespace-name your-namespace \
  --topic-name eventlog.createLogRequest \
  --name event-log-svc
```

## Advanced Usage

### Custom Message

Create your own message programmatically:

```typescript
import { ServiceBusClient } from '@azure/service-bus';

const client = new ServiceBusClient(connectionString);
const sender = client.createSender('eventlog.createLogRequest');

await sender.sendMessages({
  body: {
    userId: '...',
    tenantId: '...',
    // ... your message
  },
  contentType: 'application/json',
});
```

### Batch Testing

Send multiple messages rapidly:

```bash
for i in {1..10}; do
  npx tsx services/event-log-svc/scripts/send-test-message.ts basic
  sleep 0.5
done
```

## Files

- `send-test-message.ts` - Main test script for sending messages
- `test-messages-examples.json` - Sample message templates
- `README.md` - This file

## Additional Resources

- [Azure Service Bus Documentation](https://docs.microsoft.com/azure/service-bus-messaging/)
- [Event Log Service README](../README.md)
- [PII Classification Rules](../infrastructure/database/migrations/V005__create_pii_classification_table.sql)
