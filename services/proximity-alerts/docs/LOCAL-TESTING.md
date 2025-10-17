# Local Testing Guide

This comprehensive guide covers all approaches for testing the proximity alerts service locally. Choose the method that best fits your development workflow and infrastructure requirements.

## Table of Contents

1. [Quick Start](#quick-start)
2. [Testing Approaches](#testing-approaches)
   - [Approach 1: Direct Testing (No Event Hub)](#approach-1-direct-testing-no-event-hub)
   - [Approach 2: Docker Container Testing](#approach-2-docker-container-testing)
   - [Approach 3: Event Hub Integration Testing](#approach-3-event-hub-integration-testing)
3. [Prerequisites](#prerequisites)
4. [Infrastructure Setup](#infrastructure-setup)
5. [Test Scenarios](#test-scenarios)
6. [Troubleshooting](#troubleshooting)
7. [Best Practices](#best-practices)

## Quick Start

### Automated Testing (Recommended)

The fastest way to test locally is using the automated harness script:

```bash
# From repository root
./scripts/test-proximity-af2.sh --keep-containers
```

**Script Flags:**
- `--no-install`: Skip `pnpm install` for faster iteration
- `--rebuild`: Force rebuild of relevant images
- `--keep-containers`: Leave infrastructure running after harness completes

### Manual Testing Options

1. **Direct Testing**: Test business logic without Event Hub infrastructure
2. **Docker Testing**: Full containerized environment with AF2 container
3. **Event Hub Testing**: Complete end-to-end flow with real Azure Event Hub

## Testing Approaches

### Approach 1: Direct Testing (No Event Hub)

**Best for**: Fast iteration, unit testing, debugging, CI/CD pipelines

This approach tests the location processor logic directly without requiring Azure Event Hub infrastructure.

#### Prerequisites
- Docker & Docker Compose (for PostgreSQL and Redis)
- Node.js 18 or 20
- pnpm package manager

#### Quick Start
```bash
# From repository root
cd /Users/lovishmahajan/projects/horizon-platform

# Start infrastructure
docker compose --profile migrations up -d dev-pg-1 dev-pg-1-create-databases
docker compose --profile proximity-alerts up -d dev-redis-1

# Run migrations and seed data
docker compose --profile migrations up --build proximity-alerts-migrate
docker exec -i horizon-platform-dev-pg-1 psql -U local-admin -d proximity < services/proximity-alerts/infrastructure/database/seed/01_proximity_sample_data.sql

# Build DI bundle
npx esbuild services/proximity-alerts/app/di.ts \
  --bundle --platform=node --format=cjs \
  --outfile=services/proximity-alerts/adapters/azure-functions/af2-location-processor/dist/di.js \
  --tsconfig=services/proximity-alerts/tsconfig.json

# Configure local settings
cd services/proximity-alerts/adapters/azure-functions/af2-location-processor
cp local.settings.sample.json local.settings.json

# Run location processor
pnpm run run:location-processor
```

#### Manual Testing Script
```bash
# Load environment and run custom script
node -e "
const fs = require('fs');
const path = 'local.settings.json';
const settings = JSON.parse(fs.readFileSync(path, 'utf8'));
for (const [k, v] of Object.entries(settings.Values || {})) {
  process.env[k] = v;
}
require('./dist/di.js').then(async ({ createProximityAlertsContainer }) => {
  const container = await createProximityAlertsContainer();
  const events = [{
    body: {
      userId: '11111111-1111-1111-1111-111111111111',
      lat: 40.7589,
      lon: -73.9851,
      proximityKm: 2,
      timestamp: Date.now()
    }
  }];
  await container.locationProcessorService.processLocationEvents(events, { partitionId: 'local-test' });
  console.log('Processed test event');
});
"
```

### Approach 2: Docker Container Testing

**Best for**: Production-like environment, container validation, integration testing

This approach provides a complete containerized environment that closely mirrors production deployment.

#### Prerequisites
- Docker & Docker Compose
- pnpm package manager
- PostgreSQL client (optional)

#### Quick Start
```bash
# From repository root
cd /Users/lovishmahajan/projects/horizon-platform

# Start all services
docker compose --profile proximity-alerts up --build proximity-alerts-af2

# Run migrations
docker compose --profile migrations up --build proximity-alerts-migrate

# Test the containerized service
docker exec -it horizon-platform-proximity-alerts-af2 bash -lc 'node - <<"EOF"
(async () => {
  const { createProximityAlertsContainer } = require("/workspace/services/proximity-alerts/adapters/azure-functions/af2-location-processor/dist/di.js");
  const c = await createProximityAlertsContainer();
  const events = [{ body: { userId: "550e8400-e29b-41d4-a716-446655440011", lat: 40.7589, lon: -73.9851, proximityKm: 2, timestamp: Date.now() } }];
  await c.locationProcessorService.processLocationEvents(events, { partitionId: "local-test" });
  console.log("Processed sample event");
})();
EOF'
```

#### Testing Approaches Within Container

**In-Container Harness (Fastest)**:
```bash
docker exec -it horizon-platform-proximity-alerts-af2 bash -lc 'node - <<"EOF"
(async () => {
  const { createProximityAlertsContainer } = require("/workspace/services/proximity-alerts/adapters/azure-functions/af2-location-processor/dist/di.js");
  const container = await createProximityAlertsContainer();
  
  // Test entry detection
  const events = [{
    body: {
      userId: "11111111-1111-1111-1111-111111111111",
      lat: 40.7589,
      lon: -73.9851,
      proximityKm: 2,
      timestamp: Date.now()
    }
  }];
  
  await container.locationProcessorService.processLocationEvents(events, { partitionId: "container-test" });
  console.log("✅ Entry detection test completed");
})();
EOF'
```

**Host Harness**:
```bash
# From repository root
pnpm run run:location-processor
```

### Approach 3: Event Hub Integration Testing

**Best for**: End-to-end validation, production simulation, performance testing

This approach uses real Azure Event Hub infrastructure for the most realistic testing environment.

#### Prerequisites
- Azure Event Hub namespace and hub configured
- Azure Functions Core Tools v4
- Node.js 18 or 20
- Docker & Docker Compose
- Azure CLI (optional)

#### Quick Start
```bash
# From repository root
pnpm test:proximity:eh-trigger \
  --eh-conn "Endpoint=sb://your-namespace.servicebus.windows.net/;SharedAccessKeyName=RootManageSharedAccessKey;SharedAccessKey=your-key" \
  --eh-hub locations-eh \
  --user 11111111-1111-1111-1111-111111111111 \
  --lat 40.7589 --lon -73.9851 --proximityKm 2 \
  --seed-incident \
  --require-consume \
  --use-cosmos \
  --verify-cosmos-jobs
```

#### Manual Setup

**1. Create Event Hub Infrastructure**:
```bash
# Create resource group
az group create --name proximity-test-rg --location eastus

# Create Event Hub namespace
az eventhubs namespace create \
  --resource-group proximity-test-rg \
  --name proximity-test-ns \
  --location eastus \
  --sku Standard

# Create Event Hub
az eventhubs eventhub create \
  --resource-group proximity-test-rg \
  --namespace-name proximity-test-ns \
  --name locations-eh \
  --partition-count 4 \
  --message-retention 7

# Create consumer group
az eventhubs eventhub consumer-group create \
  --resource-group proximity-test-rg \
  --namespace-name proximity-test-ns \
  --eventhub-name locations-eh \
  --name af2-cg
```

**2. Configure Local Settings**:
```json
{
  "IsEncrypted": false,
  "Values": {
    "AzureWebJobsStorage": "UseDevelopmentStorage=true",
    "FUNCTIONS_WORKER_RUNTIME": "node",
    
    "PG_CONNECTION_STRING": "postgresql://local-admin:local-dev@localhost:5433/proximity",
    "REDIS_URL": "redis://localhost:6379",
    
    "COSMOS_ENDPOINT": "https://your-cosmos-account.documents.azure.com:443/",
    "COSMOS_KEY": "your-cosmos-key",
    "COSMOS_DB": "proximity-db",
    
    "EH_CONN": "Endpoint=sb://proximity-test-ns.servicebus.windows.net/;SharedAccessKeyName=RootManageSharedAccessKey;SharedAccessKey=your-key",
    "EH_LOCATIONS": "locations-eh",
    "EH_CONSUMER_GROUP": "af2-cg",
    
    "PERIMETER_REMINDER_INTERVAL_MS": "1800000",
    "CATCHUP_MIN_DISTANCE_METERS": "200",
    "CATCHUP_MIN_INTERVAL_MS": "300000",
    "USER_LOCATIONS_GEOHASH_PRECISION": "5"
  }
}
```

**3. Start Functions Host**:
```bash
# Ensure Node 18 or 20 is active
nvm use 20

# Start the Functions host
func start --port 7072
```

**4. Send Test Events**:
```bash
# Using Azure CLI
az eventhubs event send \
  --resource-group proximity-test-rg \
  --namespace-name proximity-test-ns \
  --eventhub-name locations-eh \
  --body '{
    "userId": "11111111-1111-1111-1111-111111111111",
    "lat": 40.7589,
    "lon": -73.9851,
    "proximityKm": 2,
    "timestamp": '$(date +%s000)'
  }'
```

## Prerequisites

### Common Requirements
- **Docker & Docker Compose**: For PostgreSQL and Redis containers
- **pnpm**: Package manager for dependencies
- **Node.js 18 or 20**: Required for Azure Functions runtime

### Additional Requirements by Approach

**Direct Testing**:
- PostgreSQL client (optional): For database inspection

**Docker Testing**:
- PostgreSQL client (optional): For database inspection

**Event Hub Testing**:
- Azure Event Hub: Namespace and hub configured with proper permissions
- Azure Functions Core Tools v4: For local function execution
- Azure CLI (optional): For sending test events

## Infrastructure Setup

### Step 1: Start Infrastructure Services

```bash
# From repository root
cd /Users/lovishmahajan/projects/horizon-platform

# Start PostgreSQL and create databases
docker compose --profile migrations up -d dev-pg-1 dev-pg-1-create-databases

# Start Redis
docker compose --profile proximity-alerts up -d dev-redis-1

# Verify containers are running
docker ps | grep -E "(dev-pg-1|dev-redis-1)"
```

Expected output:
```
CONTAINER ID   IMAGE                    COMMAND                  CREATED         STATUS         PORTS                    NAMES
abc123def456   postgres:15             "docker-entrypoint.s…"   2 minutes ago   Up 2 minutes   0.0.0.0:5433->5432/tcp   horizon-platform-dev-pg-1
def456ghi789   redis:7-alpine          "docker-entrypoint.s…"   2 minutes ago   Up 2 minutes   0.0.0.0:6379->6379/tcp   horizon-platform-dev-redis-1
```

### Step 2: Run Database Migrations

```bash
# Run proximity-alerts migrations
docker compose --profile migrations up --build proximity-alerts-migrate

# Verify tables were created
docker exec -it horizon-platform-dev-pg-1 psql -U local-admin -d proximity -c "\dt proximity.*"
```

Expected output:
```
                    List of relations
 Schema  |           Name            | Type  | Owner
---------+---------------------------+-------+-------------
 proximity | incidents                | table | local-admin
 proximity | locations_of_interest    | table | local-admin
 proximity | reverse_geofence_index  | table | local-admin
 proximity | user_perimeter_state    | table | local-admin
```

### Step 3: Seed Test Data

```bash
# Run seed data to create sample incidents
docker exec -i horizon-platform-dev-pg-1 psql -U local-admin -d proximity < services/proximity-alerts/infrastructure/database/seed/01_proximity_sample_data.sql

# Verify incidents were created
docker exec -it horizon-platform-dev-pg-1 psql -U local-admin -d proximity -c "SELECT incident_id, name, radius_meters, status FROM proximity.incidents WHERE status = 'active';"
```

Expected output:
```
                incident_id                |      name       | radius_meters | status
------------------------------------------+-----------------+---------------+--------
 abc-123-def-456-ghi-789-jkl-012-mno-345  | Times Square    |           500 | active
 def-456-ghi-789-jkl-012-mno-345-pqr-678  | Central Park    |           800 | active
 ghi-789-jkl-012-mno-345-pqr-678-stu-901  | Brooklyn Bridge |          1000 | active
```

## Test Scenarios

### Scenario 1: Entry Detection

Test when a user enters an incident perimeter.

```bash
# Create a test incident near specific coordinates
docker exec -it horizon-platform-dev-pg-1 psql -U local-admin -d proximity -c "
INSERT INTO proximity.incidents (
  incident_id, tenant_id, name, description, location, radius_meters, status, 
  incident_creation_timestamp, created_at, updated_at
) VALUES (
  gen_random_uuid(), 't-1', 'Test Entry Incident', 'Test incident for entry detection',
  ST_GeogFromText('POINT(-73.9851 40.7589)'), 500, 'active', 
  NOW() - INTERVAL '5 minutes', NOW(), NOW()
) RETURNING incident_id;
"

# Send location event near the incident (for direct testing)
node -e "
const fs = require('fs');
const settings = JSON.parse(fs.readFileSync('local.settings.json', 'utf8'));
for (const [k, v] of Object.entries(settings.Values || {})) process.env[k] = v;
require('./dist/di.js').then(async ({ createProximityAlertsContainer }) => {
  const container = await createProximityAlertsContainer();
  const events = [{
    body: {
      userId: '11111111-1111-1111-1111-111111111111',
      lat: 40.7590,  // ~100m from incident
      lon: -73.9852,
      proximityKm: 2,
      timestamp: Date.now()
    }
  }];
  await container.locationProcessorService.processLocationEvents(events, { partitionId: 'entry-test' });
  console.log('Entry test completed');
});
"
```

### Scenario 2: Reminder Logic

Test periodic reminders for users staying inside perimeters.

```bash
# First, ensure user is inside perimeter (run entry test above)
# Then update last_notified_at to simulate time passage

docker exec -it horizon-platform-dev-pg-1 psql -U local-admin -d proximity -c "
UPDATE proximity.user_perimeter_state 
SET last_notified_at = NOW() - INTERVAL '31 minutes'
WHERE user_id = '11111111-1111-1111-1111-111111111111';
"

# Send another location event (still inside)
node -e "
const fs = require('fs');
const settings = JSON.parse(fs.readFileSync('local.settings.json', 'utf8'));
for (const [k, v] of Object.entries(settings.Values || {})) process.env[k] = v;
require('./dist/di.js').then(async ({ createProximityAlertsContainer }) => {
  const container = await createProximityAlertsContainer();
  const events = [{
    body: {
      userId: '11111111-1111-1111-1111-111111111111',
      lat: 40.7591,  // Still inside perimeter
      lon: -73.9853,
      proximityKm: 2,
      timestamp: Date.now()
    }
  }];
  await container.locationProcessorService.processLocationEvents(events, { partitionId: 'reminder-test' });
  console.log('Reminder test completed');
});
"
```

### Scenario 3: Exit Detection

Test when a user exits an incident perimeter.

```bash
# Send location event far from incident
node -e "
const fs = require('fs');
const settings = JSON.parse(fs.readFileSync('local.settings.json', 'utf8'));
for (const [k, v] of Object.entries(settings.Values || {})) process.env[k] = v;
require('./dist/di.js').then(async ({ createProximityAlertsContainer }) => {
  const container = await createProximityAlertsContainer();
  const events = [{
    body: {
      userId: '11111111-1111-1111-1111-111111111111',
      lat: 40.8000,  // Far from incident
      lon: -73.9000,
      proximityKm: 2,
      timestamp: Date.now()
    }
  }];
  await container.locationProcessorService.processLocationEvents(events, { partitionId: 'exit-test' });
  console.log('Exit test completed');
});
"
```

### Scenario 4: Multiple Incidents

Test handling multiple incidents for the same user.

```bash
# Create additional test incident
docker exec -it horizon-platform-dev-pg-1 psql -U local-admin -d proximity -c "
INSERT INTO proximity.incidents (
  incident_id, tenant_id, name, description, location, radius_meters, status, 
  incident_creation_timestamp, created_at, updated_at
) VALUES (
  gen_random_uuid(), 't-1', 'Test Incident 2', 'Second test incident',
  ST_GeogFromText('POINT(-73.9850 40.7590)'), 300, 'active', 
  NOW() - INTERVAL '3 minutes', NOW(), NOW()
) RETURNING incident_id;
"

# Send location event near both incidents
node -e "
const fs = require('fs');
const settings = JSON.parse(fs.readFileSync('local.settings.json', 'utf8'));
for (const [k, v] of Object.entries(settings.Values || {})) process.env[k] = v;
require('./dist/di.js').then(async ({ createProximityAlertsContainer }) => {
  const container = await createProximityAlertsContainer();
  const events = [{
    body: {
      userId: '11111111-1111-1111-1111-111111111111',
      lat: 40.7589,  // Near both incidents
      lon: -73.9851,
      proximityKm: 2,
      timestamp: Date.now()
    }
  }];
  await container.locationProcessorService.processLocationEvents(events, { partitionId: 'multi-test' });
  console.log('Multiple incidents test completed');
});
"
```

### Scenario 5: High-Volume Testing

Test with high volume of events (Event Hub approach).

```bash
# Generate batch of events
for i in {1..10}; do
  az eventhubs event send \
    --resource-group proximity-test-rg \
    --namespace-name proximity-test-ns \
    --eventhub-name locations-eh \
    --body "{
      \"userId\": \"user-$i\",
      \"lat\": $(echo "40.7589 + ($RANDOM % 100) / 10000" | bc -l),
      \"lon\": $(echo "-73.9851 + ($RANDOM % 100) / 10000" | bc -l),
      \"proximityKm\": 2,
      \"timestamp\": $(date +%s000)
    }"
  sleep 0.1
done
```

### Scenario 6: Error Handling

Test error handling with invalid data.

```bash
# Test error handling with invalid data (Docker approach)
docker exec -it horizon-platform-proximity-alerts-af2 bash -lc 'node - <<"EOF"
(async () => {
  const { createProximityAlertsContainer } = require("/workspace/services/proximity-alerts/adapters/azure-functions/af2-location-processor/dist/di.js");
  const container = await createProximityAlertsContainer();
  
  try {
    const invalidEvents = [{
      body: {
        userId: "invalid-user-id",
        lat: "invalid-lat",
        lon: -73.9851,
        proximityKm: 2,
        timestamp: Date.now()
      }
    }];
    
    await container.locationProcessorService.processLocationEvents(invalidEvents, { partitionId: "error-test" });
    console.log("❌ Should have thrown error");
  } catch (error) {
    console.log("✅ Error handling working:", error.message);
  }
})();
EOF'
```

## Verification Steps

### Check PostgreSQL State

```bash
# Connect to database
docker exec -it horizon-platform-dev-pg-1 psql -U local-admin -d proximity

# Query user perimeter states
SELECT 
  user_id, 
  incident_id, 
  is_inside, 
  distance_meters, 
  entered_at, 
  last_notified_at,
  notification_count
FROM proximity.user_perimeter_state
ORDER BY updated_at DESC;

# Check incidents
SELECT incident_id, name, radius_meters, status 
FROM proximity.incidents 
WHERE status = 'active';
```

### Check Redis Cache

```bash
# Connect to Redis
docker exec -it horizon-platform-dev-redis-1 redis-cli

# Check perimeter state keys
KEYS user:perimeter:*

# Get specific state
HGETALL user:perimeter:11111111-1111-1111-1111-111111111111:incident-id

# Check user locations
KEYS user_locations:*
```

### Check Cosmos DB (Event Hub approach)

```bash
# Query notification jobs
pnpm tsx scripts/query-cosmos-jobs.ts --user="11111111-1111-1111-1111-111111111111"

# List all recent jobs
pnpm tsx scripts/query-cosmos-jobs.ts --list-all

# List notification history
pnpm tsx scripts/query-cosmos-jobs.ts --list-history
```

## Troubleshooting

### Common Issues

#### Function won't start
**Symptoms**: Error messages about missing modules or Node.js version
**Solutions**:
- Check Node.js version: `node -v` (must be 18 or 20)
- Verify Azure Functions Core Tools: `func --version`
- Check `local.settings.json` syntax
- Ensure DI bundle was built: `ls dist/di.js`

#### Database connection errors
**Symptoms**: Connection refused or authentication errors
**Solutions**:
- Verify PostgreSQL is running: `docker ps | grep dev-pg-1`
- Check connection string in `local.settings.json`
- Ensure migrations ran successfully
- Test connection: `docker exec -it horizon-platform-dev-pg-1 psql -U local-admin -d proximity -c "SELECT 1;"`

#### Redis connection errors
**Symptoms**: Redis connection failures
**Solutions**:
- Verify Redis is running: `docker ps | grep dev-redis-1`
- Check Redis URL in `local.settings.json`
- Test connection: `docker exec -it horizon-platform-dev-redis-1 redis-cli PING`

#### Event Hub Connection Errors (Event Hub approach)

**Error**: `Value cannot be null. (Parameter 'connection')`
**Cause**: Missing or invalid `EH_CONN` in `local.settings.json`
**Solution**: Verify connection string format and permissions

**Error**: `The messaging entity 'locations-eh' could not be found`
**Cause**: Wrong `EH_LOCATIONS` hub name
**Solution**: Check hub name in Azure portal or CLI

**Error**: `AmqpException: Unauthorized access`
**Cause**: SAS key lacks Send+Listen permissions
**Solution**: Use `RootManageSharedAccessKey` or create policy with proper rights

#### No perimeter transitions detected
**Symptoms**: No state updates in database
**Solutions**:
- Verify incident data exists: `SELECT * FROM proximity.incidents WHERE status = 'active'`
- Check that incident `radius_meters` is set correctly
- Ensure location coordinates are within proximity of incident
- Review function logs for errors
- Verify DI container initialization

#### State not persisting
**Symptoms**: State updates don't appear in database
**Solutions**:
- Check PostgreSQL table exists: `\dt proximity.user_perimeter_state`
- Verify Redis is accessible
- Check function logs for upsert errors
- Ensure proper error handling in test script

### Debugging Tips

#### Enable Verbose Logging
```bash
# Set log level in local.settings.json
{
  "Values": {
    "LOG_LEVEL": "debug"
  }
}
```

#### Check Container Logs
```bash
# PostgreSQL logs
docker logs horizon-platform-dev-pg-1

# Redis logs
docker logs horizon-platform-dev-redis-1

# AF2 container logs (Docker approach)
docker logs horizon-platform-proximity-alerts-af2
```

#### Manual Database Inspection
```bash
# Connect to PostgreSQL
docker exec -it horizon-platform-dev-pg-1 psql -U local-admin -d proximity

# Check recent activity
SELECT * FROM proximity.user_perimeter_state ORDER BY updated_at DESC LIMIT 10;

# Check incident data
SELECT incident_id, name, ST_AsText(location) as location_text, radius_meters 
FROM proximity.incidents WHERE status = 'active';
```

#### Manual Redis Inspection
```bash
# Connect to Redis
docker exec -it horizon-platform-dev-redis-1 redis-cli

# List all keys
KEYS *

# Check specific perimeter state
HGETALL user:perimeter:11111111-1111-1111-1111-111111111111:incident-id
```

## Cleanup

### Stop All Services

```bash
# Stop all containers
docker compose --profile proximity-alerts down
docker compose --profile migrations down

# Remove volumes (optional - will delete all data)
docker compose --profile proximity-alerts down -v
docker compose --profile migrations down -v
```

### Clean Up Images

```bash
# Remove built images
docker rmi horizon-platform-proximity-alerts-af2
docker rmi horizon-platform-proximity-alerts-migrate

# Clean up unused images
docker image prune -f
```

### Clean Up Azure Resources (Event Hub approach)

```bash
# Delete resource group (removes all resources)
az group delete --name proximity-test-rg --yes --no-wait
```

## Best Practices

### Development Workflow
- **Fast Iteration**: Use direct testing for quick development cycles
- **Integration Testing**: Use Docker approach for container validation
- **End-to-End Testing**: Use Event Hub approach for production simulation
- **Unit Testing**: Test business logic without external dependencies

### Security
- Use managed identity instead of connection strings in production
- Store secrets in Azure Key Vault
- Use least-privilege access policies
- Enable private endpoints for production

### Performance
- Use appropriate Event Hub SKU for your throughput needs
- Configure batch sizes based on your latency requirements
- Monitor Application Insights for performance metrics
- Use deployment slots for zero-downtime updates

### Monitoring
- Set up alerts for function failures
- Monitor Event Hub lag and throughput
- Track database performance metrics
- Use structured logging for better observability

### Container Configuration
- Use environment variables for configuration
- Implement health checks for containers
- Use multi-stage builds for smaller images
- Set appropriate resource limits

### Testing Strategy
- Test with realistic data volumes
- Verify error handling scenarios
- Monitor performance metrics
- Test container restart scenarios
