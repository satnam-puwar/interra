# Event Log Service

A comprehensive audit trail and compliance microservice for the Horizon Platform, implementing the specifications from `src/spec/event-log`.

## Overview

The Event Log Service provides centralized event logging capabilities with comprehensive PII protection, multi-tenant support, and GDPR/CCPA compliance automation. It captures, stores, and retrieves audit trail events across the platform while ensuring data privacy and security.

## Features

### ✅ Implemented

- **Multi-tenant Event Storage**: Secure, isolated event logs per tenant
- **Authorization Integration**: Fine-grained access control using `@intterra/authz`
- **REST API**: Complete CRUD operations for events and event types
- **Tenant Isolation**: X-Tenant-Id header support with cross-tenant access validation
- **Event Type Registry**: Schema validation and event type management
- **Message Processing**: Azure Service Bus integration for event ingestion with automatic startup alongside web server
- **Message Processing Tracking**: Comprehensive tracking of Service Bus message processing with retry logic
- **Health Monitoring**: Kubernetes-ready health check endpoints
- **Performance Optimization**: Cursor-based pagination and indexing
- **Graceful Shutdown**: Proper cleanup of Service Bus connections and database pools
- **Data Retention Policies**: Configurable retention rules with GDPR compliance support
- **PII Access Logging**: Comprehensive audit trail for all PII data access with risk scoring
- **PII Classification**: Automatic PII detection and classification with configurable rules
- **Event Aggregations**: Pre-computed analytics for improved performance
- **PII Management Endpoints**: REST APIs for data erasure, export, and compliance operations

### 🚧 In Development

- **Field-Level Encryption**: Azure Key Vault integration for PII encryption
- **Advanced Analytics**: Machine learning-based PII classification
- **Breach Detection**: Real-time monitoring and alerting
- **Automated Compliance**: Full GDPR/CCPA automation workflows

## API Endpoints

### Health Endpoints

- `GET /health` - Basic health check
- `GET /health/ready` - Readiness probe for Kubernetes
- `GET /health/live` - Liveness probe for Kubernetes

### Event Endpoints

- `GET /events` - Search and retrieve events with filtering
- `GET /events/{id}` - Retrieve specific event by ID
- `GET /events/aggregate` - Get event aggregations and analytics

### Event Type Management

- `POST /event-types` - Register new event type
- `GET /event-types` - List registered event types
- `PUT /event-types/{id}` - Update event type definition
- `DELETE /event-types/{id}` - Deactivate event type

### Data Retention Policy Management

- `POST /retention-policies` - Create new retention policy
- `GET /retention-policies` - List retention policies
- `GET /retention-policies/{id}` - Get specific retention policy
- `PUT /retention-policies/{id}` - Update retention policy
- `PUT /retention-policies/{id}/set-default` - Set as default policy
- `DELETE /retention-policies/{id}` - Delete retention policy

### PII Management and Compliance

- `POST /pii/erasure-request` - Process GDPR Article 17 data erasure requests
- `POST /pii/data-export` - Export personal data for data portability (GDPR Article 20)
- `GET /pii/audit-log` - Retrieve PII access audit trail
- `PUT /pii/retention-policy` - Configure PII-specific retention policies
- `GET /events/{id}?piiLevel=masked|partial|decrypted` - Enhanced event retrieval with PII level control
- `GET /pii/classification` - Retrieve PII classification rules and status

### PII Classification Management

- `POST /pii/classification-rules` - Create PII classification rule
- `GET /pii/classification-rules` - List classification rules
- `PUT /pii/classification-rules/{id}` - Update classification rule
- `DELETE /pii/classification-rules/{id}` - Delete classification rule

### Message Processing Monitoring

- `GET /processing/status` - Get message processing status and statistics
- `GET /processing/failed` - List failed message processing attempts
- `POST /processing/retry/{id}` - Retry failed message processing

All endpoints support the `X-Tenant-Id` header for multi-tenant operations.

## Quick Start

### Prerequisites

- Node.js 20+
- PostgreSQL 15+
- Docker (optional)

### Local Development

1. **Install dependencies**:

   ```bash
   pnpm install
   ```

2. **Set up environment**:

   ```bash
   cp services/event-log-svc/.env.sample services/event-log-svc/.env
   # Edit .env with your database configuration
   ```

3. **Run database migrations**:

   ```bash
   # Apply migrations using your preferred migration tool
   # Migrations are located in infrastructure/database/migrations/
   ```

4. **Start the service**:
   ```bash
   pnpm serve:event-log-svc
   ```

The service will be available at `http://localhost:3003`.

### Docker Development

1. **Build the Docker image**:

   ```bash
   pnpm build:event-log-svc
   docker build -t event-log-svc services/event-log-svc/
   ```

2. **Run with Docker Compose** (assuming database is configured):
   ```bash
   docker run -p 3003:3003 \
     -e PG_CONNECTION_STRING=postgresql://local-admin:local-dev@dev-pg-1:5432/attachment \
     event-log-svc
   ```

## Configuration

### Environment Variables

| Variable                                     | Description                                                  | Default                     |
| -------------------------------------------- | ------------------------------------------------------------ | --------------------------- |
| **Server Configuration**                     |                                                              |                             |
| `PORT`                                       | Server port                                                  | `3004`                      |
| `LOG_LEVEL`                                  | Logging level                                                | `info`                      |
| `ALLOWED_ORIGINS`                            | Comma-separated list of allowed origins for CORS (optional)  |                             |
| **Database Configuration**                   |                                                              |                             |
| `PG_CONNECTION_STRING`                       | Database connection string                                   |                             |
| **Authorization Configuration**              |                                                              |                             |
| `CASBIN_IGNORE_AUTHORIZATION`                | Disable authorization (dev only)                             | `true`                      |
| `CASBIN_REDIS`                               | Redis connection string for Casbin policy caching (optional) |                             |
| `CASBIN_PG_CONNECTION_STRING`                | Postgres Connection string for Casbin policy database        |                             |
| `JWT_SECRET`                                 | JWT validation secret                                        | Required in production      |
| **PII Protection Configuration**             |                                                              |                             |
| `PII_CLASSIFICATION_ENABLED`                 | Enable automatic PII classification                          | `true`                      |
| `PII_AUTO_CLASSIFICATION`                    | Enable real-time PII classification                          | `true`                      |
| `PII_HIGH_RISK_THRESHOLD`                    | Risk score threshold for alerts                              | `70`                        |
| `AZURE_KEY_VAULT_URL`                        | Azure Key Vault URL for PII encryption                       | Required for production     |
| **Compliance Configuration**                 |                                                              |                             |
| `GDPR_MODE_ENABLED`                          | Enable GDPR compliance features                              | `true`                      |
| `CCPA_MODE_ENABLED`                          | Enable CCPA compliance features                              | `true`                      |
| `DEFAULT_RETENTION_DAYS`                     | Default data retention period                                | `2555` (7 years)            |
| `DEFAULT_PII_RETENTION_DAYS`                 | Default PII retention period                                 | `1095` (3 years)            |
| `AUTO_DELETE_EXPIRED_DATA`                   | Enable automatic data deletion                               | `true`                      |
| **Message Processing Configuration**         |                                                              |                             |
| `MESSAGE_PROCESSING_TRACKING_ENABLED`        | Track message processing                                     | `true`                      |
| `MESSAGE_RETRY_MAX_ATTEMPTS`                 | Max retry attempts for failed messages                       | `5`                         |
| **System User Configuration**                |                                                              |                             |
| `SYSTEM_USER_ID`                             | UUID of system user for message processing operations        | Required for production     |
| `SYSTEM_TENANT_ID`                           | UUID of system tenant for message processing operations      | Required for production     |
| **Analytics Configuration**                  |                                                              |                             |
| `AGGREGATION_ENABLED`                        | Enable pre-computed aggregations                             | `true`                      |
| `AGGREGATION_SCHEDULE_DAILY`                 | Enable daily aggregations                                    | `true`                      |
| `AGGREGATION_RETENTION_DAYS`                 | Aggregation data retention                                   | `365`                       |
| **Service Bus Configuration**                |                                                              |                             |
| `AZURE_SERVICE_BUS_CONNECTION_STRING`        | Azure Service Bus connection string (optional)               |                             |
| `AZURE_SERVICE_BUS_TOPIC_NAME`               | Azure Service Bus topic name                                 | `eventlog.createLogRequest` |
| `AZURE_SERVICE_BUS_SUBSCRIPTION_NAME`        | Azure Service Bus subscription name                          | `event-log-svc`             |
| `AZURE_SERVICE_BUS_MAX_CONCURRENT_CALLS`     | Max concurrent calls for Service Bus message processing      | `5`                         |
| `AZURE_SERVICE_BUS_MAX_AUTO_LOCK_RENEWAL_MS` | Max auto lock renewal duration in ms                         | `30000`                     |
| `AZURE_SERVICE_BUS_AUTO_CREATE_ENTITIES`     | Auto-create Service Bus entities if they do not exist        | `false`                     |

### Database Schema

The service uses PostgreSQL with the following core tables:

- **`event_logs`**: Main audit trail storage with PII metadata and classification
- **`event_types`**: Event type registry for schema validation
- **`retention_policies`**: Data retention policies with GDPR compliance support
- **`pii_access_log`**: Comprehensive PII access audit trail with risk scoring
- **`pii_classification_rules`**: Rules for automatic PII detection and classification
- **`event_log_processing`**: Message processing tracking with retry logic
- **`event_aggregations`**: Pre-computed analytics and reporting data

See `infrastructure/database/migrations/` for complete schema definitions.

## Architecture

The service follows Clean Architecture principles:

```
services/event-log-svc/
├── adapters/           # External interfaces (HTTP, messaging)
│   ├── http/          # REST API routes and middleware
│   └── messaging/     # Azure Service Bus integration
├── app/               # Application services and use cases
├── domain/            # Core business logic and entities
└── infrastructure/    # External dependencies (database, auth)
```

### Key Components

- **Domain Layer**: Event entities, repository interfaces, business rules
- **Application Layer**: Service implementations, authorization logic
- **Infrastructure Layer**: Database repositories, authorization clients
- **Adapters Layer**: HTTP routes, message handlers, external integrations

## Multi-tenant Support

The service provides comprehensive multi-tenant capabilities:

### Tenant Isolation

- All data is scoped by `tenant_id`
- Database queries enforce tenant boundaries
- Authorization validates tenant access

### Cross-tenant Access

- `X-Tenant-Id` header allows tenant switching
- Subject to authorization validation
- Audit trails for cross-tenant operations

### Usage Examples

```bash
# Get events for user's default tenant
curl -H "Authorization: Bearer <token>" \
     http://localhost:3003/events

# Get events for specific tenant
curl -H "Authorization: Bearer <token>" \
     -H "X-Tenant-Id: tenant-uuid" \
     http://localhost:3003/events

# Create event type for specific tenant
curl -X POST \
     -H "Authorization: Bearer <token>" \
     -H "X-Tenant-Id: tenant-uuid" \
     -H "Content-Type: application/json" \
     -d '{"service":"my-service","event_type":"user.action","description":"User action event"}' \
     http://localhost:3003/event-types
```

## Message Processing

The service integrates with Azure Service Bus for asynchronous event ingestion. The ServiceBusConsumer starts automatically alongside the Fastify web server when properly configured.

### Configuration

Add the following environment variables to enable message processing:

```bash
# Required
AZURE_SERVICE_BUS_CONNECTION_STRING=Endpoint=sb://your-namespace.servicebus.windows.net/;SharedAccessKeyName=your-policy;SharedAccessKey=your-key

# System User Configuration (Required for production)
SYSTEM_USER_ID=550e8400-e29b-41d4-a716-446655440000
SYSTEM_TENANT_ID=6ba7b810-9dad-11d1-80b4-00c04fd430c8

# Optional (with defaults)
AZURE_SERVICE_BUS_TOPIC_NAME=eventlog.createLogRequest
AZURE_SERVICE_BUS_SUBSCRIPTION_NAME=event-log-svc
AZURE_SERVICE_BUS_MAX_CONCURRENT_CALLS=5
AZURE_SERVICE_BUS_MAX_AUTO_LOCK_RENEWAL_MS=30000
AZURE_SERVICE_BUS_AUTO_CREATE_ENTITIES=true
```

**System User Configuration**: The `SYSTEM_USER_ID` and `SYSTEM_TENANT_ID` environment variables define the system identity used for message processing operations. These UUIDs must correspond to a valid user and tenant in your authorization system. The system user should have appropriate permissions to create event logs across all tenants that will be sending messages.

### Topic: `eventlog.createLogRequest`

**Message Format**:

```json
{
  "userId": "uuid",
  "tenantId": "uuid",
  "service": "string",
  "eventType": "string",
  "eventData": "object",
  "correlationId": "uuid?",
  "sessionId": "string?",
  "ipAddress": "string?",
  "userAgent": "string?",
  "occurredAt": "iso_timestamp"
}
```

**Features**:

- **Automatic startup**: ServiceBusConsumer starts with the web server
- **Graceful shutdown**: Proper cleanup on service termination
- **Automatic retry**: Exponential backoff with abandon/retry logic
- **Dead letter queue**: Failed messages routed to DLQ for investigation
- **Message validation**: TypeBox schema validation with detailed error reporting
- **Correlation tracking**: Full message lifecycle logging with correlation IDs
- **Tenant isolation**: Messages processed with proper tenant context

## Testing

### Unit Tests

```bash
pnpm test services/event-log-svc
```

### Integration Tests

Integration tests require a test database:

```bash
# Set up test database
export TEST_DB_NAME=test_event_log
pnpm test:integration services/event-log-svc
```

### Coverage

```bash
pnpm test:coverage services/event-log-svc
```

## Security

### Authentication & Authorization

- JWT-based authentication on all protected endpoints
- Integration with `@intterra/authz` for fine-grained permissions
- Tenant isolation enforcement at database level

### Data Protection

- Field-level encryption for PII (planned)
- Audit trails for all data access
- GDPR/CCPA compliance automation (planned)

### Rate Limiting

- 1000 requests per minute per user
- Burst allowance for high-traffic scenarios

## Monitoring

### Health Checks

- `/health` - Basic service status
- `/health/ready` - Database connectivity check
- `/health/live` - Process liveness check

### Metrics (Planned)

- Request/response metrics
- Database performance metrics
- PII access audit metrics
- Compliance reporting metrics

### Logging

Structured JSON logging with correlation IDs:

```json
{
  "level": "info",
  "event": "event_log_created",
  "eventLogId": "uuid",
  "tenantId": "uuid",
  "service": "identity-svc",
  "correlationId": "uuid",
  "timestamp": "2025-09-29T10:15:30Z"
}
```

## Contributing

1. Follow the existing code patterns from `identity-svc` and `incident-svc`
2. Ensure comprehensive test coverage for new features
3. Update documentation for API changes
4. Validate authorization enforcement for all endpoints

## Roadmap

### Phase 1: Core Infrastructure ✅

- [x] Service scaffolding and basic APIs
- [x] Database schema and repositories
- [x] Authorization integration
- [x] Multi-tenant support

### Phase 2: Message Processing ✅

- [x] Azure Service Bus integration
- [x] Message validation and handling
- [x] Error handling and retry logic

### Phase 3: PII Protection 🚧

- [ ] Azure Key Vault integration
- [ ] Field-level encryption
- [ ] PII classification automation
- [ ] Data masking strategies

### Phase 4: Compliance Automation 🚧

- [ ] GDPR data subject rights
- [ ] CCPA compliance endpoints
- [ ] Automated data retention
- [ ] Breach detection and reporting

### Phase 5: Performance & Analytics 🚧

- [ ] Advanced aggregations
- [ ] Caching layer
- [ ] Read replicas support
- [ ] Performance monitoring

## License

Internal Intterra platform service - All rights reserved.
