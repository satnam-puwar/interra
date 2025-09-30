# Event Log Service Implementation Guide

This guide provides step-by-step instructions for implementing the Event Log Service based on the requirements and specifications.

## Related Documents
- [Requirements Specification](./event-log-requirements.md)
- [Database Schema (dbdiagram.io)](./event-log-database-schema.dbml)
- [API Specification](./event-log-api-spec.md)
- [PII Handling Strategy](./pii-handling-strategy.md)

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

### Phase 4: PII Protection & Compliance
1. **PII Classification System**
   - Implement automatic PII detection and classification
   - Configure classification rules and patterns
   - Integration with Azure ML classification service

2. **Field-Level Encryption**
   - Azure Key Vault integration for key management
   - Tenant-specific encryption key setup
   - Field-level encryption/decryption services

3. **Compliance Automation**
   - GDPR data subject rights endpoints
   - CCPA compliance automation
   - Data erasure and portability features

### Phase 5: Analytics & Aggregations
1. **Aggregation System**
   - Implement `GET /events/aggregate` endpoint
   - Background aggregation processes with PII protection
   - Cache management for performance

2. **Advanced Features**
   - Event type registry and validation
   - Tenant-specific retention policies
   - Data archival and cleanup processes

### Phase 6: Production Readiness
1. **Security & Compliance**
   - Authentication and authorization
   - PII breach detection and monitoring
   - Comprehensive audit logging

2. **Monitoring & Operations**
   - PII-specific metrics and alerting
   - Performance monitoring and SLAs
   - Documentation and runbooks

## Database Schema Implementation

### Core Tables Creation Order
1. `schema_migrations` - Migration tracking
2. `event_types` - Event type registry
3. `retention_policies` - Data retention rules  
4. `event_logs` - Main event storage (with partitioning and PII metadata)
5. `pii_access_log` - PII access audit trail
6. `pii_classification_rules` - PII classification configuration
7. `event_log_processing` - Message processing tracking
8. `event_aggregations` - Pre-computed analytics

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

-- PII-specific indexes
CREATE INDEX CONCURRENTLY idx_event_logs_pii_classification_gin
ON event_logs USING GIN (pii_classification);

CREATE INDEX CONCURRENTLY idx_pii_access_log_principal_date
ON pii_access_log (principal_id, accessed_at DESC);

CREATE INDEX CONCURRENTLY idx_pii_access_log_event_access_type
ON pii_access_log (event_id, access_type);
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
│   │   ├── server.spec.ts
│   │   ├── routes/
│   │   │   ├── events.route.ts
│   │   │   ├── events.route.spec.ts
│   │   │   ├── event-types.route.ts
│   │   │   ├── event-types.route.spec.ts
│   │   │   ├── health.route.ts
│   │   │   ├── health.route.spec.ts
│   │   │   ├── pii-management.route.ts
│   │   │   └── pii-management.route.spec.ts
│   │   ├── middleware/
│   │   │   ├── authorization.middleware.ts
│   │   │   ├── authorization.middleware.spec.ts
│   │   │   ├── tenant-validation.middleware.ts
│   │   │   └── tenant-validation.middleware.spec.ts
│   │   └── schemas/
│   │       ├── events.dto.ts
│   │       ├── events.dto.spec.ts
│   │       ├── event-types.dto.ts
│   │       └── event-types.dto.spec.ts
│   └── messaging/
│       ├── service-bus-consumer.ts
│       ├── service-bus-consumer.spec.ts
│       └── message-handlers/
│           ├── create-log-handler.ts
│           └── create-log-handler.spec.ts
├── app/
│   ├── use-cases/
│   │   ├── get-events.service.ts
│   │   ├── get-events.service.spec.ts
│   │   ├── get-event-by-id.service.ts
│   │   ├── get-event-by-id.service.spec.ts
│   │   ├── create-event-log.service.ts
│   │   ├── create-event-log.service.spec.ts
│   │   ├── manage-event-types.service.ts
│   │   ├── manage-event-types.service.spec.ts
│   │   ├── get-aggregations.service.ts
│   │   ├── get-aggregations.service.spec.ts
│   │   ├── process-erasure-request.service.ts
│   │   ├── process-erasure-request.service.spec.ts
│   │   ├── export-personal-data.service.ts
│   │   ├── export-personal-data.service.spec.ts
│   │   ├── classify-pii.service.ts
│   │   └── classify-pii.service.spec.ts
│   └── services/
│       ├── event.service.ts
│       ├── event.service.spec.ts
│       ├── event-type.service.ts
│       ├── event-type.service.spec.ts
│       ├── aggregation.service.ts
│       ├── aggregation.service.spec.ts
│       ├── pii-compliance.service.ts
│       ├── pii-compliance.service.spec.ts
│       ├── data-export.service.ts
│       ├── data-export.service.spec.ts
│       ├── erasure-request.service.ts
│       └── erasure-request.service.spec.ts
├── domain/
│   ├── entities/
│   │   ├── event-log.entity.ts
│   │   ├── event-log.entity.spec.ts
│   │   ├── event-type.entity.ts
│   │   ├── event-type.entity.spec.ts
│   │   ├── retention-policy.entity.ts
│   │   ├── retention-policy.entity.spec.ts
│   │   ├── pii-access-log.entity.ts
│   │   ├── pii-access-log.entity.spec.ts
│   │   ├── erasure-request.entity.ts
│   │   └── erasure-request.entity.spec.ts
│   ├── value-objects/
│   │   ├── event-data.ts
│   │   ├── event-data.spec.ts
│   │   ├── date-range.ts
│   │   └── date-range.spec.ts
│   └── repositories/
│       ├── event-log.repo.ts
│       ├── event-type.repo.ts
│       └── resource-permission.repo.ts
├── infrastructure/
│   ├── database/
│   │   ├── database.ts
│   │   ├── database.spec.ts
│   │   ├── migrations/
│   │   └── schemas/
│   │       ├── event-logs-table.ts
│   │       ├── event-types-table.ts
│   │       ├── retention-policies-table.ts
│   │       ├── resource-permissions-table.ts
│   │       ├── pii-access-log-table.ts
│   │       └── pii-classification-rules-table.ts
│   ├── messaging/
│   │   ├── azure-service-bus.ts
│   │   └── azure-service-bus.spec.ts
│   ├── authorization/
│   │   ├── authorization-client.ts
│   │   ├── authorization-client.spec.ts
│   │   ├── resource-factory.ts
│   │   └── resource-factory.spec.ts
│   ├── pii/
│   │   ├── pii-encryption.service.ts
│   │   ├── pii-encryption.service.spec.ts
│   │   ├── pii-classification.service.ts
│   │   ├── pii-classification.service.spec.ts
│   │   ├── azure-key-vault-client.ts
│   │   ├── azure-key-vault-client.spec.ts
│   │   ├── breach-detection.service.ts
│   │   └── breach-detection.service.spec.ts
│   └── repositories/
│       ├── kysely-event-log.repo.ts
│       ├── kysely-event-log.repo.spec.ts
│       ├── kysely-event-type.repo.ts
│       ├── kysely-event-type.repo.spec.ts
│       ├── kysely-resource-permission.repo.ts
│       ├── kysely-resource-permission.repo.spec.ts
│       ├── kysely-pii-access-log.repo.ts
│       └── kysely-pii-access-log.repo.spec.ts
└── tests/
    ├── integration/
    │   ├── api.integration.spec.ts
    │   ├── messaging.integration.spec.ts
    │   └── database.integration.spec.ts
    └── fixtures/
        ├── events.fixtures.ts
        ├── event-types.fixtures.ts
        └── principals.fixtures.ts
```

### Key Implementation Files

#### Authorization Integration (`infrastructure/authorization/authorization-client.ts`)
```typescript
import { IAuthorizationService, Principal, Resource } from '@intterra/authz';

export class EventLogAuthorizationClient {
  constructor(private authService: IAuthorizationService) {}

  async enforceEventRead(
    principal: Principal, 
    eventId?: string,
    tenantId?: string
  ): Promise<void> {
    const targetTenant = tenantId || principal.tenantId;
    const resource: Resource = {
      kind: 'event-log',
      id: eventId,
      tenant: targetTenant,
      service: 'event-log-svc'
    };
    
    await this.authService.enforceOrThrow(principal, 'read', resource, 'fine');
  }

  async enforceEventTypeManagement(
    principal: Principal, 
    action: 'create' | 'read' | 'update' | 'delete',
    eventTypeId?: string,
    tenantId?: string
  ): Promise<void> {
    const targetTenant = tenantId || principal.tenantId;
    const resource: Resource = {
      kind: 'event-type',
      id: eventTypeId,
      tenant: targetTenant,
      service: 'event-log-svc'
    };
    
    await this.authService.enforceOrThrow(principal, action, resource, 'fine');
  }

  async enforceAggregateAccess(
    principal: Principal,
    tenantId?: string
  ): Promise<void> {
    const targetTenant = tenantId || principal.tenantId;
    const resource: Resource = {
      kind: 'event-log',
      tenant: targetTenant,
      service: 'event-log-svc'
    };
    
    await this.authService.enforceOrThrow(principal, 'aggregate', resource, 'coarse');
  }
}
```

#### Principal Extraction Middleware (`adapters/http/middleware/authorization.middleware.ts`)
```typescript
import { FastifyRequest, FastifyReply } from 'fastify';
import { Principal } from '@intterra/authz';
import jwt from 'jsonwebtoken';

export interface AuthenticatedRequest extends FastifyRequest {
  principal: Principal;
}

export async function authorizationMiddleware(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  try {
    const token = extractTokenFromHeader(request.headers.authorization);
    const decoded = jwt.verify(token, process.env.JWT_SECRET!) as any;
    
    (request as AuthenticatedRequest).principal = {
      authenticated: true,
      userId: decoded.sub,
      tenantId: decoded.tenant_id
    };
  } catch (error) {
    reply.code(401).send({ 
      success: false, 
      error: { code: 'UNAUTHORIZED', message: 'Invalid or missing token' } 
    });
  }
}

function extractTokenFromHeader(authHeader?: string): string {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new Error('Missing Authorization header');
  }
  return authHeader.substring(7);
}
```

#### Tenant Resolution Middleware (`adapters/http/middleware/tenant-resolution.middleware.ts`)
```typescript
import { FastifyRequest, FastifyReply } from 'fastify';
import { AuthenticatedRequest } from './authorization.middleware';

export interface TenantAwareRequest extends AuthenticatedRequest {
  resolvedTenantId: string;
}

export async function tenantResolutionMiddleware(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  const authenticatedRequest = request as AuthenticatedRequest;
  const requestedTenantId = request.headers['x-tenant-id'] as string;
  
  // Use header tenant if provided, otherwise use principal's tenant
  const resolvedTenantId = requestedTenantId || authenticatedRequest.principal.tenantId;
  
  // Validate access to requested tenant (implement authorization logic)
  if (requestedTenantId && requestedTenantId !== authenticatedRequest.principal.tenantId) {
    // Check if user has cross-tenant access permissions
    const hasAccess = await checkCrossTenantAccess(
      authenticatedRequest.principal,
      requestedTenantId
    );
    
    if (!hasAccess) {
      reply.code(403).send({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Access denied to tenant resources' }
      });
      return;
    }
  }
  
  (request as TenantAwareRequest).resolvedTenantId = resolvedTenantId;
}

async function checkCrossTenantAccess(
  principal: Principal,
  requestedTenantId: string
): Promise<boolean> {
  // Implement cross-tenant access validation logic
  // This could check for admin roles, multi-tenant user permissions, etc.
  return false; // Default: only allow access to user's own tenant
}
```

#### Event Log Entity (`domain/entities/event-log.entity.ts`)
```typescript
export interface PIIClassification {
  field: string;
  level: 'direct' | 'quasi' | 'sensitive';
  category: string;
  maskingStrategy: 'hash' | 'tokenize' | 'redact' | 'anonymize';
}

export interface EncryptionMetadata {
  encryptedFields: string[];
  keyVersion: string;
  algorithm: 'A256GCM';
  tenantId: string;
}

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
  // PII-related fields
  piiClassification?: PIIClassification[];
  encryptionMetadata?: EncryptionMetadata;
  dataRetentionPolicyId?: string;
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

export interface PIIAccessLog {
  id: string;
  eventId: string;
  principalId: string;
  tenantId: string;
  accessType: 'read' | 'decrypt' | 'export' | 'erase';
  piiFields: string[];
  accessReason?: string;
  accessedAt: Date;
  ipAddress?: string;
  userAgent?: string;
}

export interface ErasureRequest {
  id: string;
  subjectId: string;
  tenantId: string;
  requestedBy: string;
  piiFields?: string[];
  legalBasis: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  createdAt: Date;
  completedAt?: Date;
  affectedEvents: string[];
}
```

#### Event Repository Interface (`domain/repositories/event-log.repo.ts`)
```typescript
import { Principal } from '@intterra/authz';

export interface EventLogRepository {
  create(request: CreateEventLogRequest, principal: Principal): Promise<EventLog>;
  findById(id: string, principal: Principal): Promise<EventLog | null>;
  findMany(criteria: EventSearchCriteria, principal: Principal): Promise<PaginatedResult<EventLog>>;
  aggregate(criteria: AggregationCriteria, principal: Principal): Promise<AggregationResult>;
}

export interface EventTypeRepository {
  create(request: CreateEventTypeRequest, principal: Principal): Promise<EventType>;
  findById(id: string, principal: Principal): Promise<EventType | null>;
  findMany(criteria: EventTypeSearchCriteria, principal: Principal): Promise<PaginatedResult<EventType>>;
  update(id: string, updates: Partial<EventType>, principal: Principal): Promise<EventType>;
  deactivate(id: string, principal: Principal): Promise<void>;
}
```

#### PII Encryption Service (`infrastructure/pii/pii-encryption.service.ts`)
```typescript
import { KeyClient, CryptographyClient } from '@azure/keyvault-keys';
import { DefaultAzureCredential } from '@azure/identity';
import { Principal } from '@intterra/authz';

export interface EncryptedValue {
  ciphertext: Uint8Array;
  keyVersion: string;
  encryptionContext: Record<string, string>;
  algorithm: string;
}

export class PIIEncryptionService {
  private keyVaultClient: KeyClient;
  private cryptoClients: Map<string, CryptographyClient> = new Map();
  
  constructor(
    private authService: IAuthorizationService
  ) {
    const credential = new DefaultAzureCredential();
    this.keyVaultClient = new KeyClient(
      process.env.AZURE_KEY_VAULT_URL!,
      credential
    );
  }
  
  async encryptField(
    value: string, 
    fieldType: string, 
    tenantId: string
  ): Promise<EncryptedValue> {
    const keyName = `${process.env.PII_ENCRYPTION_KEY_NAME}-${tenantId}`;
    const key = await this.keyVaultClient.getKey(keyName);
    
    const cryptoClient = new CryptographyClient(
      key.id!, 
      new DefaultAzureCredential()
    );
    
    const encryptionContext = {
      tenant: tenantId,
      field: fieldType,
      timestamp: Date.now().toString()
    };
    
    const plaintext = Buffer.from(value, 'utf8');
    const encryptResult = await cryptoClient.encrypt(
      'A256GCM',
      plaintext,
      { 
        additionalAuthenticatedData: Buffer.from(
          JSON.stringify(encryptionContext)
        ) 
      }
    );
    
    return {
      ciphertext: encryptResult.result,
      keyVersion: key.properties.version!,
      encryptionContext,
      algorithm: 'A256GCM'
    };
  }
  
  async decryptField(
    encryptedValue: EncryptedValue,
    principal: Principal
  ): Promise<string> {
    // Verify principal has permission to decrypt
    await this.authService.enforceOrThrow(
      principal, 
      'decrypt', 
      { 
        kind: 'pii-data', 
        tenant: encryptedValue.encryptionContext.tenant,
        field: encryptedValue.encryptionContext.field
      }
    );
    
    const keyName = `${process.env.PII_ENCRYPTION_KEY_NAME}-${encryptedValue.encryptionContext.tenant}`;
    const key = await this.keyVaultClient.getKey(
      keyName, 
      { version: encryptedValue.keyVersion }
    );
    
    const cryptoClient = new CryptographyClient(
      key.id!, 
      new DefaultAzureCredential()
    );
    
    const decryptResult = await cryptoClient.decrypt(
      encryptedValue.algorithm,
      encryptedValue.ciphertext,
      { 
        additionalAuthenticatedData: Buffer.from(
          JSON.stringify(encryptedValue.encryptionContext)
        ) 
      }
    );
    
    return decryptResult.result.toString('utf8');
  }
}
```

#### Event Service with Authorization (`app/services/event.service.ts`)
```typescript
import { IAuthorizationService, Principal, Resource } from '@intterra/authz';
import { EventLogRepository } from '../../domain/repositories/event-log.repo';
import { EventLogAuthorizationClient } from '../../infrastructure/authorization/authorization-client';
import { PIIEncryptionService } from '../../infrastructure/pii/pii-encryption.service';
import { PIIClassificationService } from '../../infrastructure/pii/pii-classification.service';

export class EventService {
  constructor(
    private eventLogRepository: EventLogRepository,
    private authorizationClient: EventLogAuthorizationClient,
    private piiEncryption: PIIEncryptionService,
    private piiClassification: PIIClassificationService
  ) {}

  async getEvents(
    criteria: EventSearchCriteria, 
    principal: Principal,
    tenantId?: string,
    piiLevel: 'masked' | 'partial' | 'decrypted' = 'masked'
  ): Promise<PaginatedResult<EventLog>> {
    const targetTenant = tenantId || principal.tenantId;
    
    // Enforce authorization
    await this.authorizationClient.enforceEventRead(
      principal, 
      targetTenant
    );
    
    // Get events from repository
    const events = await this.eventLogRepository.findMany(
      { ...criteria, tenantId: targetTenant }, 
      principal
    );
    
    // Apply PII handling based on requested level
    const processedEvents = await Promise.all(
      events.data.map(event => 
        this.applyPIIHandling(event, principal, piiLevel)
      )
    );
    
    return {
      ...events,
      data: processedEvents
    };
  }
  
  private async applyPIIHandling(
    event: EventLog,
    principal: Principal,
    piiLevel: string
  ): Promise<EventLog> {
    if (!event.piiClassification || piiLevel === 'masked') {
      return this.maskPIIFields(event);
    }
    
    if (piiLevel === 'decrypted') {
      return this.decryptPIIFields(event, principal);
    }
    
    // Partial decryption based on permissions
    return this.applyPartialDecryption(event, principal);
  }
  
  private async maskPIIFields(event: EventLog): Promise<EventLog> {
    // Apply masking strategies based on PII classification
    const maskedEventData = { ...event.eventData };
    
    if (event.piiClassification) {
      for (const piiField of event.piiClassification) {
        if (maskedEventData[piiField.field]) {
          maskedEventData[piiField.field] = this.applyMasking(
            maskedEventData[piiField.field] as string,
            piiField.maskingStrategy
          );
        }
      }
    }
    
    return {
      ...event,
      eventData: maskedEventData
    };
  }
  
  private applyMasking(value: string, strategy: string): string {
    switch (strategy) {
      case 'hash':
        return `***${value.slice(-4)}`;
      case 'redact':
        return '[REDACTED]';
      case 'tokenize':
        return `TOKEN_${Buffer.from(value).toString('base64').slice(0, 8)}`;
      case 'anonymize':
        return '[ANONYMIZED]';
      default:
        return '[MASKED]';
    }
  }
}
```
```typescript
import { IAuthorizationService, Principal, Resource } from '@intterra/authz';
import { EventLogRepository } from '../../domain/repositories/event-log.repo';
import { EventLogAuthorizationClient } from '../../infrastructure/authorization/authorization-client';

export class EventService {
  constructor(
    private eventLogRepository: EventLogRepository,
    private authorizationClient: EventLogAuthorizationClient
  ) {}

  async getEvents(
    criteria: EventSearchCriteria, 
    principal: Principal,
    tenantId?: string
  ): Promise<PaginatedResult<EventLog>> {
    const targetTenant = tenantId || principal.tenantId;
    
    // Enforce coarse-grained authorization
    await this.authorizationClient.enforceEventRead(principal, undefined, targetTenant);
    
    // Ensure tenant isolation
    const tenantScopedCriteria = {
      ...criteria,
      tenantId: targetTenant
    };
    
    return await this.eventLogRepository.findMany(tenantScopedCriteria, principal);
  }

  async getEventById(
    id: string, 
    principal: Principal,
    tenantId?: string
  ): Promise<EventLog | null> {
    const targetTenant = tenantId || principal.tenantId;
    
    // Enforce fine-grained authorization for specific event
    await this.authorizationClient.enforceEventRead(principal, id, targetTenant);
    
    return await this.eventLogRepository.findById(id, principal);
  }

  async getAggregations(
    criteria: AggregationCriteria,
    principal: Principal,
    tenantId?: string
  ): Promise<AggregationResult> {
    const targetTenant = tenantId || principal.tenantId;
    
    await this.authorizationClient.enforceAggregateAccess(principal, targetTenant);
    
    const tenantScopedCriteria = {
      ...criteria,
      tenantId: targetTenant
    };
    
    return await this.eventLogRepository.aggregate(tenantScopedCriteria, principal);
  }

  async createEventLog(
    request: CreateEventLogRequest, 
    principal: Principal
  ): Promise<EventLog> {
    // For event creation, always use the principal's tenant unless explicitly authorized
    // for cross-tenant operations
    const targetTenant = principal.tenantId;
    
    const eventLogRequest = {
      ...request,
      tenantId: targetTenant
    };
    
    return await this.eventLogRepository.create(eventLogRequest, principal);
  }
}
```

#### Event Type Service (`app/services/event-type.service.ts`)
```typescript
export class EventTypeService {
  constructor(
    private eventTypeRepository: EventTypeRepository,
    private authorizationClient: EventLogAuthorizationClient
  ) {}

  async createEventType(
    request: CreateEventTypeRequest,
    principal: Principal,
    tenantId?: string
  ): Promise<EventType> {
    const targetTenant = tenantId || principal.tenantId;
    
    await this.authorizationClient.enforceEventTypeManagement(
      principal, 
      'create', 
      undefined, 
      targetTenant
    );
    
    const eventTypeRequest = {
      ...request,
      tenantId: targetTenant,
      createdBy: principal.userId
    };
    
    return await this.eventTypeRepository.create(eventTypeRequest, principal);
  }

  async getEventTypes(
    criteria: EventTypeSearchCriteria,
    principal: Principal,
    tenantId?: string
  ): Promise<PaginatedResult<EventType>> {
    const targetTenant = tenantId || principal.tenantId;
    
    await this.authorizationClient.enforceEventTypeManagement(
      principal, 
      'read', 
      undefined, 
      targetTenant
    );
    
    const tenantScopedCriteria = {
      ...criteria,
      tenantId: targetTenant
    };
    
    return await this.eventTypeRepository.findMany(tenantScopedCriteria, principal);
  }

  async updateEventType(
    id: string,
    updates: Partial<EventType>,
    principal: Principal,
    tenantId?: string
  ): Promise<EventType> {
    const targetTenant = tenantId || principal.tenantId;
    
    await this.authorizationClient.enforceEventTypeManagement(
      principal, 
      'update', 
      id, 
      targetTenant
    );
    
    return await this.eventTypeRepository.update(id, updates, principal);
  }

  async deactivateEventType(
    id: string, 
    principal: Principal,
    tenantId?: string
  ): Promise<void> {
    const targetTenant = tenantId || principal.tenantId;
    
    await this.authorizationClient.enforceEventTypeManagement(
      principal, 
      'delete', 
      id, 
      targetTenant
    );
    
    return await this.eventTypeRepository.deactivate(id, principal);
  }
}
```

#### Header Schema Definitions (`adapters/http/schemas/headers.dto.ts`)
```typescript
import { Type } from '@sinclair/typebox';

export const TenantHeaderSchema = Type.Object({
  'x-tenant-id': Type.Optional(Type.String({
    format: 'uuid',
    description: 'Optional tenant UUID. If not provided, uses authenticated user\'s tenant.'
  }))
});

export const EventIdParamsSchema = Type.Object({
  id: Type.String({
    format: 'uuid',
    description: 'Event UUID'
  })
});

export const EventTypeIdParamsSchema = Type.Object({
  id: Type.String({
    format: 'uuid',
    description: 'Event type UUID'
  })
});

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

#### Event Routes (`adapters/http/routes/events.route.ts`)
```typescript
import { FastifyInstance, FastifyPluginOptions } from 'fastify';
import { TenantAwareRequest } from '../middleware/tenant-resolution.middleware';
import { EventLogAuthorizationClient } from '../../infrastructure/authorization/authorization-client';

export async function eventRoutes(
  fastify: FastifyInstance,
  options: {
    eventService: EventService;
    authClient: EventLogAuthorizationClient;
  }
): Promise<void> {
  
  // GET /events
  fastify.get('/events', {
    preHandler: [authorizationMiddleware, tenantResolutionMiddleware],
    schema: {
      headers: TenantHeaderSchema,
      querystring: EventSearchQuerySchema,
      response: {
        200: EventListResponseSchema
      }
    }
  }, async (request, reply) => {
    const tenantAwareRequest = request as TenantAwareRequest;
    
    // Enforce coarse-grained authorization with resolved tenant
    await options.authClient.enforceEventRead(
      tenantAwareRequest.principal,
      tenantAwareRequest.resolvedTenantId
    );
    
    const criteria = mapQueryToCriteria(
      request.query, 
      tenantAwareRequest.resolvedTenantId
    );
    const result = await options.eventService.getEvents(
      criteria, 
      tenantAwareRequest.principal,
      tenantAwareRequest.resolvedTenantId
    );
    
    return { success: true, data: result.data, pagination: result.pagination };
  });

  // GET /events/:id
  fastify.get('/events/:id', {
    preHandler: [authorizationMiddleware, tenantResolutionMiddleware],
    schema: {
      headers: TenantHeaderSchema,
      params: EventIdParamsSchema,
      response: {
        200: EventResponseSchema,
        404: ErrorResponseSchema
      }
    }
  }, async (request, reply) => {
    const tenantAwareRequest = request as TenantAwareRequest;
    
    // Enforce fine-grained authorization for specific event
    await options.authClient.enforceEventRead(
      tenantAwareRequest.principal, 
      request.params.id,
      tenantAwareRequest.resolvedTenantId
    );
    
    const event = await options.eventService.getEventById(
      request.params.id,
      tenantAwareRequest.principal,
      tenantAwareRequest.resolvedTenantId
    );
    
    if (!event) {
      reply.code(404);
      return { success: false, error: { code: 'NOT_FOUND', message: 'Event not found' } };
    }
    
    return { success: true, data: event };
  });

  // GET /events/aggregate
  fastify.get('/events/aggregate', {
    preHandler: [authorizationMiddleware, tenantResolutionMiddleware],
    schema: {
      headers: TenantHeaderSchema,
      querystring: AggregationQuerySchema,
      response: {
        200: AggregationResponseSchema
      }
    }
  }, async (request, reply) => {
    const tenantAwareRequest = request as TenantAwareRequest;
    
    await options.authClient.enforceAggregateAccess(
      tenantAwareRequest.principal,
      tenantAwareRequest.resolvedTenantId
    );
    
    const result = await options.eventService.getAggregations(
      request.query,
      tenantAwareRequest.principal,
      tenantAwareRequest.resolvedTenantId
    );
    
    return { success: true, data: result };
  });
}
```

#### Event Type Routes (`adapters/http/routes/event-types.route.ts`)
```typescript
export async function eventTypeRoutes(
  fastify: FastifyInstance,
  options: {
    eventTypeService: EventTypeService;
    authClient: EventLogAuthorizationClient;
  }
): Promise<void> {

  // POST /event-types
  fastify.post('/event-types', {
    preHandler: [authorizationMiddleware, tenantResolutionMiddleware],
    schema: {
      headers: TenantHeaderSchema,
      body: CreateEventTypeSchema,
      response: {
        201: EventTypeResponseSchema
      }
    }
  }, async (request, reply) => {
    const tenantAwareRequest = request as TenantAwareRequest;
    
    await options.authClient.enforceEventTypeManagement(
      tenantAwareRequest.principal,
      'create',
      undefined,
      tenantAwareRequest.resolvedTenantId
    );
    
    const eventType = await options.eventTypeService.createEventType(
      request.body,
      tenantAwareRequest.principal,
      tenantAwareRequest.resolvedTenantId
    );
    
    reply.code(201);
    return { success: true, data: eventType };
  });

  // GET /event-types
  fastify.get('/event-types', {
    preHandler: [authorizationMiddleware, tenantResolutionMiddleware],
    schema: {
      headers: TenantHeaderSchema,
      querystring: EventTypeQuerySchema,
      response: {
        200: EventTypeListResponseSchema
      }
    }
  }, async (request, reply) => {
    const tenantAwareRequest = request as TenantAwareRequest;
    
    await options.authClient.enforceEventTypeManagement(
      tenantAwareRequest.principal,
      'read',
      undefined,
      tenantAwareRequest.resolvedTenantId
    );
    
    const result = await options.eventTypeService.getEventTypes(
      request.query,
      tenantAwareRequest.principal,
      tenantAwareRequest.resolvedTenantId
    );
    
    return { success: true, data: result.data, pagination: result.pagination };
  });

  // PUT /event-types/:id
  fastify.put('/event-types/:id', {
    preHandler: [authorizationMiddleware, tenantResolutionMiddleware],
    schema: {
      headers: TenantHeaderSchema,
      params: EventTypeIdParamsSchema,
      body: UpdateEventTypeSchema,
      response: {
        200: EventTypeResponseSchema
      }
    }
  }, async (request, reply) => {
    const tenantAwareRequest = request as TenantAwareRequest;
    
    await options.authClient.enforceEventTypeManagement(
      tenantAwareRequest.principal,
      'update',
      request.params.id,
      tenantAwareRequest.resolvedTenantId
    );
    
    const eventType = await options.eventTypeService.updateEventType(
      request.params.id,
      request.body,
      tenantAwareRequest.principal,
      tenantAwareRequest.resolvedTenantId
    );
    
    return { success: true, data: eventType };
  });

  // DELETE /event-types/:id
  fastify.delete('/event-types/:id', {
    preHandler: [authorizationMiddleware, tenantResolutionMiddleware],
    schema: {
      headers: TenantHeaderSchema,
      params: EventTypeIdParamsSchema,
      response: {
        204: { type: 'null' }
      }
    }
  }, async (request, reply) => {
    const tenantAwareRequest = request as TenantAwareRequest;
    
    await options.authClient.enforceEventTypeManagement(
      tenantAwareRequest.principal,
      'delete',
      request.params.id,
      tenantAwareRequest.resolvedTenantId
    );
    
    await options.eventTypeService.deactivateEventType(
      request.params.id,
      tenantAwareRequest.principal,
      tenantAwareRequest.resolvedTenantId
    );
    
    reply.code(204).send();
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
- **PII-Specific Metrics**:
  - `pii_events_processed_total{tenant_id, pii_level, encryption_status}`
  - `pii_access_requests_total{principal_id, tenant_id, access_level}`
  - `pii_encryption_errors_total{tenant_id, error_type}`
  - `pii_breach_risk_score{tenant_id, risk_level}`
  - `pii_compliance_requests_total{request_type, status, tenant_id}`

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

### Co-located Testing Approach
All test files are placed next to the modules they test using `.spec.ts` suffix:

#### Unit Tests (Co-located)
```typescript
// domain/entities/event-log.entity.spec.ts
import { EventLog } from './event-log.entity';

describe('EventLog Entity', () => {
  it('should validate required fields', () => {
    // Test entity validation logic
  });
  
  it('should handle event data serialization', () => {
    // Test JSON serialization/deserialization
  });
});

// app/services/event.service.spec.ts
import { EventService } from './event.service';
import { createMockPrincipal } from '../../tests/fixtures/principals.fixtures';

describe('EventService', () => {
  let service: EventService;
  let mockAuthClient: jest.Mocked<EventLogAuthorizationClient>;
  
  beforeEach(() => {
    mockAuthClient = createMockAuthorizationClient();
    service = new EventService(mockRepository, mockAuthClient);
  });
  
  it('should enforce authorization before retrieving events', async () => {
    const principal = createMockPrincipal();
    await service.getEvents(criteria, principal);
    
    expect(mockAuthClient.enforceEventRead).toHaveBeenCalledWith(principal);
  });
});

// infrastructure/repositories/kysely-event-log.repo.spec.ts
import { KyselyEventLogRepository } from './kysely-event-log.repo';
import { createTestDatabase } from '../../tests/fixtures/database.fixtures';

describe('KyselyEventLogRepository', () => {
  let repository: KyselyEventLogRepository;
  let testDb: TestDatabase;
  
  beforeEach(async () => {
    testDb = await createTestDatabase();
    repository = new KyselyEventLogRepository(testDb.client);
  });
  
  it('should enforce tenant isolation in queries', async () => {
    const principal = createMockPrincipal({ tenantId: 'tenant-1' });
    const events = await repository.findMany(criteria, principal);
    
    // Verify all returned events belong to the correct tenant
    events.data.forEach(event => {
      expect(event.tenantId).toBe('tenant-1');
    });
  });
});
```

#### Integration Tests
```typescript
// tests/integration/api.integration.spec.ts
import { buildTestServer } from '../fixtures/server.fixtures';
import { createMockPrincipal } from '../fixtures/principals.fixtures';

describe('Event Log API Integration', () => {
  let server: FastifyInstance;
  let authToken: string;
  
  beforeEach(async () => {
    server = await buildTestServer();
    authToken = generateTestJWT(createMockPrincipal());
  });
  
  describe('GET /events/:tenantId', () => {
    it('should return events for authorized tenant', async () => {
      const response = await server.inject({
        method: 'GET',
        url: '/events/tenant-123',
        headers: {
          authorization: `Bearer ${authToken}`
        }
      });
      
      expect(response.statusCode).toBe(200);
      expect(response.json().success).toBe(true);
    });
    
    it('should reject access to different tenant', async () => {
      const response = await server.inject({
        method: 'GET',
        url: '/events/different-tenant',
        headers: {
          authorization: `Bearer ${authToken}`
        }
      });
      
      expect(response.statusCode).toBe(403);
    });
  });
});
```

### Test Fixtures and Utilities
```typescript
// tests/fixtures/principals.fixtures.ts
import { Principal } from '@intterra/authz';

export function createMockPrincipal(overrides?: Partial<Principal>): Principal {
  return {
    authenticated: true,
    userId: 'user-123',
    tenantId: 'tenant-123',
    ...overrides
  };
}

// tests/fixtures/events.fixtures.ts
export function createMockEventLog(overrides?: Partial<EventLog>): EventLog {
  return {
    id: 'event-123',
    userId: 'user-123',
    tenantId: 'tenant-123',
    service: 'test-service',
    eventType: 'test.event',
    eventData: { test: true },
    occurredAt: new Date(),
    createdAt: new Date(),
    createdBy: 'test-service',
    ...overrides
  };
}
```

### Authorization Testing
- Mock `IAuthorizationService` for unit tests
- Test authorization middleware with different user roles
- Verify tenant isolation across all operations
- Test fine-grained permissions for specific resources
- Validate coarse-grained permissions at endpoint level

### PII Protection Testing
```typescript
// infrastructure/pii/pii-encryption.service.spec.ts
import { PIIEncryptionService } from './pii-encryption.service';
import { createMockPrincipal } from '../../tests/fixtures/principals.fixtures';

describe('PIIEncryptionService', () => {
  let service: PIIEncryptionService;
  
  beforeEach(() => {
    // Mock Azure Key Vault client
    service = new PIIEncryptionService(mockAuthService);
  });
  
  it('should encrypt PII fields with tenant-specific keys', async () => {
    const encrypted = await service.encryptField(
      'user@example.com',
      'email',
      'tenant-123'
    );
    
    expect(encrypted.ciphertext).toBeDefined();
    expect(encrypted.encryptionContext.tenant).toBe('tenant-123');
    expect(encrypted.algorithm).toBe('A256GCM');
  });
  
  it('should enforce authorization before decryption', async () => {
    const principal = createMockPrincipal({ tenantId: 'tenant-123' });
    const encrypted = createMockEncryptedValue();
    
    await expect(
      service.decryptField(encrypted, principal)
    ).rejects.toThrow('Insufficient permissions');
  });
});

// app/services/pii-compliance.service.spec.ts
describe('PIIComplianceService', () => {
  it('should process GDPR erasure requests', async () => {
    const request = createMockErasureRequest();
    const principal = createMockPrincipal();
    
    const result = await service.processErasureRequest(request, principal);
    
    expect(result.status).toBe('completed');
    expect(result.affectedEvents.length).toBeGreaterThan(0);
  });
  
  it('should export personal data in compliant format', async () => {
    const export = await service.exportPersonalData(
      'user-123',
      createMockPrincipal(),
      'json'
    );
    
    expect(export.format).toBe('json');
    expect(export.data).toBeDefined();
    expect(export.auditTrail).toBeDefined();
  });
});
```

### Performance Tests
- Load testing for high-throughput scenarios
- Database performance under various loads
- Message processing performance with authorization overhead
- API response time validation including authorization checks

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
AUTHORIZATION_SERVICE_URL=https://authz-svc.intterra.io
AUTHORIZATION_SERVICE_TIMEOUT=5000
LOG_LEVEL=info
PORT=3003

# Authorization configuration
ENFORCER_DRIVER=pg
AUTHZ_MODEL_PATH=/app/config/authz-model.conf
AUTHZ_POLICY_PATH=/app/config/authz-policy.csv

# PII Protection configuration
AZURE_KEY_VAULT_URL=https://event-log-pii-kv.vault.azure.net/
PII_ENCRYPTION_KEY_NAME=event-log-pii-key
PII_KEY_ROTATION_DAYS=90

# PII Classification
PII_AUTO_CLASSIFICATION_ENABLED=true
PII_CLASSIFICATION_MODEL_ENDPOINT=https://ml-classifier.intterra.io

# Compliance
GDPR_MODE_ENABLED=true
CCPA_MODE_ENABLED=true
PII_BREACH_NOTIFICATION_WEBHOOK=https://compliance.intterra.io/breach-alert

# Audit
PII_ACCESS_AUDIT_ENABLED=true
PII_ACCESS_LOG_RETENTION_DAYS=2555  # 7 years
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

## Conclusion

This implementation guide provides a comprehensive foundation for building the Event Log Service with enterprise-grade PII protection and compliance automation. The implementation includes:

### Key Features Delivered
- **Comprehensive PII Protection**: Field-level encryption with Azure Key Vault integration
- **Compliance Automation**: GDPR and CCPA data subject rights with automated workflows
- **Security by Design**: Fine-grained authorization with audit trails for all PII operations
- **Breach Detection**: Real-time monitoring and risk assessment for PII access patterns
- **Scalable Architecture**: Microservice design with horizontal scaling capabilities

### Integration Points
- All PII handling components integrate seamlessly with the existing authorization system
- Azure-native approach leverages managed identity and Key Vault for secure operations
- Comprehensive audit trails support compliance reporting and breach investigation
- Co-located testing ensures all PII protection features are thoroughly validated

### Next Steps
1. Follow the implementation phases sequentially for structured development
2. Set up Azure Key Vault and managed identity infrastructure first
3. Implement core PII classification and encryption services
4. Add compliance endpoints and automation workflows
5. Configure comprehensive monitoring and alerting

Refer to the [PII Handling Strategy](./pii-handling-strategy.md) document for detailed technical specifications and compliance requirements.