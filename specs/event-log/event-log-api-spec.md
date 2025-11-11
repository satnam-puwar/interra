# Event Log Service API Specification

## Related Documents
- [Requirements Specification](./event-log-requirements.md)
- [Database Schema (dbdiagram.io)](./event-log-database-schema.dbml)
- [Implementation Guide](./event-log-implementation-guide.md)
- [PII Handling Strategy](./pii-handling-strategy.md)

## Base URL
```
Development: http://localhost:3003
Staging: https://event-log-svc-staging.intterra.io
Production: https://event-log-svc.intterra.io
```

## Authentication
All endpoints except health checkks require a valid JWT token in the Authorization header:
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
Retrieve event logs with filtering and pagination for a tenant.

**Headers**:
- `X-Tenant-Id` (string, optional): Tenant UUID to query. If not provided, uses authenticated user's tenant. Must be a tenant the user has access to.

**Authorization**: Requires `events:read` permission on `event-log` resources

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
X-Tenant-Id: 987fcdeb-51d2-43f8-b123-123456789abc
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
Retrieve a specific event by ID within a tenant.

**Path Parameters**:
- `id` (string, required): Event UUID

**Headers**:
- `X-Tenant-Id` (string, optional): Tenant UUID to query. If not provided, uses authenticated user's tenant.

**Authorization**: Requires `events:read` permission on specific event resource

**Example Request**:
```bash
GET /events/550e8400-e29b-41d4-a716-446655440000
X-Tenant-Id: 987fcdeb-51d2-43f8-b123-123456789abc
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
Get aggregated event statistics and trends for a tenant.

**Headers**:
- `X-Tenant-Id` (string, optional): Tenant UUID to query. If not provided, uses authenticated user's tenant.

**Authorization**: Requires `events:aggregate` permission on `event-log` resources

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
X-Tenant-Id: 987fcdeb-51d2-43f8-b123-123456789abc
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

### Event Type Management Endpoints

#### POST /event-types
Register a new event type for a tenant.

**Headers**:
- `X-Tenant-Id` (string, optional): Tenant UUID to create event type for. If not provided, uses authenticated user's tenant.

**Authorization**: Requires `event-types:create` permission on `event-type` resources

**Request Body**:
```json
{
  "service": "identity-svc",
  "event_type": "user.password_reset",
  "description": "User initiated password reset request",
  "schema_version": "1.0",
  "json_schema": {
    "type": "object",
    "properties": {
      "reset_method": {"type": "string", "enum": ["email", "sms"]},
      "email_sent_to": {"type": "string", "format": "email"},
      "expires_at": {"type": "string", "format": "date-time"}
    },
    "required": ["reset_method"]
  }
}
```

**Response**: 201 Created
```json
{
  "success": true,
  "data": {
    "id": "550e8400-e29b-41d4-a716-446655440001",
    "service": "identity-svc",
    "event_type": "user.password_reset",
    "description": "User initiated password reset request",
    "schema_version": "1.0",
    "json_schema": {...},
    "is_active": true,
    "created_at": "2025-09-29T10:30:00Z",
    "created_by": "api-user-123"
  },
  "meta": {
    "timestamp": "2025-09-29T10:30:00Z",
    "correlation_id": "api-123e4567-e89b-12d3-a456-426614174000"
  }
}
```

#### GET /event-types
Retrieve all event types for a tenant.

**Headers**:
- `X-Tenant-Id` (string, optional): Tenant UUID to query. If not provided, uses authenticated user's tenant.

**Authorization**: Requires `event-types:read` permission on `event-type` resources

**Query Parameters**:
- `service` (string, optional): Filter by service name
- `is_active` (boolean, optional): Filter by active status (default: true)
- `limit` (integer, optional): Results per page (1-100, default: 50)
- `cursor` (string, optional): Pagination cursor

**Response**: 200 OK
```json
{
  "success": true,
  "data": [
    {
      "id": "550e8400-e29b-41d4-a716-446655440001",
      "service": "identity-svc",
      "event_type": "user.password_reset",
      "description": "User initiated password reset request",
      "schema_version": "1.0",
      "is_active": true,
      "created_at": "2025-09-29T10:30:00Z"
    }
  ],
  "pagination": {
    "limit": 50,
    "has_more": false,
    "total_count": 1
  }
}
```

#### PUT /event-types/{id}
Update an existing event type.

**Path Parameters**:
- `id` (string, required): Event type UUID

**Headers**:
- `X-Tenant-Id` (string, optional): Tenant UUID that owns the event type. If not provided, uses authenticated user's tenant.

**Authorization**: Requires `event-types:update` permission on specific event type resource

**Request Body**: Same as POST but all fields optional except description

**Response**: 200 OK (same structure as POST response)

#### DELETE /event-types/{id}
Deactivate an event type (soft delete).

**Path Parameters**:
- `id` (string, required): Event type UUID

**Headers**:
- `X-Tenant-Id` (string, optional): Tenant UUID that owns the event type. If not provided, uses authenticated user's tenant.

**Authorization**: Requires `event-types:delete` permission on specific event type resource

**Response**: 204 No Content

**Error Responses**:
- `400 Bad Request`: Validation errors or event type in use
- `401 Unauthorized`: Missing or invalid JWT token
- `403 Forbidden`: Insufficient permissions
- `404 Not Found`: Event type not found
- `409 Conflict`: Event type cannot be deleted (events exist with this type)

## PII Management Endpoints

### Enhanced Event Retrieval with PII Control

#### GET /events/{id}?pii_level=masked|partial|decrypted
Retrieve a specific event with configurable PII handling.

**Path Parameters**:
- `id` (string, required): Event UUID

**Query Parameters**:
- `pii_level` (string, optional): Level of PII data to include
  - `masked` (default): Apply masking to all PII fields
  - `partial`: Decrypt fields based on user permissions
  - `decrypted`: Decrypt all PII fields (requires elevated permissions)
- `pii_justification` (string, required for `decrypted`): Business justification for accessing PII

**Headers**:
- `X-Tenant-Id` (string, optional): Tenant UUID
- `X-Request-Reason` (string, recommended): Additional context for audit trail

**Authorization**: 
- `events:read` for basic access
- `pii:decrypt` for partial/decrypted levels

**Response**: 200 OK
```json
{
  "success": true,
  "data": {
    "id": "event-uuid",
    "user_id": "user-uuid",
    "tenant_id": "tenant-uuid",
    "service": "identity-svc",
    "event_type": "user.login",
    "event_data": {
      "email": "user****@example.com",  // Masked based on pii_level
      "ip_address": "[ANONYMIZED]",
      "login_method": "password"
    },
    "pii_classification": [
      {
        "field": "email",
        "level": "direct",
        "category": "contact_info",
        "masked": true
      }
    ],
    "created_at": "2025-09-29T10:15:30Z",
    "occurred_at": "2025-09-29T10:15:00Z"
  },
  "meta": {
    "pii_access_logged": true,
    "encryption_metadata": {
      "fields_processed": ["email", "ip_address"],
      "key_version": "v1.2.3"
    }
  }
}
```

### GDPR/CCPA Compliance Endpoints

#### POST /pii/erasure-request
Process a data subject erasure request (GDPR Article 17).

**Headers**:
- `X-Tenant-Id` (string, optional): Tenant UUID

**Authorization**: Requires `pii:erase` permission

**Request Body**:
```json
{
  "subject_id": "user-uuid",
  "legal_basis": "withdrawal_of_consent",
  "pii_fields": ["email", "phone", "ip_address"],  // Optional: specific fields
  "reason": "User requested account deletion",
  "contact_method": "email",
  "contact_details": "dpo@company.com"
}
```

**Response**: 202 Accepted
```json
{
  "success": true,
  "data": {
    "request_id": "erasure-req-uuid",
    "status": "processing",
    "estimated_completion": "2025-09-30T10:15:30Z",
    "affected_events_count": 1247
  }
}
```

#### POST /pii/data-export
Export personal data for data portability (GDPR Article 20).

**Headers**:
- `X-Tenant-Id` (string, optional): Tenant UUID

**Authorization**: Requires `pii:export` permission

**Request Body**:
```json
{
  "subject_id": "user-uuid",
  "format": "json",  // json, csv, xml
  "date_range": {
    "from": "2024-01-01T00:00:00Z",
    "to": "2025-09-29T23:59:59Z"
  },
  "include_deleted": false,
  "encryption_required": true
}
```

**Response**: 200 OK
```json
{
  "success": true,
  "data": {
    "export_id": "export-uuid",
    "download_url": "https://secure-download.intterra.io/exports/...",
    "expires_at": "2025-10-06T10:15:30Z",
    "file_size": 2048576,
    "record_count": 1247,
    "format": "json"
  }
}
```

#### GET /pii/audit-log
Retrieve PII access audit trail.

**Query Parameters**:
- `principal_id` (string, optional): Filter by accessing user
- `event_id` (string, optional): Filter by specific event
- `access_type` (string, optional): Filter by access type (read, decrypt, export, erase)
- `from_date` (string, optional): Start date (ISO format)
- `to_date` (string, optional): End date (ISO format)
- `limit` (number, optional): Results per page (default: 100, max: 1000)
- `cursor` (string, optional): Pagination cursor

**Headers**:
- `X-Tenant-Id` (string, optional): Tenant UUID

**Authorization**: Requires `pii:audit` permission

**Response**: 200 OK
```json
{
  "success": true,
  "data": [
    {
      "id": "audit-log-uuid",
      "event_id": "event-uuid",
      "principal_id": "user-uuid",
      "tenant_id": "tenant-uuid",
      "access_type": "decrypt",
      "pii_fields": ["email", "phone"],
      "access_reason": "fraud_investigation",
      "accessed_at": "2025-09-29T10:15:30Z",
      "ip_address": "192.168.1.100",
      "user_agent": "Mozilla/5.0...",
      "risk_score": 0.2
    }
  ],
  "meta": {
    "total_count": 15,
    "has_more": true,
    "next_cursor": "cursor-value"
  }
}
```

#### PUT /pii/retention-policy
Configure PII-specific retention policies.

**Headers**:
- `X-Tenant-Id` (string, optional): Tenant UUID

**Authorization**: Requires `pii:configure` permission

**Request Body**:
```json
{
  "policies": [
    {
      "pii_category": "direct_identifiers",
      "retention_days": 365,
      "legal_basis": "legitimate_interest",
      "auto_delete": true,
      "notification_days": 30
    },
    {
      "pii_category": "sensitive_personal_data",
      "retention_days": 180,
      "legal_basis": "consent",
      "auto_delete": true,
      "notification_days": 14
    }
  ]
}
```

**Response**: 200 OK
```json
{
  "success": true,
  "data": {
    "policies_updated": 2,
    "effective_date": "2025-09-30T00:00:00Z",
    "audit_trail_id": "audit-uuid"
  }
}
```

#### GET /pii/classification
Retrieve PII classification rules and status.

**Query Parameters**:
- `event_type` (string, optional): Filter by event type
- `service` (string, optional): Filter by service
- `active_only` (boolean, optional): Only active classification rules

**Headers**:
- `X-Tenant-Id` (string, optional): Tenant UUID

**Authorization**: Requires `pii:read` permission

**Response**: 200 OK
```json
{
  "success": true,
  "data": {
    "classification_rules": [
      {
        "id": "rule-uuid",
        "field_pattern": "email|e-mail|email_address",
        "pii_category": "direct_identifier",
        "classification_level": "direct",
        "masking_strategy": "tokenize",
        "confidence_threshold": 0.95,
        "auto_encrypt": true,
        "created_at": "2025-09-29T10:15:30Z"
      }
    ],
    "classification_stats": {
      "events_classified_today": 1247,
      "pii_fields_detected": 156,
      "encryption_success_rate": 0.999
    }
  }
}
```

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
| `PII_DECRYPTION_FAILED` | Failed to decrypt PII field |
| `PII_JUSTIFICATION_REQUIRED` | Business justification required for PII access |
| `PII_EXPORT_FAILED` | Personal data export failed |
| `PII_ERASURE_FAILED` | Data erasure request failed |
| `PII_CLASSIFICATION_FAILED` | PII classification failed |
| `RETENTION_POLICY_VIOLATION` | Operation violates data retention policy |
| `ENCRYPTION_KEY_UNAVAILABLE` | Azure Key Vault key not accessible |
| `COMPLIANCE_VIOLATION` | Operation violates GDPR/CCPA requirements |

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
  // PII-related fields
  pii_classification?: PIIClassification[];
  encryption_metadata?: EncryptionMetadata;
  data_retention_policy_id?: string;
}
```

### PII Classification Object
```typescript
interface PIIClassification {
  field: string;                 // Field name in event_data
  level: 'direct' | 'quasi' | 'sensitive'; // PII classification level
  category: string;              // Specific PII category
  masking_strategy: 'hash' | 'tokenize' | 'redact' | 'anonymize';
  confidence: number;            // Classification confidence (0-1)
  auto_encrypted: boolean;       // Whether field was automatically encrypted
}
```

### Encryption Metadata Object
```typescript
interface EncryptionMetadata {
  encrypted_fields: string[];    // List of encrypted field names
  key_version: string;           // Azure Key Vault key version
  algorithm: 'A256GCM';          // Encryption algorithm used
  tenant_id: string;             // Tenant owning the encryption key
  encrypted_at: string;          // ISO 8601 timestamp
}
```

### PII Access Log Object
```typescript
interface PIIAccessLog {
  id: string;                    // UUID
  event_id: string;              // UUID of accessed event
  principal_id: string;          // UUID of accessing user
  tenant_id: string;             // UUID of tenant context
  access_type: 'read' | 'decrypt' | 'export' | 'erase';
  pii_fields: string[];          // List of accessed PII fields
  access_reason?: string;        // Business justification
  accessed_at: string;           // ISO 8601 timestamp
  ip_address?: string;           // IP address of accessor
  user_agent?: string;           // User agent of accessor
  risk_score: number;            // Breach risk score (0-1)
}
```

### Erasure Request Object
```typescript
interface ErasureRequest {
  id: string;                    // UUID
  subject_id: string;            // UUID of data subject
  tenant_id: string;             // UUID of tenant
  requested_by: string;          // UUID of requesting user
  legal_basis: string;           // Legal basis for erasure
  pii_fields?: string[];         // Specific fields to erase (optional)
  status: 'pending' | 'processing' | 'completed' | 'failed';
  reason?: string;               // Additional reason text
  created_at: string;            // ISO 8601 timestamp
  completed_at?: string;         // ISO 8601 timestamp
  affected_events: string[];     // UUIDs of affected events
  contact_method?: string;       // How to contact data subject
  contact_details?: string;      // Contact information
}
```

### Data Export Object
```typescript
interface DataExport {
  id: string;                    // UUID
  subject_id: string;            // UUID of data subject
  tenant_id: string;             // UUID of tenant
  requested_by: string;          // UUID of requesting user
  format: 'json' | 'csv' | 'xml'; // Export format
  download_url: string;          // Secure download URL
  expires_at: string;            // ISO 8601 timestamp
  file_size: number;             // File size in bytes
  record_count: number;          // Number of records exported
  encryption_required: boolean;  // Whether export is encrypted
  created_at: string;            // ISO 8601 timestamp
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

## PII Management Examples

### Enhanced Event Retrieval with PII Control
```bash
# Get event with masked PII (default)
curl -X GET "https://event-log-svc.intterra.io/events/550e8400-e29b-41d4-a716-446655440000" \
  -H "Authorization: Bearer your_jwt_token" \
  -H "X-Tenant-Id: 987fcdeb-51d2-43f8-b123-123456789abc"

# Get event with decrypted PII (requires elevated permissions)
curl -X GET "https://event-log-svc.intterra.io/events/550e8400-e29b-41d4-a716-446655440000?pii_level=decrypted&pii_justification=fraud_investigation" \
  -H "Authorization: Bearer your_jwt_token" \
  -H "X-Tenant-Id: 987fcdeb-51d2-43f8-b123-123456789abc" \
  -H "X-Request-Reason: Investigating suspicious login activity"
```

### GDPR Compliance Operations
```bash
# Process data erasure request (GDPR Article 17)
curl -X POST "https://event-log-svc.intterra.io/pii/erasure-request" \
  -H "Authorization: Bearer your_jwt_token" \
  -H "X-Tenant-Id: 987fcdeb-51d2-43f8-b123-123456789abc" \
  -H "Content-Type: application/json" \
  -d '{
    "subject_id": "user-550e8400-e29b-41d4-a716-446655440000",
    "legal_basis": "withdrawal_of_consent",
    "reason": "User requested account deletion",
    "contact_method": "email",
    "contact_details": "user@example.com"
  }'

# Export personal data (GDPR Article 20)
curl -X POST "https://event-log-svc.intterra.io/pii/data-export" \
  -H "Authorization: Bearer your_jwt_token" \
  -H "X-Tenant-Id: 987fcdeb-51d2-43f8-b123-123456789abc" \
  -H "Content-Type: application/json" \
  -d '{
    "subject_id": "user-550e8400-e29b-41d4-a716-446655440000",
    "format": "json",
    "date_range": {
      "from": "2024-01-01T00:00:00Z",
      "to": "2025-09-29T23:59:59Z"
    },
    "encryption_required": true
  }'

# Get PII access audit log
curl -X GET "https://event-log-svc.intterra.io/pii/audit-log?principal_id=admin-user-id&limit=50" \
  -H "Authorization: Bearer your_jwt_token" \
  -H "X-Tenant-Id: 987fcdeb-51d2-43f8-b123-123456789abc"

# Configure PII retention policy
curl -X PUT "https://event-log-svc.intterra.io/pii/retention-policy" \
  -H "Authorization: Bearer your_jwt_token" \
  -H "X-Tenant-Id: 987fcdeb-51d2-43f8-b123-123456789abc" \
  -H "Content-Type: application/json" \
  -d '{
    "policies": [
      {
        "pii_category": "direct_identifiers",
        "retention_days": 365,
        "legal_basis": "legitimate_interest",
        "auto_delete": true,
        "notification_days": 30
      }
    ]
  }'
```

## SDK Examples

### JavaScript/TypeScript
```typescript
import { EventLogClient } from '@intterra/event-log-client';

const client = new EventLogClient({
  baseUrl: 'https://event-log-svc.intterra.io',
  accessToken: 'your_jwt_token'
});

// Get events for user's default tenant
const events = await client.getEvents({
  user_id: '123e4567-e89b-12d3-a456-426614174000',
  from_date: '2025-09-01T00:00:00Z',
  limit: 100
});

// Get events for specific tenant
const eventsForTenant = await client.getEvents({
  user_id: '123e4567-e89b-12d3-a456-426614174000',
  from_date: '2025-09-01T00:00:00Z',
  limit: 100
}, {
  tenantId: '987fcdeb-51d2-43f8-b123-123456789abc'
});

// Get specific event (uses default tenant)
const event = await client.getEvent('550e8400-e29b-41d4-a716-446655440000');

// Get specific event for different tenant
const eventForTenant = await client.getEvent(
  '550e8400-e29b-41d4-a716-446655440000',
  { tenantId: '987fcdeb-51d2-43f8-b123-123456789abc' }
);

// Get aggregated data
const aggregation = await client.getAggregation({
  aggregation_type: 'daily_counts',
  from_date: '2025-09-01T00:00:00Z',
  to_date: '2025-09-30T23:59:59Z'
});

// Register event type for specific tenant
const eventType = await client.createEventType({
  service: 'identity-svc',
  event_type: 'user.login',
  description: 'User login event',
  schema_version: '1.0'
}, {
  tenantId: '987fcdeb-51d2-43f8-b123-123456789abc'
});
```

### cURL Examples
```bash
# Get events for specific tenant (using header)
curl -X GET "https://event-log-svc.intterra.io/events?user_id=123e4567-e89b-12d3-a456-426614174000&limit=50" \
  -H "Authorization: Bearer your_jwt_token" \
  -H "X-Tenant-Id: 987fcdeb-51d2-43f8-b123-123456789abc" \
  -H "Content-Type: application/json"

# Get events for user's default tenant (no header)
curl -X GET "https://event-log-svc.intterra.io/events?limit=50" \
  -H "Authorization: Bearer your_jwt_token" \
  -H "Content-Type: application/json"

# Get specific event  
curl -X GET "https://event-log-svc.intterra.io/events/550e8400-e29b-41d4-a716-446655440000" \
  -H "Authorization: Bearer your_jwt_token" \
  -H "X-Tenant-Id: 987fcdeb-51d2-43f8-b123-123456789abc"

# Register event type
curl -X POST "https://event-log-svc.intterra.io/event-types" \
  -H "Authorization: Bearer your_jwt_token" \
  -H "X-Tenant-Id: 987fcdeb-51d2-43f8-b123-123456789abc" \
  -H "Content-Type: application/json" \
  -d '{
    "service": "identity-svc",
    "event_type": "user.login",
    "description": "User login event",
    "schema_version": "1.0"
  }'

# Get event types for user's default tenant
curl -X GET "https://event-log-svc.intterra.io/event-types?service=identity-svc" \
  -H "Authorization: Bearer your_jwt_token"

# Health check
curl -X GET "https://event-log-svc.intterra.io/health"
```