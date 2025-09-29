# Event Log Service Implementation Guide

This guide provides step-by-step instructions for implementing the Event Log Service based on the requirements and specifications.

## Related Documents
- [Requirements Specification](./event-log-requirements.md)
- [Database Schema (dbdiagram.io)](./event-log-database-schema.dbml)
- [API Specification](./event-log-api-spec.md)

## Quick Start - Database Schema Visualization

To visualize the database schema:
1. Visit [dbdiagram.io](https://dbdiagram.io/d)
2. Copy the contents of `event-log-database-schema.dbml`
3. Paste into the editor to see the visual schema

## Implementation Phases

### Phase 1: Core Infrastructure Setup
1. **Service Scaffolding**
   - Create service directory structure following project conventions
   - Set up TypeScript configuration and build system
   - Configure Fastify server with health endpoints

2. **Database Setup**
   - PostgreSQL database creation
   - Run initial migrations for core tables
   - Set up connection pooling and configuration

3. **Basic Health Endpoints**
   - Implement `/health`, `/health/ready`, `/health/live`
   - Add basic logging and monitoring

### Phase 2: Event Storage & Retrieval
1. **Database Layer**
   - Implement Kysely schemas and repositories
   - Add comprehensive indexing strategy
   - Set up database migrations system

2. **Core Event API**
   - `GET /events` with filtering and pagination
   - `GET /events/{id}` for individual event retrieval
   - Input validation and error handling

3. **Performance Optimization**
   - Query optimization and caching
   - Connection pooling configuration
   - Database performance monitoring

### Phase 3: Message Processing
1. **Azure Service Bus Integration**
   - Subscribe to `eventlog.createLogRequest` topic
   - Implement message processing pipeline
   - Add retry logic and dead letter handling

2. **Event Processing**
   - Message validation and transformation
   - Duplicate detection and idempotency
   - Error handling and monitoring

### Phase 4: Analytics & Aggregations
1. **Aggregation System**
   - Implement `GET /events/aggregate` endpoint
   - Background aggregation processes
   - Cache management for performance

2. **Advanced Features**
   - Event type registry and validation
   - Tenant-specific retention policies
   - Data archival and cleanup processes

### Phase 5: Production Readiness
1. **Security & Compliance**
   - Authentication and authorization
   - Data encryption and PII handling
   - Audit logging and compliance features

2. **Monitoring & Operations**
   - Comprehensive metrics and alerting
   - Performance monitoring and SLAs
   - Documentation and runbooks

## Database Schema Implementation

### Core Tables Creation Order
1. `schema_migrations` - Migration tracking
2. `event_types` - Event type registry
3. `retention_policies` - Data retention rules  
4. `event_logs` - Main event storage (with partitioning)
5. `event_log_processing` - Message processing tracking
6. `event_aggregations` - Pre-computed analytics

### Key Database Features

#### Partitioning Strategy
```sql
-- Create parent table
CREATE TABLE event_logs_parent (LIKE event_logs INCLUDING ALL);

-- Create monthly partitions (example)
CREATE TABLE event_logs_2025_09 PARTITION OF event_logs_parent
FOR VALUES FROM ('2025-09-01') TO ('2025-10-01');

-- Set up automatic partition creation
SELECT partman.create_parent(
    p_parent_table => 'public.event_logs_parent',
    p_control => 'created_at',
    p_type => 'range',
    p_interval => 'monthly'
);
```

#### Essential Indexes
```sql
-- Multi-dimensional query indexes
CREATE INDEX CONCURRENTLY idx_event_logs_tenant_date 
ON event_logs (tenant_id, created_at DESC);

CREATE INDEX CONCURRENTLY idx_event_logs_user_date 
ON event_logs (user_id, created_at DESC);

-- Service and event type filtering
CREATE INDEX CONCURRENTLY idx_event_logs_service 
ON event_logs (service);

CREATE INDEX CONCURRENTLY idx_event_logs_event_type 
ON event_logs (event_type);

-- Correlation tracking
CREATE INDEX CONCURRENTLY idx_event_logs_correlation_id 
ON event_logs (correlation_id) WHERE correlation_id IS NOT NULL;

-- JSONB indexes for common event_data queries (add as needed)
CREATE INDEX CONCURRENTLY idx_event_logs_event_data_gin 
ON event_logs USING GIN (event_data);
```

## Service Architecture

### Directory Structure
```
services/event-log-svc/
├── package.json
├── tsconfig.json
├── Dockerfile
├── Dockerfile.migrations
├── main.ts
├── di.ts
├── service-name.ts
├── adapters/
│   ├── http/
│   │   ├── server.ts
│   │   ├── routes/
│   │   │   ├── events.ts
│   │   │   ├── health.ts
│   │   │   └── aggregations.ts
│   │   └── schemas/
│   │       ├── event-schemas.ts
│   │       └── query-schemas.ts
│   └── messaging/
│       ├── service-bus-consumer.ts
│       └── message-handlers/
│           └── create-log-handler.ts
├── app/
│   ├── use-cases/
│   │   ├── get-events.ts
│   │   ├── get-event-by-id.ts
│   │   ├── create-event-log.ts
│   │   └── get-aggregations.ts
│   └── services/
│       ├── event-service.ts
│       └── aggregation-service.ts
├── domain/
│   ├── entities/
│   │   ├── event-log.ts
│   │   ├── event-type.ts
│   │   └── retention-policy.ts
│   ├── value-objects/
│   │   ├── event-data.ts
│   │   └── date-range.ts
│   └── repositories/
│       ├── event-log-repository.ts
│       └── event-type-repository.ts
├── infrastructure/
│   ├── database/
│   │   ├── database.ts
│   │   ├── migrations/
│   │   └── schemas/
│   │       ├── event-logs-table.ts
│   │       ├── event-types-table.ts
│   │       └── retention-policies-table.ts
│   ├── messaging/
│   │   └── azure-service-bus.ts
│   └── repositories/
│       ├── kysely-event-log-repository.ts
│       └── kysely-event-type-repository.ts
└── tests/
    ├── unit/
    ├── integration/
    └── fixtures/
```

### Key Implementation Files

#### Event Log Entity (`domain/entities/event-log.ts`)
```typescript
export interface EventLog {
  id: string;
  userId: string;
  tenantId: string;
  service: string;
  eventType: string;
  eventData: Record<string, unknown>;
  correlationId?: string;
  sessionId?: string;
  ipAddress?: string;
  userAgent?: string;
  occurredAt: Date;
  createdAt: Date;
  createdBy: string;
}

export interface CreateEventLogRequest {
  userId: string;
  tenantId: string;
  service: string;
  eventType: string;
  eventData: Record<string, unknown>;
  correlationId?: string;
  sessionId?: string;
  ipAddress?: string;
  userAgent?: string;
  occurredAt: Date;
  createdBy: string;
}
```

#### Event Repository Interface (`domain/repositories/event-log-repository.ts`)
```typescript
export interface EventLogRepository {
  create(request: CreateEventLogRequest): Promise<EventLog>;
  findById(id: string, tenantId: string): Promise<EventLog | null>;
  findMany(criteria: EventSearchCriteria): Promise<PaginatedResult<EventLog>>;
  aggregate(criteria: AggregationCriteria): Promise<AggregationResult>;
}

export interface EventSearchCriteria {
  tenantId: string;
  userId?: string;
  service?: string;
  eventType?: string;
  fromDate?: Date;
  toDate?: Date;
  correlationId?: string;
  limit: number;
  cursor?: string;
  sortOrder: 'asc' | 'desc';
}
```

## Azure Service Bus Integration

### Message Consumer Setup
```typescript
// adapters/messaging/service-bus-consumer.ts
export class ServiceBusConsumer {
  constructor(
    private connectionString: string,
    private topicName: string,
    private subscriptionName: string,
    private messageHandler: CreateLogMessageHandler
  ) {}

  async start(): Promise<void> {
    const sbClient = new ServiceBusClient(this.connectionString);
    const receiver = sbClient.createReceiver(
      this.topicName,
      this.subscriptionName,
      { receiveMode: 'peekLock' }
    );

    receiver.subscribe({
      processMessage: async (message) => {
        try {
          await this.messageHandler.handle(message.body);
          await receiver.completeMessage(message);
        } catch (error) {
          await receiver.abandonMessage(message);
          throw error;
        }
      },
      processError: async (args) => {
        console.error('Service Bus error:', args.error);
      }
    });
  }
}
```

### Message Handler
```typescript
// adapters/messaging/message-handlers/create-log-handler.ts
export class CreateLogMessageHandler {
  constructor(private eventService: EventService) {}

  async handle(messageBody: unknown): Promise<void> {
    const request = this.validateMessage(messageBody);
    await this.eventService.createEventLog(request);
  }

  private validateMessage(body: unknown): CreateEventLogRequest {
    // Implement validation using Typebox schemas
    return Value.Decode(CreateEventLogMessageSchema, body);
  }
}
```

## API Implementation

### Event Routes (`adapters/http/routes/events.ts`)
```typescript
export async function eventRoutes(
  fastify: FastifyInstance,
  options: FastifyPluginOptions
): Promise<void> {
  
  // GET /events
  fastify.get('/events', {
    schema: {
      querystring: EventSearchQuerySchema,
      response: {
        200: EventListResponseSchema
      }
    }
  }, async (request, reply) => {
    const criteria = mapQueryToCriteria(request.query, request.user.tenantId);
    const result = await eventService.getEvents(criteria);
    return { success: true, data: result.data, pagination: result.pagination };
  });

  // GET /events/:id
  fastify.get('/events/:id', {
    schema: {
      params: EventIdParamsSchema,
      response: {
        200: EventResponseSchema,
        404: ErrorResponseSchema
      }
    }
  }, async (request, reply) => {
    const event = await eventService.getEventById(
      request.params.id,
      request.user.tenantId
    );
    
    if (!event) {
      reply.code(404);
      return { success: false, error: { code: 'NOT_FOUND', message: 'Event not found' } };
    }
    
    return { success: true, data: event };
  });
}
```

## Performance Considerations

### Database Optimization
1. **Connection Pooling**: Configure pgBouncer or native connection pooling
2. **Query Optimization**: Use EXPLAIN ANALYZE for query tuning
3. **Partitioning**: Implement time-based partitioning for large datasets
4. **Indexing**: Create composite indexes for common query patterns
5. **Read Replicas**: Use read replicas for analytics queries

### Caching Strategy
1. **Event Type Cache**: Cache event type registry data
2. **Aggregation Cache**: Pre-compute and cache common aggregations
3. **Query Result Cache**: Cache frequent query results with TTL
4. **Redis Integration**: Use Redis for distributed caching

### Message Processing
1. **Batch Processing**: Process multiple messages in batches
2. **Connection Reuse**: Reuse database connections across messages
3. **Async Processing**: Use async/await for non-blocking operations
4. **Circuit Breakers**: Implement circuit breakers for external dependencies

## Monitoring & Observability

### Metrics to Track
- **Throughput**: Events processed per second
- **Latency**: API response times and message processing latency
- **Error Rates**: Failed requests and message processing failures
- **Database Performance**: Query execution times and connection pool usage
- **Resource Usage**: Memory, CPU, and disk utilization

### Logging Strategy
```typescript
// Use structured logging with correlation IDs
logger.info({
  event: 'event_log_created',
  eventId: event.id,
  tenantId: event.tenantId,
  service: event.service,
  eventType: event.eventType,
  correlationId: event.correlationId,
  processingTimeMs: endTime - startTime
});
```

### Health Checks
Implement comprehensive health checks:
- Database connectivity and query performance
- Service Bus connectivity
- Memory and disk usage thresholds
- Dependency service availability

## Security Implementation

### Authentication & Authorization
```typescript
// JWT validation middleware
async function validateJWT(request: FastifyRequest, reply: FastifyReply) {
  try {
    const token = extractTokenFromHeader(request.headers.authorization);
    const decoded = jwt.verify(token, process.env.JWT_SECRET!);
    request.user = {
      id: decoded.sub,
      tenantId: decoded.tenant_id,
      roles: decoded.roles
    };
  } catch (error) {
    reply.code(401).send({ error: 'Invalid token' });
  }
}

// Tenant isolation
function ensureTenantAccess(userTenantId: string, requestedTenantId?: string) {
  if (requestedTenantId && requestedTenantId !== userTenantId) {
    throw new ForbiddenError('Access denied to tenant data');
  }
}
```

### Data Protection
- Encrypt sensitive data in `event_data` JSONB fields
- Implement field-level encryption for PII
- Use parameterized queries to prevent SQL injection
- Validate and sanitize all input data

## Testing Strategy

### Unit Tests
- Domain entity validation
- Use case business logic
- Repository implementations
- Message handling logic

### Integration Tests
- Database operations with test containers
- API endpoint testing
- Message processing workflows
- Authentication and authorization

### Performance Tests
- Load testing for high-throughput scenarios
- Database performance under various loads
- Message processing performance
- API response time validation

## Deployment

### Docker Configuration
```dockerfile
# Dockerfile
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production

FROM node:20-alpine AS runtime
WORKDIR /app
COPY --from=builder /app/node_modules ./node_modules
COPY dist ./dist
CMD ["node", "dist/main.js"]

HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
  CMD curl -f http://localhost:3003/health || exit 1
```

### Environment Configuration
```bash
# Production environment variables
DATABASE_URL=postgresql://user:pass@host:5432/eventlog
AZURE_SERVICE_BUS_CONNECTION_STRING=Endpoint=sb://...
JWT_SECRET=your-jwt-secret
LOG_LEVEL=info
PORT=3003
```

### Kubernetes Deployment
```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: event-log-svc
spec:
  replicas: 3
  selector:
    matchLabels:
      app: event-log-svc
  template:
    metadata:
      labels:
        app: event-log-svc
    spec:
      containers:
      - name: event-log-svc
        image: intterra/event-log-svc:latest
        ports:
        - containerPort: 3003
        env:
        - name: DATABASE_URL
          valueFrom:
            secretKeyRef:
              name: event-log-secrets
              key: database-url
        resources:
          requests:
            memory: "512Mi"
            cpu: "500m"
          limits:
            memory: "1Gi"
            cpu: "1000m"
        readinessProbe:
          httpGet:
            path: /health/ready
            port: 3003
          initialDelaySeconds: 10
          periodSeconds: 10
        livenessProbe:
          httpGet:
            path: /health/live
            port: 3003
          initialDelaySeconds: 30
          periodSeconds: 30
```

This implementation guide provides a comprehensive foundation for building the Event Log Service according to the specifications. Follow the phases sequentially for a structured development approach.