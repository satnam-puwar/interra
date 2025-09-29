# Event Log Service API Specification

## Base URL
```
Development: http://localhost:3003
Staging: https://event-log-svc-staging.intterra.io
Production: https://event-log-svc.intterra.io
```

## Authentication
All endpoints require a valid JWT token in the Authorization header:
```
Authorization: Bearer <jwt_token>
```

## Standard Response Format

### Success Response
```json
{
  "success": true,
  "data": <response_data>,
  "meta": {
    "timestamp": "2025-09-29T10:30:00Z",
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
    "timestamp": "2025-09-29T10:30:00Z", 
    "correlation_id": "uuid"
  }
}
```

### Paginated Response
```json
{
  "success": true,
  "data": [...],
  "pagination": {
    "limit": 100,
    "has_more": true,
    "next_cursor": "encoded_cursor_string",
    "total_count": 15420
  },
  "meta": {
    "timestamp": "2025-09-29T10:30:00Z",
    "correlation_id": "uuid"
  }
}
```

## API Endpoints

### Health Endpoints

#### GET /health
Basic health check endpoint.

**Response**: 200 OK
```json
{
  "status": "healthy",
  "service": "event-log-svc",
  "version": "1.0.0",
  "timestamp": "2025-09-29T10:30:00Z"
}
```

#### GET /health/ready
Readiness probe - checks database connectivity and dependencies.

**Response**: 200 OK / 503 Service Unavailable
```json
{
  "status": "ready",
  "checks": {
    "database": "healthy",
    "service_bus": "healthy"
  },
  "timestamp": "2025-09-29T10:30:00Z"
}
```

#### GET /health/live  
Liveness probe - basic service availability.

**Response**: 200 OK / 503 Service Unavailable
```json
{
  "status": "alive",
  "uptime_seconds": 86400,
  "timestamp": "2025-09-29T10:30:00Z"
}
```

### Event Endpoints

#### GET /events
Retrieve event logs with filtering and pagination.

**Query Parameters**:
- `user_id` (string, optional): Filter by user UUID
- `service` (string, optional): Filter by service name  
- `event_type` (string, optional): Filter by event type
- `from_date` (string, optional): Start date (ISO 8601 format)
- `to_date` (string, optional): End date (ISO 8601 format)
- `limit` (integer, optional): Results per page (1-1000, default: 100)
- `cursor` (string, optional): Pagination cursor
- `sort` (string, optional): Sort order (`created_at:desc` or `created_at:asc`, default: `created_at:desc`)
- `correlation_id` (string, optional): Filter by correlation ID

**Example Request**:
```bash
GET /events?user_id=123e4567-e89b-12d3-a456-426614174000&service=identity-svc&limit=50&from_date=2025-09-01T00:00:00Z
```

**Response**: 200 OK
```json
{
  "success": true,
  "data": [
    {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "user_id": "123e4567-e89b-12d3-a456-426614174000",
      "tenant_id": "987fcdeb-51d2-43f8-b123-123456789abc", 
      "service": "identity-svc",
      "event_type": "user.login",
      "event_data": {
        "login_method": "password",
        "success": true,
        "ip_address": "192.168.1.100"
      },
      "correlation_id": "cor-123e4567-e89b-12d3-a456-426614174000",
      "session_id": "sess_abc123def456",
      "ip_address": "192.168.1.100",
      "user_agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      "occurred_at": "2025-09-29T10:15:30Z",
      "created_at": "2025-09-29T10:15:31Z",
      "created_by": "identity-svc"
    }
  ],
  "pagination": {
    "limit": 50,
    "has_more": true,
    "next_cursor": "eyJjcmVhdGVkX2F0IjoiMjAyNS0wOS0yOVQxMDoxNTozMVoiLCJpZCI6IjU1MGU4NDAwLWUyOWItNDFkNC1hNzE2LTQ0NjY1NTQ0MDAwMCJ9",
    "total_count": 1247
  },
  "meta": {
    "timestamp": "2025-09-29T10:30:00Z",
    "correlation_id": "api-123e4567-e89b-12d3-a456-426614174000"
  }
}
```

**Error Responses**:
- `400 Bad Request`: Invalid query parameters
- `401 Unauthorized`: Missing or invalid JWT token  
- `403 Forbidden`: Insufficient permissions
- `429 Too Many Requests`: Rate limit exceeded

#### GET /events/{id}
Retrieve a specific event by ID.

**Path Parameters**:
- `id` (string, required): Event UUID

**Example Request**:
```bash
GET /events/550e8400-e29b-41d4-a716-446655440000
```

**Response**: 200 OK
```json
{
  "success": true,
  "data": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "user_id": "123e4567-e89b-12d3-a456-426614174000",
    "tenant_id": "987fcdeb-51d2-43f8-b123-123456789abc",
    "service": "identity-svc", 
    "event_type": "user.login",
    "event_data": {
      "login_method": "password",
      "success": true,
      "ip_address": "192.168.1.100"
    },
    "correlation_id": "cor-123e4567-e89b-12d3-a456-426614174000",
    "session_id": "sess_abc123def456",
    "ip_address": "192.168.1.100",
    "user_agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
    "occurred_at": "2025-09-29T10:15:30Z",
    "created_at": "2025-09-29T10:15:31Z",
    "created_by": "identity-svc"
  },
  "meta": {
    "timestamp": "2025-09-29T10:30:00Z",
    "correlation_id": "api-123e4567-e89b-12d3-a456-426614174000"
  }
}
```

**Error Responses**:
- `404 Not Found`: Event not found or access denied
- `401 Unauthorized`: Missing or invalid JWT token
- `403 Forbidden`: Insufficient permissions

#### GET /events/aggregate
Get aggregated event statistics and trends.

**Query Parameters**:
- `aggregation_type` (string, required): Type of aggregation (`daily_counts`, `hourly_counts`, `service_summary`, `event_type_summary`)
- `service` (string, optional): Filter by service name
- `event_type` (string, optional): Filter by event type  
- `from_date` (string, required): Start date (ISO 8601)
- `to_date` (string, required): End date (ISO 8601)
- `group_by` (string, optional): Additional grouping (`service`, `event_type`, `user_id`)

**Example Request**:
```bash
GET /events/aggregate?aggregation_type=daily_counts&from_date=2025-09-01T00:00:00Z&to_date=2025-09-30T23:59:59Z
```

**Response**: 200 OK
```json
{
  "success": true,
  "data": {
    "aggregation_type": "daily_counts",
    "period": {
      "from": "2025-09-01T00:00:00Z",
      "to": "2025-09-30T23:59:59Z"
    },
    "results": [
      {
        "date": "2025-09-01",
        "total_events": 15420,
        "breakdown": {
          "identity-svc": 8200,
          "commercial-svc": 4120, 
          "incident-svc": 3100
        }
      },
      {
        "date": "2025-09-02", 
        "total_events": 18350,
        "breakdown": {
          "identity-svc": 9100,
          "commercial-svc": 5250,
          "incident-svc": 4000
        }
      }
    ],
    "summary": {
      "total_events": 445630,
      "average_per_day": 14854,
      "peak_day": "2025-09-15",
      "peak_events": 23100
    }
  },
  "meta": {
    "timestamp": "2025-09-29T10:30:00Z",
    "correlation_id": "api-123e4567-e89b-12d3-a456-426614174000"
  }
}
```

**Error Responses**:
- `400 Bad Request`: Invalid aggregation parameters
- `401 Unauthorized`: Missing or invalid JWT token

## Azure Service Bus Message Schema

### Topic: `eventlog.createLogRequest`

**Message Properties**:
- `ContentType`: `application/json`
- `CorrelationId`: UUID for request tracing
- `MessageId`: Unique message identifier

**Message Body**:
```json
{
  "user_id": "123e4567-e89b-12d3-a456-426614174000",
  "tenant_id": "987fcdeb-51d2-43f8-b123-123456789abc",
  "service": "identity-svc",
  "event_type": "user.password_reset",
  "event_data": {
    "reset_method": "email",
    "email_sent_to": "user@example.com",
    "expires_at": "2025-09-29T11:15:30Z"
  },
  "correlation_id": "cor-123e4567-e89b-12d3-a456-426614174000",
  "session_id": "sess_abc123def456", 
  "ip_address": "192.168.1.100",
  "user_agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
  "occurred_at": "2025-09-29T10:15:30Z"
}
```

**Required Fields**:
- `user_id`, `tenant_id`, `service`, `event_type`, `event_data`, `occurred_at`

**Optional Fields**:
- `correlation_id`, `session_id`, `ip_address`, `user_agent`

## Rate Limits

- **Per User**: 1000 requests per minute
- **Per Service**: 10000 requests per minute  
- **Burst Allowance**: 2x rate limit for 60 seconds

Rate limit headers included in responses:
```
X-RateLimit-Limit: 1000
X-RateLimit-Remaining: 847
X-RateLimit-Reset: 1640995200
```

## Error Codes

| Code | Description |
|------|-------------|
| `VALIDATION_ERROR` | Request validation failed |
| `UNAUTHORIZED` | Authentication required |
| `FORBIDDEN` | Insufficient permissions |
| `NOT_FOUND` | Resource not found |
| `RATE_LIMITED` | Rate limit exceeded |
| `INTERNAL_ERROR` | Internal server error |
| `SERVICE_UNAVAILABLE` | Service temporarily unavailable |
| `INVALID_DATE_RANGE` | Date range validation failed |
| `INVALID_CURSOR` | Pagination cursor invalid |
| `QUERY_TIMEOUT` | Query execution timeout |

## Data Types

### Event Log Object
```typescript
interface EventLog {
  id: string;                    // UUID
  user_id: string;               // UUID
  tenant_id: string;             // UUID  
  service: string;               // Service identifier
  event_type: string;            // Dot notation (service.action)
  event_data: Record<string, any>; // JSON object
  correlation_id?: string;       // UUID
  session_id?: string;           // Session identifier
  ip_address?: string;           // IPv4/IPv6 address
  user_agent?: string;           // User agent string
  occurred_at: string;           // ISO 8601 timestamp
  created_at: string;            // ISO 8601 timestamp  
  created_by: string;            // Service identifier
}
```

### Pagination Cursor
Cursors are base64-encoded JSON objects containing:
```json
{
  "created_at": "2025-09-29T10:15:31Z",
  "id": "550e8400-e29b-41d4-a716-446655440000"
}
```

## SDK Examples

### JavaScript/TypeScript
```typescript
import { EventLogClient } from '@intterra/event-log-client';

const client = new EventLogClient({
  baseUrl: 'https://event-log-svc.intterra.io',
  accessToken: 'your_jwt_token'
});

// Get events for a user
const events = await client.getEvents({
  user_id: '123e4567-e89b-12d3-a456-426614174000',
  from_date: '2025-09-01T00:00:00Z',
  limit: 100
});

// Get specific event
const event = await client.getEvent('550e8400-e29b-41d4-a716-446655440000');

// Get aggregated data
const aggregation = await client.getAggregation({
  aggregation_type: 'daily_counts',
  from_date: '2025-09-01T00:00:00Z',
  to_date: '2025-09-30T23:59:59Z'
});
```

### cURL Examples
```bash
# Get events
curl -X GET "https://event-log-svc.intterra.io/events?user_id=123e4567-e89b-12d3-a456-426614174000&limit=50" \
  -H "Authorization: Bearer your_jwt_token" \
  -H "Content-Type: application/json"

# Get specific event  
curl -X GET "https://event-log-svc.intterra.io/events/550e8400-e29b-41d4-a716-446655440000" \
  -H "Authorization: Bearer your_jwt_token"

# Health check
curl -X GET "https://event-log-svc.intterra.io/health"
```