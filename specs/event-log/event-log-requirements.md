# Event Log Service Requirements

## Overview
The Event Log Service is a microservice designed to capture, store, and retrieve audit trail events across the Horizon Platform. This service provides centralized event logging capabilities for compliance, debugging, and analytics purposes.

## Functional Requirements

### Core Capabilities
1. **Event Ingestion**: Receive and process event log requests from multiple sources
2. **Event Storage**: Persist event data with proper indexing for efficient retrieval
3. **Event Retrieval**: Provide query capabilities for event history and analytics
4. **Health Monitoring**: Expose health check endpoints for service monitoring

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
- Tenant isolation enforced - users can only access their tenant's events
- Role-based access control for administrative operations
- Service-to-service authentication for internal calls

#### REST API Endpoints

##### Health Check
- **GET /health**: Service health status
- **GET /health/ready**: Readiness probe for Kubernetes
- **GET /health/live**: Liveness probe for Kubernetes

##### Event Retrieval
- **GET /events**: Search and retrieve events with filtering
  - Query Parameters:
    - `user_id`: Filter by user (optional)
    - `tenant_id`: Filter by tenant (auto-populated from auth context)
    - `service`: Filter by service name (optional)
    - `event_type`: Filter by event type (optional)
    - `from_date`: Start date for date range (ISO format)
    - `to_date`: End date for date range (ISO format)
    - `limit`: Number of results per page (default: 100, max: 1000)
    - `cursor`: Pagination cursor for next page
    - `sort`: Sort order (created_at:desc, created_at:asc)

- **GET /events/{id}**: Retrieve specific event by ID
- **GET /events/aggregate**: Get event aggregations (counts, trends)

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
- PII data in event_data must be properly masked/encrypted
- Audit logging for all administrative operations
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
- **Container**: Docker with multi-stage builds

### Development
- **ORM**: Kysely (following project conventions)
- **Testing**: Vitest for unit tests, Testcontainers for integration tests
- **Validation**: Typebox schemas
- **Logging**: Pino logger
- **Configuration**: Environment variables with dotenv

## Deployment Requirements

### Environment Configuration
- **Development**: Single instance with local PostgreSQL
- **Staging**: 2 instances with managed PostgreSQL
- **Production**: 3+ instances with high-availability PostgreSQL cluster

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

### Data Protection
- GDPR compliance for EU users
- CCPA compliance for California users
- SOC 2 Type II compliance
- Data anonymization capabilities

### Audit Requirements
- Immutable event logs (no updates/deletes except for compliance)
- Administrative action logging
- Data access logging
- Retention policy enforcement

## Success Criteria

### Performance Metrics
- 99.9% uptime SLA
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