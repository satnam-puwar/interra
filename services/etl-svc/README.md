# ETL Service

ETL Service for managing Temporal workflows for data integration with cross-service communication via Azure Service Bus.

## Architecture

This service follows hexagonal architecture (ports and adapters) with Domain-Driven Design principles:

- **Domain**: Core business logic, entities, and repository interfaces
- **Features**: Use cases organized by feature with co-located routes and schemas
- **Infrastructure**: Repository implementations, Temporal activities/workflows, database, messaging
- **Adapters**: HTTP server (Fastify) and Temporal worker

## Key Components

### Cross-Service Communication (Mediator Pattern)

The service uses **Azure Service Bus** for asynchronous cross-service communication following the mediator pattern:

- **Service Bus Publishers**: Generic publishers for sending messages to queues/topics
- **Dependency Injection**: Publishers are injected into Temporal activities via context
- **Retry Logic**: Built-in exponential backoff for resilient message delivery
- **Type Safety**: Strongly typed message contracts

#### Service Bus Publishers

Publishers are created in `bootstrap.ts` and injected into:
- Temporal activities (via activity context)
- Use cases (when needed for direct messaging)

```typescript
// Publishers available in DI container
{
  incidentPublisher: ServiceBusPublisher<unknown>,  // -> incidents.create queue
  attachmentPublisher: ServiceBusPublisher<unknown> // -> attachments.create queue
}
```

### Temporal Integration

- **Activities**: Essential activities for ETL operations
  - `fetchFromAPI` - Fetch data from external APIs
  - `fetchBlob` - Fetch binary data (files, images, etc.)
  - `storeIncidents` - Publish incident messages to Service Bus (consumed by incident-svc)
  - `storeAttachments` - Publish attachment messages to Service Bus (consumed by attachment-svc)

- **Workflows**: Basic ETL workflow structure (to be expanded)

- **Worker**: Temporal worker that registers workflows and activities with injected Service Bus publishers

### Workflow Management

CRUD operations for workflow configurations:
- Create workflow configurations
- List workflows with filtering and pagination
- Update workflow status (active, paused, completed, failed)
- Store workflow metadata and configuration

## Development

### Prerequisites

- Node.js 22+
- pnpm
- PostgreSQL
- Temporal server running
- Azure Service Bus (or local emulator)

### Setup

```bash
# Install dependencies
pnpm install

# Copy environment file
cp .env.sample .env

# Update .env with your Service Bus connection string

# Run tests
pnpm test

# Run with watch mode
pnpm test:watch

# Run coverage
pnpm test:coverage
```

### Running the Service

```bash
# Make sure Temporal is running
# docker compose --profile temporal up

# Make sure Service Bus is configured in .env

# Start the service
pnpm --filter @intterra/etl-svc dev
```

## Configuration

See `.env.sample` for all available configuration options.

### Azure Service Bus Configuration

The service requires Azure Service Bus for cross-service communication:

```env
AZURE_SERVICE_BUS_CONNECTION_STRING=Endpoint=sb://...
AZURE_SERVICE_BUS_SUBSCRIPTION_ID=your-subscription-id
AZURE_SERVICE_BUS_HOSTNAME=your-namespace.servicebus.windows.net
AZURE_SERVICE_BUS_INCIDENTS_QUEUE=incidents.create
AZURE_SERVICE_BUS_ATTACHMENTS_QUEUE=attachments.create
```

## Message Contracts

### Incident Messages

Published to `incidents.create` queue:

```typescript
{
  // Incident data from source system
  tenantId: string,
  messageType: 'incident.create',
  // ... incident fields
}
```

### Attachment Messages

Published to `attachments.create` queue:

```typescript
{
  fileName: string,
  fileBuffer: string,  // base64-encoded
  contentType: string,
  metadata?: Record<string, unknown>,
  tenantId: string,
  messageType: 'attachment.create'
}
```

## TODO

- [ ] Implement complete ETL workflows
- [ ] Add workflow execution endpoints (start, pause, resume, cancel)
- [ ] Add workflow scheduling support
- [ ] Implement update and delete use cases for workflows
- [ ] Add comprehensive tests
- [ ] Add database migrations
- [ ] Add authorization policies
- [ ] Add Service Bus consumers (if needed for bi-directional communication)
- [ ] Add message deduplication and idempotency
- [ ] Add dead-letter queue handling
