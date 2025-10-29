# Attachment Service API Specification

## Related Documents
- [Requirements Specification](./attachment-service-requirements.md)
- [Database Schema (dbdiagram.io)](./attachment-service-database-schema.dbml)
- [Implementation Guide](./attachment-service-implementation-guide.md)

## Base URL
```
Development: http://localhost:3004
Staging: https://attachment-svc-staging.intterra.io
Production: https://attachment-svc.intterra.io
```

## Authentication
All endpoints except health checks require a valid JWT token in the Authorization header:
```
Authorization: Bearer <jwt_token>
```

## Standard Response Format

## Domain Entity Pattern

All API models representing domain entities (such as Attachment and AttachmentLink) are implemented as classes extending a generic `Entity<T>` base class. This ensures consistent identity, equality, and versioning in all returned objects.

## File Validation

Attachments are validated for both MIME type and file extension during upload. Allowed types and extensions are configurable via environment variables:

- `ALLOWED_FILE_TYPES`: Comma-separated list of allowed MIME types (e.g. `application/pdf,image/jpeg,image/png`)
- `ALLOWED_FILE_EXTENSIONS`: Comma-separated list of allowed file extensions (e.g. `pdf,jpg,png`)

If either the file's MIME type or extension is not allowed, the upload is rejected with a `415 Unsupported Media Type` error.


### Success Response
```json
{
  "success": true,
  "data": <response_data>,
  "meta": {
    "timestamp": "2025-10-20T10:30:00Z",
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
    "timestamp": "2025-10-20T10:30:00Z", 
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
    "total_count": 250
  },
  "meta": {
    "timestamp": "2025-10-20T10:30:00Z",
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
  "service": "attachment-svc",
  "version": "1.0.0",
  "timestamp": "2025-10-20T10:30:00Z"
}
```

#### GET /health/ready
Readiness probe - checks database connectivity and Azure Blob Storage.

**Response**: 200 OK / 503 Service Unavailable
```json
{
  "status": "ready",
  "checks": {
    "database": "healthy",
    "blob_storage": "healthy"
  },
  "timestamp": "2025-10-20T10:30:00Z"
}
```

#### GET /health/live  
Liveness probe - basic service availability.

**Response**: 200 OK / 503 Service Unavailable
```json
{
  "status": "alive",
  "uptime_seconds": 86400,
  "timestamp": "2025-10-20T10:30:00Z"
}
```

### Attachment Management Endpoints

#### GET /entities/{type}/{id}/attachments
Retrieve all attachments linked to a specific entity.

**Path Parameters:**
- `type` (string, required): Entity type (e.g., IncidentReport)
- `id` (string, required): Entity UUID

**Headers:**
- `X-Tenant-Id` (string, optional): Tenant UUID. If not provided, uses authenticated user's tenant.

**Authorization:** Requires `attachment-links:read` permission on the entity resource

**Response:** 200 OK
```json
{
  "success": true,
  "data": [
    {
      "attachment": {
        "id": "...",
        "file_name": "...",
        "file_size": 12345,
        "content_type": "application/pdf",
        "storage_uri": "...",
        "created_at": "...",
        "created_by": "..."
      },
      "link": {
        "id": "...",
        "entity_type": "IncidentReport",
        "entity_id": "...",
        "created_at": "...",
        "created_by": "..."
      },
      "download": {
        "url": "https://.../download?...",
        "expires_at": "2025-10-20T11:30:00Z"
      }
    }
  ],
  "pagination": {
    "limit": 100,
    "has_more": false,
    "next_cursor": null
  },
  "meta": {
    "timestamp": "2025-10-27T10:30:00Z",
    "correlation_id": "uuid"
  }
}
```

**Download Options:**
- Each attachment includes a `download` object with a time-limited URL and expiry timestamp.
- The default expiry is configurable via `DEFAULT_DOWNLOAD_URL_EXPIRY` (default: 3600 seconds).
- Clients may request a custom expiry using the query parameter `expires_in` (min: 60, max: 86400 seconds).

#### POST /attachments
Create a new attachment with file upload.

**Headers**:
- `X-Tenant-Id` (string, optional): Tenant UUID. If not provided, uses authenticated user's tenant.
- `Content-Type`: `multipart/form-data`

**Authorization**: Requires `attachments:create` permission on `attachment` resources

**Form Data**:
- `file` (file, required): The file to upload
- `file_description` (string, optional): Description of the file
- `entity_type` (string, optional): Entity type to link to (if linking immediately)
- `entity_id` (string, optional): Entity ID to link to (if linking immediately)
- `link_metadata` (string, optional): JSON string of metadata for the link

**Example Request**:
```bash
POST /attachments
Content-Type: multipart/form-data
X-Tenant-Id: 987fcdeb-51d2-43f8-b123-123456789abc

--boundary
Content-Disposition: form-data; name="file"; filename="report.pdf"
Content-Type: application/pdf

[binary file data]
--boundary
Content-Disposition: form-data; name="file_description"

Incident Report Documentation
--boundary
Content-Disposition: form-data; name="entity_type"

IncidentReport
--boundary
Content-Disposition: form-data; name="entity_id"

550e8400-e29b-41d4-a716-446655440000
--boundary--
```

**Response**: 201 Created
```json
{
  "success": true,
  "data": {
    "attachment": {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "tenant_id": "987fcdeb-51d2-43f8-b123-123456789abc",
      "file_name": "report.pdf",
      "file_description": "Incident Report Documentation",
      "file_size": 2048576,
      "file_hash": "sha256:a665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3",
      "content_type": "application/pdf",
      "storage_uri": "https://attachments.blob.core.windows.net/attachments/987fcdeb-51d2-43f8-b123-123456789abc/550e8400-e29b-41d4-a716-446655440000/report.pdf",
      "created_at": "2025-10-20T10:30:00Z",
      "created_by": "123e4567-e89b-12d3-a456-426614174000",
      "modified_at": "2025-10-20T10:30:00Z",
      "modified_by": "123e4567-e89b-12d3-a456-426614174000",
      "version": 1,
      "deleted": false
    },
    "link": {
      "id": "550e8400-e29b-41d4-a716-446655440001",
      "tenant_id": "987fcdeb-51d2-43f8-b123-123456789abc",
      "attachment_id": "550e8400-e29b-41d4-a716-446655440000",
      "entity_type": "IncidentReport",
      "entity_id": "550e8400-e29b-41d4-a716-446655440000",
      "metadata": {},
      "created_at": "2025-10-20T10:30:00Z",
      "created_by": "123e4567-e89b-12d3-a456-426614174000"
    }
  },
  "meta": {
    "timestamp": "2025-10-20T10:30:00Z",
    "correlation_id": "api-123e4567-e89b-12d3-a456-426614174000"
  }
}
```

**Error Responses**:
- `400 Bad Request`: Invalid file or missing required fields
- `401 Unauthorized`: Missing or invalid JWT token  
- `403 Forbidden`: Insufficient permissions
- `413 Payload Too Large`: File size exceeds limit
- `415 Unsupported Media Type`: File type not allowed
- `429 Too Many Requests`: Rate limit exceeded

#### GET /attachments/{id}
Retrieve attachment metadata by ID.

**Path Parameters**:
- `id` (string, required): Attachment UUID

**Headers**:
- `X-Tenant-Id` (string, optional): Tenant UUID. If not provided, uses authenticated user's tenant.

**Authorization**: Requires `attachments:read` permission on specific attachment resource

**Example Request**:
```bash
GET /attachments/550e8400-e29b-41d4-a716-446655440000
X-Tenant-Id: 987fcdeb-51d2-43f8-b123-123456789abc
```

**Response**: 200 OK
```json
{
  "success": true,
  "data": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "tenant_id": "987fcdeb-51d2-43f8-b123-123456789abc",
    "file_name": "report.pdf",
    "file_description": "Incident Report Documentation",
    "file_size": 2048576,
    "file_hash": "sha256:a665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3",
    "content_type": "application/pdf",
    "created_at": "2025-10-20T10:30:00Z",
    "created_by": "123e4567-e89b-12d3-a456-426614174000",
    "modified_at": "2025-10-20T10:30:00Z",
    "modified_by": "123e4567-e89b-12d3-a456-426614174000",
    "version": 1,
    "deleted": false,
    "links": [
      {
        "id": "550e8400-e29b-41d4-a716-446655440001",
        "entity_type": "IncidentReport",
        "entity_id": "550e8400-e29b-41d4-a716-446655440000",
        "metadata": {}
      }
    ]
  },
  "meta": {
    "timestamp": "2025-10-20T10:30:00Z",
    "correlation_id": "api-123e4567-e89b-12d3-a456-426614174000"
  }
}
```

**Error Responses**:
- `404 Not Found`: Attachment not found or access denied
- `401 Unauthorized`: Missing or invalid JWT token
- `403 Forbidden`: Insufficient permissions

#### GET /attachments/{id}/download
Get secure download URL for attachment.

**Path Parameters**:
- `id` (string, required): Attachment UUID

**Query Parameters**:
- `expires_in` (integer, optional): URL expiry time in seconds (default: 3600, max: 86400)
- `content_disposition` (string, optional): Content disposition type - either `inline` (display in browser) or `attachment` (download file). Default: `attachment`

**Headers**:
- `X-Tenant-Id` (string, optional): Tenant UUID. If not provided, uses authenticated user's tenant.

**Authorization**: Requires `attachments:read` permission on specific attachment resource

**Example Request** (Download):
```bash
GET /attachments/550e8400-e29b-41d4-a716-446655440000/download?expires_in=7200&content_disposition=attachment
X-Tenant-Id: 987fcdeb-51d2-43f8-b123-123456789abc
```

**Example Request** (View in browser):
```bash
GET /attachments/550e8400-e29b-41d4-a716-446655440000/download?expires_in=7200&content_disposition=inline
X-Tenant-Id: 987fcdeb-51d2-43f8-b123-123456789abc
```

**Response**: 200 OK
```json
{
  "success": true,
  "data": {
    "download_url": "https://attachments.blob.core.windows.net/attachments/987fcdeb-51d2-43f8-b123-123456789abc/550e8400-e29b-41d4-a716-446655440000/report.pdf?sv=2021-06-08&se=2025-10-20T12%3A30%3A00Z&sr=b&sp=r&sig=signature",
    "expires_at": "2025-10-20T12:30:00Z",
    "file_name": "report.pdf",
    "file_size": 2048576,
    "content_type": "application/pdf"
  },
  "meta": {
    "timestamp": "2025-10-20T10:30:00Z",
    "correlation_id": "api-123e4567-e89b-12d3-a456-426614174000"
  }
}
```

#### DELETE /attachments/{id}
Delete an attachment and its file from storage.

**Path Parameters**:
- `id` (string, required): Attachment UUID

**Headers**:
- `X-Tenant-Id` (string, optional): Tenant UUID. If not provided, uses authenticated user's tenant.

**Authorization**: Requires `attachments:delete` permission on specific attachment resource

**Example Request**:
```bash
DELETE /attachments/550e8400-e29b-41d4-a716-446655440000
X-Tenant-Id: 987fcdeb-51d2-43f8-b123-123456789abc
```

**Response**: 204 No Content

**Error Responses**:
- `404 Not Found`: Attachment not found
- `401 Unauthorized`: Missing or invalid JWT token
- `403 Forbidden`: Insufficient permissions

### Entity-Attachment Link Endpoints

#### POST /attachments/{id}/links
Create a link between an attachment and an entity.

**Path Parameters**:
- `id` (string, required): Attachment UUID

**Headers**:
- `X-Tenant-Id` (string, optional): Tenant UUID. If not provided, uses authenticated user's tenant.

**Authorization**: Requires `attachment-links:create` permission

**Request Body**:
```json
{
  "entity_type": "IncidentReport",
  "entity_id": "550e8400-e29b-41d4-a716-446655440000",
  "metadata": {
    "attachment_category": "evidence",
    "priority": "high"
  }
}
```

**Response**: 201 Created
```json
{
  "success": true,
  "data": {
    "id": "550e8400-e29b-41d4-a716-446655440002",
    "tenant_id": "987fcdeb-51d2-43f8-b123-123456789abc",
    "attachment_id": "550e8400-e29b-41d4-a716-446655440000",
    "entity_type": "IncidentReport",
    "entity_id": "550e8400-e29b-41d4-a716-446655440000",
    "metadata": {
      "attachment_category": "evidence",
      "priority": "high"
    },
    "created_at": "2025-10-20T10:30:00Z",
    "created_by": "123e4567-e89b-12d3-a456-426614174000",
    "modified_at": "2025-10-20T10:30:00Z",
    "modified_by": "123e4567-e89b-12d3-a456-426614174000",
    "version": 1,
    "deleted": false
  },
  "meta": {
    "timestamp": "2025-10-20T10:30:00Z",
    "correlation_id": "api-123e4567-e89b-12d3-a456-426614174000"
  }
}
```

#### GET /attachments/{id}/links
Get all entity links for a specific attachment.

**Path Parameters**:
- `id` (string, required): Attachment UUID

**Headers**:
- `X-Tenant-Id` (string, optional): Tenant UUID. If not provided, uses authenticated user's tenant.

**Authorization**: Requires `attachment-links:read` permission

**Example Request**:
```bash
GET /attachments/550e8400-e29b-41d4-a716-446655440000/links
X-Tenant-Id: 987fcdeb-51d2-43f8-b123-123456789abc
```

**Response**: 200 OK
```json
{
  "success": true,
  "data": {
    "links": [
      {
        "id": "550e8400-e29b-41d4-a716-446655440002",
        "tenant_id": "987fcdeb-51d2-43f8-b123-123456789abc",
        "attachment_id": "550e8400-e29b-41d4-a716-446655440000",
        "entity_type": "IncidentReport",
        "entity_id": "550e8400-e29b-41d4-a716-446655440000",
        "metadata": {
          "attachment_category": "evidence",
          "priority": "high"
        },
        "created_at": "2025-10-20T10:30:00Z",
        "created_by": "123e4567-e89b-12d3-a456-426614174000"
      }
    ]
  },
  "meta": {
    "timestamp": "2025-10-20T10:30:00Z",
    "correlation_id": "api-123e4567-e89b-12d3-a456-426614174000"
  }
}
```

**Error Responses**:
- `404 Not Found`: Attachment not found
- `401 Unauthorized`: Missing or invalid JWT token
- `403 Forbidden`: Insufficient permissions

#### GET /entities/{entity_type}/{entity_id}/attachments
Get all attachments linked to a specific entity.

**Path Parameters**:
- `entity_type` (string, required): Entity type (e.g., "IncidentReport")
- `entity_id` (string, required): Entity UUID

**Headers**:
- `X-Tenant-Id` (string, optional): Tenant UUID. If not provided, uses authenticated user's tenant.

**Query Parameters**:
- `content_type` (string, optional): Filter by file content type
- `include_deleted` (boolean, optional): Include soft deleted attachments (default: false)
- `limit` (integer, optional): Results per page (1-1000, default: 100)
- `cursor` (string, optional): Pagination cursor

**Authorization**: Requires `attachment-links:read` permission

**Example Request**:
```bash
GET /entities/IncidentReport/550e8400-e29b-41d4-a716-446655440000/attachments?content_type=application/pdf
X-Tenant-Id: 987fcdeb-51d2-43f8-b123-123456789abc
```

**Response**: 200 OK
```json
{
  "success": true,
  "data": [
    {
      "attachment": {
        "id": "550e8400-e29b-41d4-a716-446655440000",
        "file_name": "report.pdf",
        "file_description": "Incident Report Documentation",
        "file_size": 2048576,
        "content_type": "application/pdf",
        "created_at": "2025-10-20T10:30:00Z",
        "created_by": "123e4567-e89b-12d3-a456-426614174000"
      },
      "links": [
        {
          "id": "550e8400-e29b-41d4-a716-446655440001",
          "metadata": {
            "attachment_category": "evidence",
            "priority": "high"
          },
          "created_at": "2025-10-20T10:30:00Z"
        },
        {
          "id": "550e8400-e29b-41d4-a716-446655440002",
          "metadata": {
            "attachment_category": "photo",
            "priority": "medium"
          },
          "created_at": "2025-10-20T10:31:00Z"
        }
      ]
    }
  ],
  "pagination": {
    "limit": 100,
    "has_more": false,
    "total_count": 1
  },
  "meta": {
    "timestamp": "2025-10-20T10:30:00Z",
    "correlation_id": "api-123e4567-e89b-12d3-a456-426614174000"
  }
}
```

**Note**: Attachments are grouped by their ID. Each attachment includes an array of `links` representing all the links that associate this attachment with the specified entity. This eliminates duplicate attachment data when a single file is linked to an entity multiple times with different metadata.

#### DELETE /attachments/{attachment_id}/links/{link_id}
Remove a link between an attachment and an entity. If this is the last link, the attachment will also be deleted.

**Path Parameters**:
- `attachment_id` (string, required): Attachment UUID
- `link_id` (string, required): Link UUID

**Headers**:
- `X-Tenant-Id` (string, optional): Tenant UUID. If not provided, uses authenticated user's tenant.

**Authorization**: Requires `attachment-links:delete` permission

**Response**: 204 No Content

**Behavior**:
- Removes the specified link.
- If this was the last link for the attachment, the attachment itself is also deleted.

### Bulk Operations Endpoints

#### GET /attachments
Search and retrieve attachments with filtering and pagination.

**Headers**:
- `X-Tenant-Id` (string, optional): Tenant UUID. If not provided, uses authenticated user's tenant.

**Authorization**: Requires `attachments:read` permission

**Query Parameters**:
- `entity_type` (string, optional): Filter by entity type
- `entity_id` (string, optional): Filter by entity ID
- `content_type` (string, optional): Filter by file content type
- `from_date` (string, optional): Start date (ISO 8601 format)
- `to_date` (string, optional): End date (ISO 8601 format)
- `limit` (integer, optional): Results per page (1-1000, default: 100)
- `cursor` (string, optional): Pagination cursor
- `include_deleted` (boolean, optional): Include soft deleted attachments (default: false)
- `sort` (string, optional): Sort order (`created_at:desc` or `created_at:asc`, default: `created_at:desc`)

**Example Request**:
```bash
GET /attachments?entity_type=IncidentReport&content_type=application/pdf&limit=50
X-Tenant-Id: 987fcdeb-51d2-43f8-b123-123456789abc
```

**Response**: 200 OK
```json
{
  "success": true,
  "data": [
    {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "tenant_id": "987fcdeb-51d2-43f8-b123-123456789abc",
      "file_name": "report.pdf",
      "file_description": "Incident Report Documentation",
      "file_size": 2048576,
      "file_hash": "sha256:a665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3",
      "content_type": "application/pdf",
      "created_at": "2025-10-20T10:30:00Z",
      "created_by": "123e4567-e89b-12d3-a456-426614174000",
      "entity_links": [
        {
          "entity_type": "IncidentReport",
          "entity_id": "550e8400-e29b-41d4-a716-446655440000",
          "link_id": "550e8400-e29b-41d4-a716-446655440001"
        }
      ]
    }
  ],
  "pagination": {
    "limit": 50,
    "has_more": false,
    "total_count": 1
  },
  "meta": {
    "timestamp": "2025-10-20T10:30:00Z",
    "correlation_id": "api-123e4567-e89b-12d3-a456-426614174000"
  }
}
```

## Rate Limits

- **Per User**: 100 requests per minute
- **Per Service**: 1000 requests per minute  
- **File Upload**: 50 concurrent uploads per user
- **Burst Allowance**: 2x rate limit for 60 seconds

Rate limit headers included in responses:
```
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 85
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
| `FILE_TOO_LARGE` | File exceeds size limit |
| `UNSUPPORTED_FILE_TYPE` | File type not allowed |
| `STORAGE_ERROR` | Azure Blob Storage error |
| `VIRUS_DETECTED` | File failed virus scan |
| `DUPLICATE_FILE` | File with same hash already exists |
| `LINK_ALREADY_EXISTS` | Entity-attachment link already exists |
| `ENTITY_NOT_FOUND` | Referenced entity does not exist |
| `ATTACHMENT_IN_USE` | Cannot delete attachment with active links |

## Data Types

### Attachment Object
```typescript
interface Attachment {
  id: string;                    // UUID
  tenant_id: string;             // UUID
  storage_uri: string;           // Azure Blob Storage URI
  file_name: string;             // Original filename
  file_description?: string;     // Optional description
  file_size: number;             // Size in bytes
  file_hash: string;             // SHA-256 hash
  content_type: string;          // MIME type
  created_at: string;            // ISO 8601 timestamp
  created_by: string;            // User UUID
  modified_at: string;           // ISO 8601 timestamp  
  modified_by: string;           // User UUID
  version: number;               // Version for optimistic locking
  deleted: boolean;              // Soft deletion flag
}
```

### Attachment Link Object
```typescript
interface AttachmentLink {
  id: string;                    // UUID
  tenant_id: string;             // UUID
  attachment_id: string;         // UUID referencing attachment
  entity_type: string;           // Entity type identifier
  entity_id: string;             // UUID of linked entity
  metadata?: Record<string, any>; // Optional link metadata
  created_at: string;            // ISO 8601 timestamp
  created_by: string;            // User UUID
  modified_at: string;           // ISO 8601 timestamp
  modified_by: string;           // User UUID
  version: number;               // Version for optimistic locking
  deleted: boolean;              // Soft deletion flag
}
```

### Create Attachment Request
```typescript
interface CreateAttachmentRequest {
  file: File;                    // File to upload
  file_description?: string;     // Optional description
  entity_type?: string;          // Optional immediate entity link
  entity_id?: string;            // Optional immediate entity link
  link_metadata?: Record<string, any>; // Optional link metadata
}
```

### Download URL Response
```typescript
interface DownloadUrlResponse {
  download_url: string;          // Time-limited SAS URL
  expires_at: string;            // ISO 8601 timestamp
  file_name: string;             // Original filename
  file_size: number;             // Size in bytes
  content_type: string;          // MIME type
}
```

### Entity Attachments Response
```typescript
interface EntityAttachmentsResponse {
  attachments: Array<{
    attachment: Attachment;      // Attachment metadata
    links: AttachmentLink[];     // Array of links for this attachment
  }>;
  pagination?: {
    limit: number;
    has_more: boolean;
    next_cursor?: string;
    total_count?: number;
  };
}
```

**Note**: When retrieving entity attachments, the response groups attachments by their ID. Each attachment includes an array of all links that associate it with the entity. This design eliminates duplicate attachment data when a single file has multiple links to the same entity with different metadata or categories.

### Pagination Cursor
Cursors are base64-encoded JSON objects containing:
```json
{
  "created_at": "2025-10-20T10:30:00Z",
  "id": "550e8400-e29b-41d4-a716-446655440000"
}
```

## File Upload Examples

### Single File Upload with Entity Link
```bash
curl -X POST "https://attachment-svc.intterra.io/attachments" \
  -H "Authorization: Bearer your_jwt_token" \
  -H "X-Tenant-Id: 987fcdeb-51d2-43f8-b123-123456789abc" \
  -F "file=@report.pdf" \
  -F "file_description=Incident Report Documentation" \
  -F "entity_type=IncidentReport" \
  -F "entity_id=550e8400-e29b-41d4-a716-446655440000" \
  -F 'link_metadata={"category":"evidence","priority":"high"}'
```

### Get Download URL
```bash
# Download file (default behavior)
curl -X GET "https://attachment-svc.intterra.io/attachments/550e8400-e29b-41d4-a716-446655440000/download?expires_in=7200&content_disposition=attachment" \
  -H "Authorization: Bearer your_jwt_token" \
  -H "X-Tenant-Id: 987fcdeb-51d2-43f8-b123-123456789abc"

# View in browser
curl -X GET "https://attachment-svc.intterra.io/attachments/550e8400-e29b-41d4-a716-446655440000/download?expires_in=7200&content_disposition=inline" \
  -H "Authorization: Bearer your_jwt_token" \
  -H "X-Tenant-Id: 987fcdeb-51d2-43f8-b123-123456789abc"
```

### Get Entity Attachments
```bash
curl -X GET "https://attachment-svc.intterra.io/entities/IncidentReport/550e8400-e29b-41d4-a716-446655440000/attachments" \
  -H "Authorization: Bearer your_jwt_token" \
  -H "X-Tenant-Id: 987fcdeb-51d2-43f8-b123-123456789abc"
```

## SDK Examples

### JavaScript/TypeScript
```typescript
import { AttachmentClient } from '@intterra/attachment-client';

const client = new AttachmentClient({
  baseUrl: 'https://attachment-svc.intterra.io',
  accessToken: 'your_jwt_token'
});

// Upload file with entity link
const file = new File([blob], 'report.pdf', { type: 'application/pdf' });
const attachment = await client.createAttachment({
  file,
  file_description: 'Incident Report Documentation',
  entity_type: 'IncidentReport',
  entity_id: '550e8400-e29b-41d4-a716-446655440000'
}, {
  tenantId: '987fcdeb-51d2-43f8-b123-123456789abc'
});

// Get download URL (download file)
const downloadUrl = await client.getDownloadUrl(
  attachment.id,
  { expiresIn: 7200, contentDisposition: 'attachment' },
  { tenantId: '987fcdeb-51d2-43f8-b123-123456789abc' }
);

// Get download URL (view in browser)
const viewUrl = await client.getDownloadUrl(
  attachment.id,
  { expiresIn: 7200, contentDisposition: 'inline' },
  { tenantId: '987fcdeb-51d2-43f8-b123-123456789abc' }
);

// Get entity attachments (grouped by attachment with links array)
const entityAttachments = await client.getEntityAttachments(
  'IncidentReport',
  '550e8400-e29b-41d4-a716-446655440000',
  { tenantId: '987fcdeb-51d2-43f8-b123-123456789abc' }
);

// Access attachments and their associated links
entityAttachments.attachments.forEach(item => {
  console.log(`Attachment: ${item.attachment.file_name}`);
  console.log(`Number of links: ${item.links.length}`);
  item.links.forEach(link => {
    console.log(`  Link ID: ${link.id}, Metadata: ${JSON.stringify(link.metadata)}`);
  });
});

// Search attachments
const attachments = await client.searchAttachments({
  entity_type: 'IncidentReport',
  content_type: 'application/pdf',
  limit: 50
}, {
  tenantId: '987fcdeb-51d2-43f8-b123-123456789abc'
});
```