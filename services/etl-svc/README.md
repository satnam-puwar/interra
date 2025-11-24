# ETL Service

## Overview

The ETL Service is responsible for extracting, transforming, and loading (ETL) data from various external sources into the Horizon platform's Operational Data Store (ODS). It provides a flexible, configuration-driven approach to data integration with support for multiple data source types.

**Current Status**: This is PR #1 - Service Skeleton & Infrastructure Setup. Domain logic and features will be added in subsequent PRs.

### Key Responsibilities

- **Extract**: Pull data from external sources (APIs, databases, file systems, cloud storage)
- **Transform**: Apply field mappings, data transformations, and validation rules
- **Load**: Persist transformed data into the ODS with proper entity relationships
- **Orchestration**: Use Temporal workflows for reliable, fault-tolerant ETL processes
- **Configuration**: Manage integration profiles that define how data is processed

### Service Boundaries

- **Owns**: Integration configurations, field mappings, transformation rules, ETL orchestration
- **Uses**: Event Log service (for audit trail), ODS database (for data storage), Temporal (for workflow orchestration)

---

## Architecture

This service follows Clean Architecture principles with clear separation of concerns:

### Layer Structure

```
┌─────────────────────────────────────────────────────────────┐
│                        Adapters Layer                       │
│  (HTTP Server, Temporal Client, Temporal Worker)           │
├─────────────────────────────────────────────────────────────┤
│                        Features Layer                       │
│  (Use Cases, Route Handlers, Business Logic)               │
├─────────────────────────────────────────────────────────────┤
│                        Domain Layer                         │
│  (Entities, Repositories Interfaces, Schemas)              │
├─────────────────────────────────────────────────────────────┤
│                     Infrastructure Layer                    │
│  (Database, Repositories, Temporal Workflows/Activities)   │
└─────────────────────────────────────────────────────────────┘
```

### Component Interactions

```
HTTP Request → Fastify Server → Route Handler → Use Case → Repository → Database
                                      ↓
                                  Mediator (with middleware: logging, timing, events)
                                      ↓
                                Event Log Service

Temporal Schedule → Workflow → Activities → Repository → Database
                       ↓                         ↓
                   Orchestration            Extract/Transform/Load
```

### Key Patterns

1. **Mediator Pattern**: All use cases go through a centralized mediator for consistent middleware execution
2. **Repository Pattern**: Domain defines interfaces, infrastructure provides PostgreSQL implementations
3. **Dependency Injection**: Bootstrap creates and wires all dependencies into a DI container
4. **Event Sourcing**: Use cases emit domain events that are published to the event log
5. **Workflow-based ETL**: Temporal workflows coordinate long-running, fault-tolerant ETL processes

---

## Directory Structure

```
services/etl-svc/
├── adapters/                           # External interfaces
│   ├── http/
│   │   └── server.ts                   # Fastify HTTP server setup
│   ├── temporal-client/
│   │   └── temporal-client.service.ts  # Temporal client wrapper
│   └── temporal-worker/
│       └── worker.ts                   # Temporal worker setup
│
├── domain/                             # Core business domain (PR #2)
│   ├── entities/                       # Domain entities with business logic
│   │   └── index.ts                    # Placeholder for PR #2
│   ├── schemas/                        # TypeBox validation schemas
│   │   └── index.ts                    # Placeholder for PR #2
│   └── repositories/                   # Repository interfaces
│       └── index.ts                    # Placeholder for PR #2
│
├── features/                           # Business features / use cases
│   ├── health/                         # Health check endpoints (complete)
│   │   ├── check-health/
│   │   │   ├── check-health.route.ts
│   │   │   ├── check-health.schema.ts
│   │   │   └── check-health.use-case.ts
│   │   └── routes.ts
│   ├── integration-profiles/           # Integration management (PR #3)
│   │   └── index.ts                    # Placeholder for PR #3
│   └── use-cases.ts                    # Use case registry
│
├── infrastructure/                     # Technical implementations
│   ├── database/                       # Database setup (PR #2)
│   │   └── index.ts                    # Placeholder for migrations and Kysely setup
│   ├── repositories/                   # Repository implementations (PR #2)
│   │   └── index.ts                    # Placeholder for PG repositories
│   ├── temporal/                       # Temporal workflows and activities (PR #3)
│   │   ├── workflows/
│   │   │   └── index.ts                # Placeholder for workflows
│   │   └── activities/
│   │       └── index.ts                # Placeholder for activities
│   └── utils/                          # Infrastructure utilities (PR #2)
│       └── index.ts
│
├── bootstrap.ts                        # Dependency injection setup
├── config.ts                           # Configuration management
├── main.ts                             # Application entry point
├── service-name.ts                     # Service identifier
├── package.json                        # Dependencies
├── tsconfig.json                       # TypeScript configuration
├── Dockerfile                          # Container image for service
├── Dockerfile.migrations               # Container for running migrations
└── README.md                           # This file
```

---

## API Specification

### Current Endpoints (PR #1)

#### Health Check
```
GET /health
Response: 200 OK
{
  "status": "ok",
  "service": "etl-svc",
  "timestamp": "2025-11-21T12:00:00.000Z"
}
```

### Planned Endpoints

#### Integration Profiles

**Create Integration Profile**
```
POST /integration-profiles
Authorization: Required
Request Body:
{
  "name": "Fire Department CAD Integration",
  "dataSourceType": "cloud_pull",
  "tenantId": "uuid",
  "isEnabled": true,
  "schedule": {
    "type": "cron",
    "expression": "0 */15 * * * *"  // Every 15 minutes
  },
  "configuration": {
    "apiUrl": "https://api.example.com/cad",
    "apiKey": "encrypted_key",
    "entityTypes": ["incidents", "units", "apparatus"]
  }
}

Response: 201 Created
{
  "id": "uuid",
  "name": "Fire Department CAD Integration",
  "dataSourceType": "cloud_pull",
  "tenantId": "uuid",
  "isEnabled": true,
  "schedule": { ... },
  "configuration": { ... },
  "createdAt": "2025-11-21T12:00:00.000Z",
  "createdBy": "uuid"
}
```

**List Integration Profiles**
```
GET /integration-profiles?tenantId={uuid}&isEnabled={true|false}
Authorization: Required

Response: 200 OK
{
  "data": [
    {
      "id": "uuid",
      "name": "...",
      "dataSourceType": "cloud_pull",
      "isEnabled": true,
      ...
    }
  ],
  "total": 10,
  "page": 1,
  "pageSize": 20
}
```

**Get Integration Profile**
```
GET /integration-profiles/:id
Authorization: Required

Response: 200 OK
{
  "id": "uuid",
  "name": "...",
  ...
}
```

**Update Integration Profile**
```
PUT /integration-profiles/:id
Authorization: Required
Request Body: (same as create, all fields optional)

Response: 200 OK
```

**Delete Integration Profile**
```
DELETE /integration-profiles/:id
Authorization: Required

Response: 204 No Content
```

**Trigger Manual ETL Run**
```
POST /integration-profiles/:id/trigger
Authorization: Required

Response: 202 Accepted
{
  "workflowId": "cloud-pull-workflow-abc123",
  "runId": "run-xyz789",
  "status": "started"
}
```

---

## Configuration

### Environment Variables

Create a `.env` file in the service directory (see `.env.sample` for template):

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

# Authorization
AUTH_ENABLED=false  # Set to true for production

# Encryption
ENCRYPTION_KEY=your-32-character-encryption-key
```

### Configuration Schema

See `config.ts` for the full configuration schema with validation.

---

## Development Setup

### Prerequisites

- Node.js 20+
- pnpm 8+
- Docker & Docker Compose (for dependencies)
- PostgreSQL 15+
- Temporal Server (local or cloud)

### Installation

```bash
# From workspace root
cd services/etl-svc

# Install dependencies
pnpm install

# Copy environment template
cp .env.sample .env
# Edit .env with your local settings

# Start dependencies (from horizon-platform root)
docker-compose up -d postgres temporal

# Run database migrations (PR #2 will add these)
# pnpm run migrate:latest
```

### Running Locally

```bash
# Development mode with auto-reload (both server + worker)
pnpm run dev

# Production mode
pnpm run build
pnpm start

# Run tests
pnpm test

# Run tests in watch mode
pnpm test:watch
```

#### Run Modes

The service supports three run modes to allow independent operation of the HTTP server and Temporal worker.

**From service directory (`services/etl-svc`):**

```bash
# Run both HTTP server and Temporal worker (default)
pnpm start
# or explicitly:
pnpm start:both

# Run HTTP server only (no worker)
pnpm start:server

# Run Temporal worker only (no HTTP server)
pnpm start:worker
```

**Development mode with auto-reload:**

```bash
# Watch mode - both server + worker
pnpm dev

# Watch mode - server only
pnpm dev:server

# Watch mode - worker only
pnpm dev:worker
```

**From workspace root:**

```bash
# Run both (default)
pnpm start:etl-svc

# Run server only
pnpm start:etl-svc -- --mode=server

# Run worker only
pnpm start:etl-svc -- --mode=worker
```

**Use Cases:**
- **`--mode=both`** (default): Use for development and simple deployments where both components run in a single process
- **`--mode=server`**: Run HTTP server only (no worker). Server can still trigger workflows via Temporal client
- **`--mode=worker`**: Run Temporal worker only (no HTTP server). Processes workflows triggered by schedules or HTTP requests

**Benefits:**
- Independent failure domains (if worker fails, HTTP server continues serving requests and vice versa)
- Independent scaling (scale HTTP servers and workers separately based on load)
- Resource allocation (deploy workers on machines with different resources than HTTP servers)
- Graceful shutdown handling for both modes

**Important Notes:**
- Temporal client is **always connected** in all modes (server needs it to trigger workflows)
- The separation is about whether the **Temporal worker** runs or not
- In server-only mode, you can still schedule and trigger workflows - they just execute on separate worker processes

**Failure Handling:**
- **Server-only mode (`--mode=server`)**: If HTTP server fails, process exits
- **Worker-only mode (`--mode=worker`)**: If worker fails, process exits
- **Both mode (`--mode=both`)**: If either component fails, **coordinated graceful shutdown** of both components occurs
  - This ensures both components stay in sync and prevents partial failures
  - The orchestrator (Kubernetes, Docker, systemd) should be configured to restart the process
  - This design prioritizes consistency over partial availability

### Testing

```bash
# Unit tests
pnpm test

# Integration tests (PR #3)
pnpm test:integration

# E2E tests (PR #3)
pnpm test:e2e

# Coverage report
pnpm test:coverage
```

---

## Deployment

### Docker Build

```bash
# Build service image
docker build -t etl-svc:latest -f Dockerfile .

# Build migrations image
docker build -t etl-svc-migrations:latest -f Dockerfile.migrations .
```

### Docker Compose

The service is configured in `horizon-platform/docker-compose.yml`:

```yaml
etl-svc-api:
  image: etl-svc:latest
  ports:
    - "3004:3004"
  environment:
    - NODE_ENV=production
    - DATABASE_URL=...
    - TEMPORAL_ADDRESS=temporal:7233
  depends_on:
    - postgres
    - temporal
```

### Kubernetes (Production)

Deployment manifests will be added in a separate infrastructure repository.

#### Recommended Deployment Patterns

**Pattern 1: Separate Server and Worker Deployments (Recommended for Production)**

```yaml
# etl-svc-server deployment
apiVersion: apps/v1
kind: Deployment
metadata:
  name: etl-svc-server
spec:
  replicas: 3  # Scale HTTP servers independently
  template:
    spec:
      containers:
      - name: etl-svc
        image: etl-svc:latest
        args: ["--mode=server"]
        resources:
          requests:
            memory: "256Mi"
            cpu: "250m"
---
# etl-svc-worker deployment
apiVersion: apps/v1
kind: Deployment
metadata:
  name: etl-svc-worker
spec:
  replicas: 2  # Scale workers independently based on workflow load
  template:
    spec:
      containers:
      - name: etl-svc
        image: etl-svc:latest
        args: ["--mode=worker"]
        resources:
          requests:
            memory: "512Mi"  # Workers may need more resources
            cpu: "500m"
```

**Benefits:**
- Independent scaling based on HTTP vs workflow processing needs
- Worker failures don't impact HTTP server availability
- Can deploy workers on different node pools with appropriate resources
- Easier to monitor and debug issues

**Pattern 2: Combined Deployment (Simpler)**

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: etl-svc
spec:
  replicas: 2
  template:
    spec:
      containers:
      - name: etl-svc
        image: etl-svc:latest
        args: ["--mode=both"]  # or omit (default)
        resources:
          requests:
            memory: "512Mi"
            cpu: "500m"
```

**Benefits:**
- Simpler deployment configuration
- Fewer moving parts
- Good for development/staging environments
- Automatic restart on component failure

**Restart Policies:**

For all modes, configure appropriate restart policies:
```yaml
spec:
  restartPolicy: Always  # Kubernetes will restart on failure
  # Or for Docker:
  restart: unless-stopped
```

---

## Roadmap

### ✅ PR #1: Service Skeleton & Infrastructure (Current)

- [x] HTTP server with Fastify
- [x] Health check endpoints
- [x] Temporal client wrapper
- [x] Temporal worker setup (skeleton)
- [x] Configuration management
- [x] Dependency injection container
- [x] Directory structure with placeholders
- [x] Comprehensive README

### 🔄 PR #2: Domain Layer & Data Persistence (Next)

- [ ] Domain entities: IntegrationProfile, ODSEntity, FieldMapping, Transformation
- [ ] TypeBox schemas for validation
- [ ] Repository interfaces
- [ ] PostgreSQL repository implementations
- [ ] Database migrations
- [ ] Kysely database setup
- [ ] Repository unit tests

### 📋 PR #3: Use Cases, Workflows & Activities (Final)

- [ ] Integration Profile use cases (CRUD)
- [ ] HTTP routes for integration profiles
- [ ] Temporal workflows (CloudPullWorkflow, etc.)
- [ ] Temporal activities (Extract, Transform, Load)
- [ ] ETL orchestration logic
- [ ] Integration tests
- [ ] E2E tests
- [ ] Complete API documentation

---

## Contributing

### Code Style

- Follow existing TypeScript patterns
- Use clean architecture principles
- Write tests for new features
- Document public APIs
- Follow conventional commits

### Adding a New Use Case

1. Create use case file in `features/<feature-name>/`
2. Define input/output schemas with TypeBox
3. Implement use case logic
4. Register use case in `features/use-cases.ts`
5. Add route handler in `features/<feature-name>/routes.ts`
6. Write unit tests

### Adding a New Temporal Workflow

1. Define workflow in `infrastructure/temporal/workflows/`
2. Create required activities in `infrastructure/temporal/activities/`
3. Register workflow/activities in `adapters/temporal-worker/worker.ts`
4. Add workflow tests with mock activities
5. Add integration tests

---

## Troubleshooting

### Service won't start

- Check DATABASE_URL is correct
- Verify Temporal server is running
- Check logs for specific error messages

### Database connection fails

- Ensure PostgreSQL is running
- Check network connectivity
- Verify credentials in `.env`
- Run migrations if needed (PR #2)

### Temporal connection fails

- Verify Temporal server address
- Check namespace exists
- Ensure task queue is configured

### Tests failing

- Run `pnpm install` to ensure dependencies are up to date
- Check `.env.test` configuration
- Verify test database is accessible
