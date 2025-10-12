# AF1 Incident Processor

A minimal Azure Functions implementation for processing incident events from Event Hub.

## 🚀 Quick Start

### Prerequisites

- Node.js 22+
- Azure Functions Core Tools
- PostgreSQL with PostGIS (for health checks)
- Redis (for health checks)
- Azure Cosmos DB (for health checks)
- Azure Event Hubs

### Installation

```bash
# Install dependencies
npm install

# Copy environment template
cp local.settings.json.template local.settings.json

# Edit local.settings.json with your connection strings
```

### Development

```bash
# Build TypeScript
npm run build

# Start local development
npm start

# Or start with auto-rebuild
npm run start:dev
```

## 📁 Project Structure

```
af1-incident-processor/
├── README.md                          # This file
├── package.json                       # Dependencies and scripts
├── tsconfig.json                      # TypeScript configuration
├── host.json                          # Azure Functions configuration
├── local.settings.json.template       # Environment variables template
├── vitest.config.ts                   # Test configuration
├── functions/
│   ├── index.ts                       # Function registration
│   ├── incident-processor.ts          # Event Hub: Process incident events (skeleton)
│   └── http-ingestion.ts              # HTTP health endpoint
├── services/                          # Minimal services for health checks
│   ├── database.service.ts            # PostgreSQL health check
│   ├── redis.service.ts               # Redis health check
│   ├── cosmos.service.ts              # Cosmos DB health check
│   └── event-hub.service.ts           # Event Hub health check
├── domain/
│   └── events/
│       └── validators.ts              # Event validation
├── types/                             # TypeScript types
│   ├── events.ts                      # Event interfaces
│   └── index.ts                       # Type exports
├── database/                          # Database files
│   └── migrations/
│       └── V20251011.01__create_proximity_schema.sql
└── tests/                             # Test files
    ├── unit/
    └── integration/
```

## 🏗️ Architecture

### Incident Processor (Skeleton)

The incident processor is a minimal skeleton that:

- Listens to Event Hub for incident events
- Validates incoming incident events
- Routes to appropriate handler functions based on event type
- Logs function calls (no business logic implemented)

#### Event Types Support
- **`eventType: 'create'`** (default): Logs "createIncident called"
- **`eventType: 'update'`**: Logs "updateIncident called"  
- **`eventType: 'reindex'`**: Logs "reindexIncident called"

#### Functions
- **`createIncident`**: Skeleton function that logs the call
- **`updateIncident`**: Skeleton function that logs the call
- **`reindexIncident`**: Skeleton function that logs the call

### Health Monitoring

The HTTP health endpoint checks connectivity to all external dependencies:
- PostgreSQL database
- Redis cache
- Cosmos DB
- Event Hub

## 🔧 Configuration

### Environment Variables

```json
{
  "EH_CONN": "your-event-hub-connection-string",
  "EH_INCIDENTS": "incidents-eh",
  "PG_CONNECTION_STRING": "postgresql://user:pass@host:port/db",
  "REDIS_URL": "redis://localhost:6379",
  "COSMOS_ENDPOINT": "https://your-cosmos.documents.azure.com:443/",
  "COSMOS_KEY": "your-cosmos-key",
  "COSMOS_DB": "prox"
}
```

## 🚀 Functions

### Incident Processor (`incident-processor`)

**Trigger:** Event Hub (`incidents-eh`)
**Purpose:** Skeleton processor for incident events

**Process:**
1. Validates incident events from Event Hub
2. Routes to appropriate handler based on `eventType`
3. Logs function calls (no business logic)
4. Continues processing other events on failure

**Event Types:**
- `create`: Logs "createIncident called for incident: {id}"
- `update`: Logs "updateIncident called for incident: {id}"
- `reindex`: Logs "reindexIncident called for incident: {id}"

### Health Check (`health`)

**Trigger:** HTTP GET `/health`
**Purpose:** Monitor external dependency connectivity

**Response:**
```json
{
  "status": "healthy",
  "timestamp": "2025-10-12T10:30:00.000Z",
  "dependencies": {
    "database": { "status": "healthy", "error": null },
    "redis": { "status": "healthy", "error": null },
    "cosmos": { "status": "healthy", "error": null },
    "eventHub": { "status": "healthy", "error": null }
  }
}
```

## 🧪 Testing

### Example Event Processing

**Send Incident Event:**
```bash
# Events are processed from Event Hub automatically
# Example incident event structure:
{
  "tenantId": "tenant-123",
  "name": "Fire Incident",
  "lat": 40.7128,
  "lon": -74.0060,
  "radiusMeters": 1000,
  "eventType": "create"
}
```

**Check Health:**
```bash
curl http://localhost:7071/health
```

## 📊 Monitoring

### Logs

The incident processor logs all processing activity:

```
Processing 1 incident events
createIncident called for incident: inc_1697112000_abc123
Successfully processed incident event: create for incident inc_1697112000_abc123
```

### Health Status

Monitor external dependencies via the health endpoint:
- Returns 200 if all dependencies are healthy
- Returns 503 if any dependency is unhealthy
- Includes detailed error messages for failed dependencies

## 🚀 Deployment

### Local Development

```bash
npm run build
npm run start
```

### Azure Deployment

```bash
# Deploy to Azure Function App
func azure functionapp publish <function-app-name>
```

## 🔄 Adding Business Logic

This skeleton provides the foundation for adding incident processing logic:

1. **Database Operations**: Use the simplified `DatabaseService` 
2. **Event Processing**: Add logic to `createIncident`, `updateIncident`, `reindexIncident`
3. **External Services**: Extend services as needed while maintaining health checks
4. **Error Handling**: Build upon the existing error handling framework

## 📚 Key Benefits

- **Minimal footprint**: Only essential services for health monitoring
- **Event Hub integration**: Ready to process incident events at scale  
- **Health monitoring**: Built-in dependency health checks
- **Skeleton architecture**: Easy to extend with business logic
- **Type safety**: Full TypeScript support with proper event validation

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Add your business logic to the skeleton functions
4. Test thoroughly with health checks
5. Submit a pull request