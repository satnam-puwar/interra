### Domain Entity Pattern

All domain entities (Attachment, AttachmentLink) now extend a generic `Entity<T>` base class for consistent identity, equality, and versioning. This ensures type-safe modeling and uniform handling of entity lifecycle features (versioning, soft deletion, etc).

# Attachment Service Requirements

## Overview
The Attachment Service is a microservice designed to manage file attachments and maintain a centralized database of metadata for any file attachments across the Platform. This service handles uploads to Azure Blob Storage, tracks file metadata, and manages relationships between entities and their attachments with comprehensive authorization and multi-tenant support.

## Functional Requirements

### Core Capabilities
1. **Attachment Management**: Create, retrieve, and delete file attachments
2. **Entity Linking & Retrieval**: Associate attachments with any entity type in the system and retrieve all attachments for a given entity via API. When the last link to an attachment is deleted, the attachment itself is also deleted.
3. **Azure Blob Storage Integration**: Handle file uploads and downloads via secure, time-limited URLs (configurable expiry)
4. **Metadata Management**: Store and retrieve comprehensive file metadata
5. **Authorization Integration**: Enforce coarse and fine-grained access control using the platform authorization service
6. **Multi-tenant Access**: Support flexible tenant access via X-Tenant-Id header with authorization validation
7. **File Security**: Ensure secure file access with time-limited download URLs
8. **Health Monitoring**: Expose health check endpoints for service monitoring

### Data Requirements

#### Entity Attachment Retrieval
- API must support retrieving all attachments for a given entity (`GET /entities/{type}/{id}/attachments`)
- Each returned attachment includes metadata, link info, and a download object with a time-limited URL and expiry timestamp
- Download expiry is configurable via environment (`DEFAULT_DOWNLOAD_URL_EXPIRY`, `MAX_DOWNLOAD_URL_EXPIRY`)

#### Attachment Entry
Each attachment entry must capture:
- **id**: UUID uniquely identifying the attachment
- **tenant_id**: UUID identifying the tenant context
- **storage_uri**: URI of the file in Azure Blob Storage
- **file_name**: Original filename as provided by the user
- **file_description**: Optional human-readable description
- **file_size**: File size in bytes
- **file_hash**: Hash of the file contents for integrity verification
- **content_type**: MIME type of the file (e.g., application/pdf, image/jpeg)
- **created_at**: ISO timestamp when the attachment was created
- **created_by**: UUID of the user who created the attachment
- **modified_at**: ISO timestamp of last modification
- **modified_by**: UUID of the user who last modified the attachment
- **version**: Version number for optimistic locking
- **deleted**: Soft deletion flag

#### Attachment Link Entry
Each attachment link entry must capture:
- **id**: UUID uniquely identifying the link
- **tenant_id**: UUID identifying the tenant context
- **attachment_id**: UUID referencing the attachment
- **entity_type**: String identifying the entity type (e.g., "IncidentReport", "MediaReport")
- **entity_id**: UUID of the entity this attachment is linked to
- **metadata**: Optional JSON object for link-specific metadata
- **created_at**: ISO timestamp when the link was created
- **created_by**: UUID of the user who created the link
- **modified_at**: ISO timestamp of last modification
- **modified_by**: UUID of the user who last modified the link
- **version**: Version number for optimistic locking
- **deleted**: Soft deletion flag

#### Data Validation
- All UUIDs must be valid UUID v4 format
- Entity types must follow predefined naming conventions
- File sizes must not exceed configured limits (default: 100MB, configurable via environment)
- Content types and file extensions must be from allowed lists (configurable via environment variables)
- File hashes must use SHA-256 algorithm

#### Configurable File Validation

- Allowed file types and extensions are set via environment variables:
  - `ALLOWED_FILE_TYPES`: Comma-separated list of allowed MIME types
  - `ALLOWED_FILE_EXTENSIONS`: Comma-separated list of allowed file extensions
- Both the file's MIME type and extension are checked during upload. If either is not allowed, the upload is rejected.
- Storage URIs must be valid Azure Blob Storage URLs

#### Data Retention
- Attachments should follow tenant-specific retention policies
- Soft deleted attachments retained for 30 days before permanent deletion
- Audit trail for all attachment operations
- Support for compliance-driven data purging

### Performance Requirements

#### Storage & Indexing
- Primary index on `id` (UUID primary key)
- Composite index on `(tenant_id, created_at)` for tenant-based queries
- Composite index on `(entity_type, entity_id)` for entity-based lookups
- Index on `attachment_id` in attachment_links for joins
- Index on `file_hash` for duplicate detection
- Index on `deleted` for filtering active records

#### Query Performance
- Attachment retrieval queries must complete within 200ms for up to 1,000 records
- Support for cursor-based pagination for large result sets
- Maximum 1,000 attachments per API response
- Query timeout of 15 seconds for complex operations

#### File Operations
- File upload processing must complete within 60 seconds for files up to 100MB
- Download URL generation must complete within 100ms
- Support for concurrent uploads up to 50 files per user

## Integration Requirements

### Azure Blob Storage Integration
- **Container Structure**: Organize files by tenant and attachment ID
- **Naming Convention**: `{tenant_id}/{attachment_id}/{sanitized_filename}`
- **Security**: Use Azure AD managed identity for secure access
- **Access Control**: Generate time-limited SAS URLs for downloads (default: 1 hour expiry)
- **Error Handling**: Handle blob storage failures with appropriate retries

#### Storage Schema
```
Container: attachments
├── 123e4567-e89b-12d3-a456-426614174000/ #tenant
│   ├── 789abcde-f012-3456-7890-123456789abc/ #attachment_id
│   │   └── quarterly_report.pdf
│   └── 456789ab-cdef-0123-4567-890123456789/ # attachment_id
│       └── incident_photo.jpg
```

#### Benefits of This Structure
- **Immediate URI Generation**: Storage path known at attachment creation time
- **Entity Independence**: Attachments not coupled to specific entities in storage
- **Multi-Entity Support**: Single attachment can be linked to multiple entities
- **Simplified Operations**: No file movement needed when linking/unlinking

### API Requirements

#### Authentication & Authorization
- All API endpoints require valid JWT token
- Integration with `@intterra/authz` authorization service
- **Coarse-grained Authorization**: Role-based access control at endpoint level
  - `attachments:create` - Create new attachments
  - `attachments:read` - Read attachment metadata and download files
  - `attachments:delete` - Delete attachments
  - `attachment-links:create` - Create entity-attachment links
  - `attachment-links:read` - Read entity-attachment associations
  - `attachment-links:delete` - Remove entity-attachment links
- **Fine-grained Authorization**: Resource-specific permissions
  - Individual attachment access based on tenant and entity context
  - Entity-specific attachment access based on entity ownership
- **Tenant isolation**: All operations scoped to specified tenant (via X-Tenant-Id header) or authenticated user's default tenant
- **Cross-tenant access**: Users with appropriate permissions can access other tenants via X-Tenant-Id header
- **Principal Context**: Authorization service receives Principal object from JWT token
- **Header-based tenant selection**: Optional X-Tenant-Id header allows tenant switching for authorized users

#### REST API Endpoints

##### Health Check
- **GET /health**: Service health status
- **GET /health/ready**: Readiness probe for Kubernetes
- **GET /health/live**: Liveness probe for Kubernetes

##### Attachment Management
- **POST /attachments**: Create new attachment with file upload (supports X-Tenant-Id header)
  - Multipart form data with file and metadata
  - Returns attachment metadata and upload confirmation
- **GET /attachments/{id}**: Retrieve attachment metadata (supports X-Tenant-Id header)
- **GET /attachments/{id}/download**: Get secure download URL with optional content disposition control (supports X-Tenant-Id header)
  - Query Parameters:
    - `expires_in`: URL expiry time in seconds (default: 3600, max: 86400)
    - `content_disposition`: Content disposition type - `inline` (view in browser) or `attachment` (download file, default)
- **DELETE /attachments/{id}**: Delete attachment and file (supports X-Tenant-Id header)

##### Entity-Attachment Links
- **POST /attachments/{id}/links**: Link attachment to entity (supports X-Tenant-Id header)
- **GET /attachments/{id}/links**: Get all entity links for an attachment (supports X-Tenant-Id header)
- **GET /entities/{entity_type}/{entity_id}/attachments**: Get all attachments for entity (supports X-Tenant-Id header)
- **DELETE /attachments/{id}/links/{link_id}**: Remove entity-attachment link (supports X-Tenant-Id header)

##### Bulk Operations
- **GET /attachments**: Search and retrieve attachments with filtering (supports X-Tenant-Id header)
  - Query Parameters:
    - `entity_type`: Filter by entity type (optional)
    - `entity_id`: Filter by entity ID (optional)
    - `content_type`: Filter by file type (optional)
    - `from_date`: Start date for date range (ISO format)
    - `to_date`: End date for date range (ISO format)
    - `limit`: Number of results per page (default: 100, max: 1000)
    - `cursor`: Pagination cursor for next page
    - `include_deleted`: Include soft deleted attachments (default: false)

#### Response Formats
All responses follow standard JSON API format with proper HTTP status codes:
- 200: Success
- 201: Created
- 204: No Content (for deletions)
- 400: Bad Request (validation errors)
- 401: Unauthorized
- 403: Forbidden (insufficient permissions)
- 404: Not Found
- 413: Payload Too Large (file size limit exceeded)
- 415: Unsupported Media Type
- 429: Rate Limited
- 500: Internal Server Error

## Non-Functional Requirements

### Security
- All data encrypted at rest using Azure Storage encryption
- TLS 1.3 for data in transit
- File content virus scanning (integration with Azure Defender)
- Secure file access through time-limited SAS URLs
- File type validation and content inspection
- Rate limiting: 100 requests per minute per user

### File Handling
- **Allowed File Types**: Configurable whitelist of MIME types
- **File Size Limits**: Default 100MB per file, configurable per tenant
- **Virus Scanning**: Integration with antivirus service before storage
- **Content Validation**: Verify file content matches declared MIME type
- **Duplicate Detection**: Identify duplicate files by hash
- **Compression**: Optional compression for eligible file types

### Monitoring & Observability
- Structured logging using JSON format
- Metrics collection for Prometheus/Grafana
- File operation tracking and analytics
- Storage usage monitoring per tenant
- Performance monitoring and alerting
- SLA monitoring (99.9% uptime target)

### Scalability
- Horizontal scaling capability through load balancers
- Database connection pooling and optimization
- Asynchronous file processing for large uploads
- Support for read replicas for query-heavy workloads
- CDN integration for frequently accessed files

### Disaster Recovery
- Database backup every 6 hours with 30-day retention
- Azure Blob Storage geo-redundancy
- Recovery Time Objective (RTO): 4 hours
- Recovery Point Objective (RPO): 15 minutes

## Technology Stack

### Runtime
- **Language**: TypeScript/Node.js
- **Framework**: Fastify (following project conventions)
- **Database**: PostgreSQL 15+
- **File Storage**: Azure Blob Storage
- **Authentication**: Azure AD integration
- **Container**: Docker with multi-stage builds

### Development
- **ORM**: Kysely (following project conventions)
- **Testing**: Vitest for unit tests, Testcontainers for integration tests
- **Validation**: Typebox schemas
- **File Processing**: Sharp for image processing, file-type for validation
- **Logging**: Pino logger
- **Configuration**: Environment variables with dotenv

## Deployment Requirements

### Environment Configuration
- **Development**: Single instance with local PostgreSQL and Azure Storage emulator
- **Staging**: 2 instances with managed PostgreSQL and Azure Blob Storage
- **Production**: 3+ instances with high-availability PostgreSQL cluster

### Container Requirements
- Base image: Node.js 20 Alpine
- Health checks configured
- Resource limits: 1Gi memory, 500m CPU
- Security scanning with Snyk/Trivy

### Database Migration
- Automated database migrations using Kysely
- Rollback capability for failed deployments
- Version-controlled migration scripts

## Compliance Requirements

### Data Protection Regulations
- **GDPR Compliance**: Right to access, rectify, and erase attachment data
- **SOC 2 Type II compliance**
- **Industry Standards**: Support for industry-specific file retention requirements

### Audit Requirements
- Immutable audit logs for all attachment operations
- File access logging with correlation IDs
- Administrative action logging
- Retention policy enforcement with compliance reporting

## Success Criteria

### Performance Metrics
- 99.9% uptime SLA
- Sub-200ms attachment metadata retrieval (p95)
- Sub-100ms download URL generation (p95)
- 60-second upload completion for 100MB files

### Quality Metrics
- 95%+ unit test coverage
- 90%+ integration test coverage
- Zero critical security vulnerabilities
- All linting and type checking passes

### Operational Metrics
- Automated deployment pipeline
- Comprehensive monitoring and alerting
- Documentation coverage for all APIs
- Runbook documentation for operations team