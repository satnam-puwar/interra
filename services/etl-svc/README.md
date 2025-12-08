# ETL Service

## Overview

The ETL Service is responsible for extracting, transforming, and loading (ETL) data from various external sources into the Horizon platform. It provides a flexible, configuration-driven approach to data integration with support for multiple data source types.

### Key Responsibilities

- **Extract**: Pull data from external sources (databases, web services, ESRI services, file storage)
- **Transform**: Apply field mappings and data transformations defined in integration profiles
- **Load**: Persist transformed data using Temporal activities of other services orchestrated by the ETL process. For batching and storing intermediate results, S3 will be utilized.
- **Orchestration**: Use Temporal workflows for reliable, fault-tolerant ETL processes
- **Configuration**: Manage integration profiles with field mappings and transformation rules

### Service Boundaries

- **Owns**: Integration profile configurations, field mappings, transformation rules, ETL orchestration
- **Uses**: Event Log service (audit trail), PostgreSQL (data persistence), Temporal (workflow orchestration)

---

## Architecture

This service follows Domain-Driven Design (DDD) principles with clean layer separation:

### Layer Structure

```
┌─────────────────────────────────────────────────────────────┐
│                        Adapters Layer                       │
│  (HTTP Server, Temporal Client, Temporal Worker)           │
├─────────────────────────────────────────────────────────────┤
│                        Features Layer                       │
│  (Use Cases with Mediator Pattern)                         │
├─────────────────────────────────────────────────────────────┤
│                        Domain Layer                         │
│  (Entities, Repository Interfaces, TypeBox Schemas)        │
├─────────────────────────────────────────────────────────────┤
│                     Infrastructure Layer                    │
│  (PostgreSQL Repositories, Temporal Workflows)             │
└─────────────────────────────────────────────────────────────┘
```

### Key Patterns

1. **Mediator Pattern**: All use cases execute through a centralized mediator with middleware (logging, timing, events)
2. **Repository Pattern**: Single `save` method pattern - domain entities control their state
3. **Dependency Injection**: Bootstrap wires all dependencies via constructor injection
4. **TypeBox Validation**: Runtime schema validation for configurations and transformations
5. **JSONB Storage**: Field mappings and transformations stored as validated JSONB in PostgreSQL

---

## Directory Structure

```
services/etl-svc/
├── adapters/                           # External interfaces
│   ├── http/
│   │   └── server.ts                   # Fastify HTTP server setup
│   └── worker/
│       └── worker.ts                   # Temporal worker setup
│
├── domain/                             # Core business domain
│   ├── entities/
│   │   └── integration-profile.entity.ts   # Integration profile with field mappings
│   ├── schemas/
│   │   ├── configuration.schemas.ts        # Data source and schedule configs
│   │   ├── data-source.schemas.ts          # Database, web service, ESRI, file configs
│   │   ├── field-mapping.schemas.ts        # Field mappings with 19 transformation types
│   │   └── schedule.schemas.ts             # Schedule configuration
│   ├── repositories/
│   │   └── integration-profile.repo.interface.ts
│   └── ports/
│       └── temporal-client.port.ts
│
├── features/                           # Business features
│   ├── health/                         # Health check endpoints
│   │   ├── get-liveliness/
│   │   │   ├── get-liveliness.route.ts
│   │   │   ├── get-liveliness.schema.ts
│   │   │   └── get-liveliness.use-case.ts
│   │   ├── get-ready/
│   │   │   ├── get-ready.route.ts
│   │   │   ├── get-ready.schema.ts
│   │   │   └── get-ready.use-case.ts
│   │   └── routes.ts
│   └── use-cases.ts                    # Use case registry
│
├── infrastructure/                     # Technical implementations
│   ├── database/
│   │   ├── database.ts                     # Kysely setup
│   │   ├── db-testcontainer.ts             # Test container setup
│   │   ├── migrations/
│   │   │   ├── V20251127.1__init.sql               # Initial schema
│   │   │   └── V20251127.2__integration_profiles.sql  # Integration profiles table
│   │   └── schemas/
│   │       ├── base-entity-table.ts
│   │       └── integration-profile.schema.ts
│   ├── repositories/
│   │   ├── integration-profile.repo.pg.ts
│   │   └── integration-profile.repo.pg.spec.ts  # Integration tests
│   └── temporal/
│       └── temporal-client.service.ts
│
├── bootstrap.ts                        # Dependency injection and mediator setup
├── config.ts                           # Configuration management
├── main.ts                             # Application entry point
├── service-name.ts                     # Service identifier
├── package.json
├── tsconfig.json
├── vitest.config.ts
├── Dockerfile
├── Dockerfile.migrations
└── README.md
```

---

## Data Model

### Integration Profile

The central entity that defines how data is extracted, transformed, and loaded:

```typescript
{
  id: UUID,
  tenantId: UUID,
  type: "cloud_pull",
  isActive: boolean,
  targetEntityType: "incident",
  shouldBatchEntities: boolean,
  
  // Data source configuration (one of):
  dataSourceType: "database" | "web_service" | "esri_service" | "file_location",
  dbConfig?: DatabaseConfig,          // PostgreSQL, MySQL, MSSQL, Oracle
  webServiceConfig?: WebServiceConfig, // REST/SOAP APIs
  esriConfig?: ESRIConfig,            // ArcGIS services
  fileLocationConfig?: FileLocationConfig, // SFTP, S3, Azure Storage
  
  // Schedule configuration
  scheduleType?: "interval" | "specific_time" | "one_time",
  scheduleConfig?: ScheduleConfig,
  
  // Field mappings with transformations (JSONB)
  fieldMappings?: [
    {
      sourcePath: string,
      destinationPath: string,
      transformations?: [
        {
          transformation: TransformationType,
          order: number,
          args: Record<string, unknown>
        }
      ]
    }
  ],
  
  // Workflow integration
  workflowId?: string,
  scheduleId?: string
}
```

### Transformation Types (19 total)

**String Transformations:**
- `Trim`, `Concatenate`, `Split`, `Substring`, `Replace`, `CaseTransform`

**Type Conversions:**
- `ToString`, `ToInteger`, `ToFloat`, `ToBoolean`

**Date/Time:**
- `ToDate`, `DateOffset`, `DateFormat`, `TimezoneConvert`

**Geospatial:**
- `GeocodeAddress`, `ReverseGeocode`, `DeriveDistrict`

**Conditional:**
- `DefaultValue`, `Coalesce`

Each transformation type has a strongly-typed schema with specific arguments validated by TypeBox.

---

## Configuration

### Environment Variables

```bash
# Server
NODE_ENV=development
PORT=3004
HOST=0.0.0.0

# Database
DATABASE_URL=postgresql://user:password@localhost:5432/horizon

# Temporal
TEMPORAL_ADDRESS=localhost:7233
TEMPORAL_NAMESPACE=default
TEMPORAL_TASK_QUEUE=etl-queue

# Event Log
EVENT_LOG_SERVICE_URL=http://localhost:3001

# Encryption (32-byte hex key)
ENCRYPTION_KEY=your-64-character-hex-encryption-key
```

---

## Development

### Prerequisites

- Node.js 22+
- pnpm 9+
- Docker & Docker Compose
- PostgreSQL 15+
- Temporal Server

### Setup

```bash
# Install dependencies
pnpm install

# Start dependencies
docker-compose up -d postgres temporal

# Run migrations
pnpm --filter @intterra/etl-svc migrate

# Start service in dev mode
pnpm --filter @intterra/etl-svc dev
```

### Testing

```bash
# Run all tests (including integration tests with Testcontainers)
pnpm --filter @intterra/etl-svc test

# Run specific test file
pnpm --filter @intterra/etl-svc test integration-profile.repo.pg.spec.ts

# Watch mode
pnpm --filter @intterra/etl-svc test:watch

# Coverage
pnpm --filter @intterra/etl-svc test:coverage
```

### Code Quality

```bash
# Lint
pnpm lint

# Type check
pnpm type-check

# Both
pnpm lint  # Also runs type-check
```

---

## Deployment

### Docker

```bash
# Build service image
docker build -t etl-svc:latest -f Dockerfile .

# Build migrations image
docker build -t etl-svc-migrations:latest -f Dockerfile.migrations .

# Run with Docker Compose
docker-compose --profile etl up
```

### Run Modes

The service supports independent operation of HTTP server and Temporal worker:

```bash
# Run both server and worker (default)
pnpm start

# Run HTTP server only
pnpm start -- --mode=server

# Run Temporal worker only
pnpm start -- --mode=worker
```

**Production Recommendation**: Deploy server and worker as separate deployments in Kubernetes for independent scaling and failure isolation.

---

## Key Design Decisions

### Why JSONB for Field Mappings?

Instead of separate `field_mappings` and `transformations` tables, we store them as JSONB:

**Benefits:**
- ✅ Atomic operations - entire config updated together
- ✅ No joins needed - single query retrieves complete profile
- ✅ TypeBox validation - strong typing at application layer
- ✅ Simpler code - one repository instead of three
- ✅ Better performance - GIN indexes on JSONB, no cascading deletes
- ✅ Easier versioning - entire config is one atomic unit

**Trade-offs:**
- ❌ Can't query individual transformations with SQL (but we don't need to)
- ❌ More data duplication (acceptable for this use case)

### Why Single `save()` Method?

Following DDD principles, repositories have one `save()` method instead of separate `create()`, `update()`, `delete()`:

**Benefits:**
- ✅ Domain entity controls its state via business methods (`activate()`, `deactivate()`, etc.)
- ✅ Repository is just a persistence mechanism
- ✅ Simpler interface and less coordination
- ✅ `touch()` method automatically handles audit fields

### Why Encrypted JSONB for Credentials?

Database passwords, API keys, and other credentials are encrypted before storing in JSONB:

**Benefits:**
- ✅ Credentials encrypted at rest
- ✅ Automatic encryption/decryption in repository
- ✅ Uses AES-256-GCM for strong encryption
- ✅ Per-service encryption keys

---

## Troubleshooting

### Service won't start
- Check `DATABASE_URL` is correct
- Verify Temporal server is running at `TEMPORAL_ADDRESS`
- Check logs for specific errors

### Tests failing
- Ensure Docker is running (Testcontainers needs it)
- Run `pnpm install` to update dependencies
- Check if port conflicts exist (tests use dynamic ports)

### Type errors
- Run `pnpm type-check` to see all errors
- Ensure all imports use correct paths with aliases (`@domain`, `@infrastructure`)

### ESLint errors
- Run `pnpm lint` to see errors
- Most can be auto-fixed with `pnpm lint --fix`
- Follow naming conventions: `camelCase` for variables, `UPPER_CASE` for constants
