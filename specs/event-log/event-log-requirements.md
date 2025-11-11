# Event Log Service Requirements

## Overview
The Event Log Service is a microservice designed to capture, store, and retrieve audit trail events across the Platform. This service provides centralized event logging capabilities for compliance, debugging, and analytics purposes with comprehensive PII (Personally Identifiable Information) protection and GDPR/CCPA compliance.

## Functional Requirements

### Core Capabilities
1. **Event Ingestion**: Receive and process event log requests from multiple sources
2. **Event Storage**: Persist event data with proper indexing for efficient retrieval
3. **Event Retrieval**: Provide query capabilities for event history and analytics
4. **Event Type Management**: Allow services to register and manage their event type schemas
5. **Authorization Integration**: Enforce coarse and fine-grained access control using the platform authorization service
6. **Multi-tenant Access**: Support flexible tenant access via X-Tenant-Id header with authorization validation
7. **PII Data Protection**: Automatically classify, encrypt, and manage personally identifiable information
8. **Compliance Automation**: GDPR/CCPA compliance with data subject rights automation
9. **Health Monitoring**: Expose health check endpoints for service monitoring

### Data Requirements

#### Event Log Entry
Each event log entry must capture:
- **user_id**: UUID identifying the user who triggered the event
- **tenant_id**: UUID identifying the tenant context
- **service**: String identifying the originating service (e.g., "identity-svc", "commercial-svc")
- **event_type**: String categorizing the event (e.g., "user.login", "document.created", "payment.processed")
- **event_data**: JSON object containing event-specific metadata and context
- **created_at**: ISO timestamp when the event occurred
- **created_by**: Service or system identifier that created the log entry
- **correlation_id**: Optional UUID for tracing related events across services
- **session_id**: Optional session identifier for user session tracking
- **ip_address**: Optional IP address where the event originated
- **user_agent**: Optional user agent string for browser/client identification

#### Data Validation
- All UUIDs must be valid UUID v4 format
- Event types must follow dot notation (service.action format)
- JSON event_data must be valid JSON and not exceed 64KB
- Service names must match registered service identifiers
- Timestamps must be in UTC

#### Data Retention
- Events should be retained for a minimum of 7 years for compliance
- Implement data archival strategy for events older than 2 years
- Support for data purging based on tenant-specific retention policies
- PII-specific retention with automatic deletion based on legal basis
- Data subject erasure capabilities (GDPR Article 17 "Right to be Forgotten")

#### PII Data Protection Requirements

##### PII Classification
- **Automatic PII Detection**: Real-time classification of PII fields in event_data
- **Classification Categories**:
  - Direct Identifiers: Email, phone, SSN, government IDs, biometric data
  - Quasi-Identifiers: IP addresses, device IDs, user agents, location data
  - Sensitive Personal Data: Health, financial, authentication, legal information
- **Classification Metadata**: Store PII classification results with each event

##### Data Minimization
- Only collect PII necessary for the specific event purpose
- Purpose limitation enforcement per event type
- Automatic deletion of unnecessary PII fields
- Configurable retention periods per PII category

##### Field-Level Encryption
- **Encryption at Rest**: AES-256-GCM encryption for all PII fields
- **Azure Key Vault Integration**: Tenant-specific encryption keys
- **Key Management**: Automatic key rotation (90-day default)
- **Encryption Context**: Tenant, field type, and timestamp metadata
- **Managed Identity**: Azure AD managed identity for key access

##### Dynamic Data Masking
- **Strategy-Based Masking**: Hash, tokenize, redact, or anonymize based on field type
- **Format Preservation**: Maintain data format for compatibility
- **Reversible Masking**: Tokenization for authorized decryption
- **Query-Time Masking**: Apply masking during retrieval based on permissions

##### Data Subject Rights (GDPR/CCPA)
- **Right of Access**: Export all personal data for a data subject
- **Right to Rectification**: Update or correct personal data
- **Right to Erasure**: Delete or anonymize personal data
- **Right to Portability**: Machine-readable personal data export
- **Right to Restrict Processing**: Temporary processing restrictions
- **Automated Compliance**: Workflow automation for data subject requests

### Performance Requirements

#### Storage & Indexing
- Primary index on `id` (UUID primary key)
- Composite index on `(tenant_id, created_at)` for tenant-based queries
- Composite index on `(user_id, created_at)` for user activity tracking
- Index on `service` for service-specific event filtering
- Index on `event_type` for event category filtering
- Index on `correlation_id` for event tracing

#### Query Performance
- Event retrieval queries must complete within 500ms for up to 10,000 records
- Support for cursor-based pagination for large result sets
- Maximum 50,000 events per API response
- Query timeout of 30 seconds for complex aggregations

#### Throughput
- Handle minimum 10,000 events per second during peak load
- Support burst capacity up to 50,000 events per second
- Message processing latency under 100ms (95th percentile)

## Integration Requirements

### Azure Service Bus Integration
- **Topic**: `eventlog.createLogRequest`
- **Message Format**: JSON payload matching event log schema
- **Processing**: Asynchronous message processing with dead letter queue
- **Retry Policy**: Exponential backoff with maximum 5 retry attempts
- **Error Handling**: Failed messages moved to dead letter queue for manual review

#### Message Schema
```json
{
  "user_id": "uuid",
  "tenant_id": "uuid", 
  "service": "string",
  "event_type": "string",
  "event_data": "object",
  "correlation_id": "uuid?",
  "session_id": "string?",
  "ip_address": "string?",
  "user_agent": "string?",
  "occurred_at": "iso_timestamp"
}
```

### API Requirements

#### Authentication & Authorization
- All API endpoints require valid JWT token
- Integration with `@intterra/authz` authorization service
- **Coarse-grained Authorization**: Role-based access control at endpoint level
  - `events:read` - Read access to event logs
  - `events:aggregate` - Access to aggregated event data
  - `event-types:create` - Create new event type registrations
  - `event-types:read` - Read event type definitions
  - `event-types:update` - Modify event type definitions
  - `event-types:delete` - Deactivate event types
  - `pii:decrypt` - Decrypt PII fields for authorized users
  - `pii:export` - Export personal data for data subject requests
  - `pii:erase` - Process data erasure requests
  - `pii:audit` - Access PII processing audit logs
- **Fine-grained Authorization**: Resource-specific permissions
  - Individual event access based on tenant, service, and user context
  - Event type management restricted to service owners
- **Tenant isolation**: All operations scoped to specified tenant (via X-Tenant-Id header) or authenticated user's default tenant
- **Cross-tenant access**: Users with appropriate permissions can access other tenants via X-Tenant-Id header
- **Principal Context**: Authorization service receives Principal object from JWT token
- **Header-based tenant selection**: Optional X-Tenant-Id header allows tenant switching for authorized users
- Service-to-service authentication for internal calls

#### REST API Endpoints

##### Health Check
- **GET /health**: Service health status
- **GET /health/ready**: Readiness probe for Kubernetes
- **GET /health/live**: Liveness probe for Kubernetes

##### Event Retrieval
- **GET /events**: Search and retrieve events with filtering (supports X-Tenant-Id header)
  - Headers:
    - `X-Tenant-Id`: Optional tenant UUID (defaults to authenticated user's tenant)
  - Query Parameters:
    - `user_id`: Filter by user (optional)
    - `service`: Filter by service name (optional)
    - `event_type`: Filter by event type (optional)
    - `from_date`: Start date for date range (ISO format)
    - `to_date`: End date for date range (ISO format)
    - `limit`: Number of results per page (default: 100, max: 1000)
    - `cursor`: Pagination cursor for next page
    - `sort`: Sort order (created_at:desc, created_at:asc)

- **GET /events/{id}**: Retrieve specific event by ID (supports X-Tenant-Id header)
- **GET /events/aggregate**: Get event aggregations (counts, trends) (supports X-Tenant-Id header)

##### Event Type Management
- **POST /event-types**: Register new event type with schema validation (supports X-Tenant-Id header)
- **GET /event-types**: List registered event types for tenant (supports X-Tenant-Id header)
- **PUT /event-types/{id}**: Update event type definition (supports X-Tenant-Id header)
- **DELETE /event-types/{id}**: Deactivate event type (soft delete) (supports X-Tenant-Id header)

##### PII Management Endpoints
- **POST /pii/erasure-request**: Process GDPR Article 17 data erasure requests
- **POST /pii/data-export**: Export personal data for data portability (GDPR Article 20)
- **GET /pii/audit-log**: Retrieve PII access audit trail
- **PUT /pii/retention-policy**: Configure PII-specific retention policies
- **GET /events/{id}?pii_level=masked|partial|decrypted**: Enhanced event retrieval with PII level control
- **GET /pii/classification**: Retrieve PII classification rules and status

#### Response Formats
All responses follow standard JSON API format with proper HTTP status codes:
- 200: Success
- 400: Bad Request (validation errors)
- 401: Unauthorized
- 403: Forbidden (insufficient permissions)
- 404: Not Found
- 429: Rate Limited
- 500: Internal Server Error

## Non-Functional Requirements

### Security
- All data encrypted at rest using AES-256
- TLS 1.3 for data in transit
- **PII Protection Framework**:
  - Field-level encryption using Azure Key Vault (AES-256-GCM)
  - Tenant-specific encryption keys with automatic rotation
  - Azure AD managed identity for secure key access
  - Encryption context metadata for audit trails
- **Access Control**:
  - Role-based access control for PII decryption
  - Fine-grained permissions per PII category
  - Business justification required for sensitive data access
- **Audit and Monitoring**:
  - Comprehensive PII access logging
  - Breach detection and automated alerting
  - Suspicious access pattern monitoring
  - Real-time risk assessment scoring
- **Compliance Automation**:
  - GDPR Article 17 (Right to Erasure) automation
  - GDPR Article 20 (Data Portability) support
  - CCPA data subject rights automation
  - Data retention policy enforcement
- Rate limiting: 1000 requests per minute per user

### Monitoring & Observability
- Structured logging using JSON format
- Metrics collection for Prometheus/Grafana
- Distributed tracing with correlation IDs
- Performance monitoring and alerting
- SLA monitoring (99.9% uptime target)

### Scalability
- Horizontal scaling capability through load balancers
- Database connection pooling and optimization
- Asynchronous processing for high throughput scenarios
- Support for read replicas for query-heavy workloads

### Disaster Recovery
- Database backup every 6 hours with 30-day retention
- Cross-region replication for disaster recovery
- Recovery Time Objective (RTO): 4 hours
- Recovery Point Objective (RPO): 15 minutes

## Technology Stack

### Runtime
- **Language**: TypeScript/Node.js
- **Framework**: Fastify (following project conventions)
- **Database**: PostgreSQL 15+
- **Message Queue**: Azure Service Bus
- **Key Management**: Azure Key Vault for PII encryption keys
- **Identity**: Azure AD Managed Identity for secure authentication
- **Container**: Docker with multi-stage builds

### Development
- **ORM**: Kysely (following project conventions)
- **Testing**: Vitest for unit tests, Testcontainers for integration tests
- **Validation**: Typebox schemas
- **Logging**: Pino logger
- **Configuration**: Environment variables with dotenv

## Deployment Requirements

### Environment Configuration
- **Development**: Single instance with local PostgreSQL, Azure Key Vault integration
- **Staging**: 2 instances with managed PostgreSQL, full PII protection enabled
- **Production**: 3+ instances with high-availability PostgreSQL cluster, comprehensive PII compliance

### PII Configuration Requirements
- Azure Key Vault for encryption key management
- Tenant-specific encryption keys with automatic rotation
- PII classification model endpoint configuration
- Compliance webhook endpoints for breach notifications
- Audit log retention configuration (7 years minimum)

### Container Requirements
- Base image: Node.js 20 Alpine
- Health checks configured
- Resource limits: 512Mi memory, 500m CPU
- Security scanning with Snyk/Trivy

### Database Migration
- Automated database migrations using Kysely
- Rollback capability for failed deployments
- Version-controlled migration scripts

## Compliance Requirements

### Data Protection Regulations
- **GDPR Compliance** (General Data Protection Regulation)
  - Lawful basis for processing personal data
  - Data subject rights automation (Articles 15-22)
  - Privacy by design and by default (Article 25)
  - Data protection impact assessments (Article 35)
  - Breach notification within 72 hours (Article 33)
- **CCPA Compliance** (California Consumer Privacy Act)
  - Consumer rights to know, delete, and opt-out
  - Data minimization and purpose limitation
  - Third-party data sharing transparency
- **SOC 2 Type II compliance**
- **HIPAA Compliance** (for health-related events)
  - Administrative safeguards for PII access
  - Physical and technical safeguards

### PII-Specific Compliance Features
- **Data Minimization**: Collect only necessary PII for event purposes
- **Purpose Limitation**: Use PII only for declared purposes
- **Storage Limitation**: Automatic deletion based on retention policies
- **Accuracy**: Data correction capabilities for data subjects
- **Security**: Appropriate technical and organizational measures
- **Accountability**: Comprehensive audit trails and documentation

### Audit Requirements
- Immutable event logs (no updates/deletes except for compliance)
- **PII Processing Audit Trail**:
  - All PII access attempts (successful and failed)
  - Encryption/decryption operations with business justification
  - Data subject rights request processing
  - Retention policy enforcement actions
  - Breach detection and response activities
- Administrative action logging
- Data access logging with correlation IDs
- Retention policy enforcement with compliance reporting

### Breach Response
- **Automated Detection**: Unusual access patterns and bulk data extraction
- **Risk Assessment**: Real-time scoring of potential breach scenarios
- **Notification Automation**: Automated alerts to compliance team
- **Documentation**: Comprehensive breach investigation audit trails
- **Regulatory Reporting**: Automated compliance reporting capabilities

## Success Criteria

### Performance Metrics
- 99.99% uptime SLA
- Sub-100ms message processing latency (p95)
- Sub-500ms query response time (p95)
- 10,000+ events per second throughput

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