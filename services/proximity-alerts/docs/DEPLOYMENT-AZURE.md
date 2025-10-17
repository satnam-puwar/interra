# Deployment to Azure

This guide covers deploying the proximity alerts AF2 Docker image as an Azure Function with complete production setup, monitoring, and maintenance procedures.

## Prerequisites

- **Azure CLI**: Logged in with sufficient permissions
- **Docker**: For building and pushing images
- **Azure Container Registry (ACR)**: For storing container images
- **Azure Subscription**: With permissions to create resources
- **Event Hub Infrastructure**: Namespace and hub configured
- **PostgreSQL Database**: Azure Database for PostgreSQL or similar
- **Redis Cache**: Azure Cache for Redis or similar
- **Cosmos DB**: For notification queue and history

## Quick Start Deployment

```bash
# Set environment variables
RG=horizon-prox-prod
LOC=eastus
ACR_NAME=horizonproxacr$RANDOM
IMAGE_REPO=proximity-alerts-af2
IMAGE_TAG=$(git rev-parse --short HEAD)
FULL_IMAGE="${ACR_NAME}.azurecr.io/${IMAGE_REPO}:${IMAGE_TAG}"

# Create resources
az group create -n "$RG" -l "$LOC"
az acr create -n "$ACR_NAME" -g "$RG" --sku Basic --admin-enabled true
az acr login -n "$ACR_NAME"

# Build and push image
docker build -f services/proximity-alerts/adapters/azure-functions/af2-location-processor/Dockerfile.af2 -t "$FULL_IMAGE" .
docker push "$FULL_IMAGE"

# Deploy Function App
az functionapp create \
  -g "$RG" \
  -n "prox-af2-location-processor" \
  --storage-account "proxfuncstore$RANDOM" \
  --consumption-plan-location "$LOC" \
  --runtime node \
  --functions-version 4 \
  --deployment-container-image-name "$FULL_IMAGE"
```

## Detailed Deployment Steps

### Step 1: Create Resource Group and ACR

```bash
# Set deployment variables
RG=horizon-prox-prod
LOC=eastus
ACR_NAME=horizonproxacr$RANDOM  # Must be globally unique
IMAGE_REPO=proximity-alerts-af2
IMAGE_TAG=$(git rev-parse --short HEAD)
FULL_IMAGE="${ACR_NAME}.azurecr.io/${IMAGE_REPO}:${IMAGE_TAG}"

# Create resource group
az group create -n "$RG" -l "$LOC"

# Create Azure Container Registry
az acr create -n "$ACR_NAME" -g "$RG" --sku Basic --admin-enabled true

# Login to ACR
az acr login -n "$ACR_NAME"

# Verify ACR
az acr show -n "$ACR_NAME" -g "$RG" --query loginServer -o tsv
```

### Step 2: Build and Push Docker Image

```bash
# Build the AF2 image
docker build -f services/proximity-alerts/adapters/azure-functions/af2-location-processor/Dockerfile.af2 -t "$FULL_IMAGE" .

# Push to ACR
docker push "$FULL_IMAGE"

# Verify image in ACR
az acr repository list -n "$ACR_NAME" -o table
az acr repository show-tags -n "$ACR_NAME" --repository "$IMAGE_REPO" -o table
```

### Step 3: Create Storage Account

```bash
# Create storage account for Function App
STORAGE_NAME=proxfuncstore$RANDOM  # Must be globally unique
az storage account create \
  -n "$STORAGE_NAME" \
  -g "$RG" \
  -l "$LOC" \
  --sku Standard_LRS \
  --kind StorageV2

# Verify storage account
az storage account show -n "$STORAGE_NAME" -g "$RG" --query provisioningState
```

### Step 4: Create Function App

#### Option A: Consumption Plan (Serverless)

```bash
# Create Function App with Consumption plan
FUNC_NAME=prox-af2-location-processor
az functionapp create \
  -g "$RG" \
  -n "$FUNC_NAME" \
  --storage-account "$STORAGE_NAME" \
  --consumption-plan-location "$LOC" \
  --runtime node \
  --functions-version 4 \
  --deployment-container-image-name "$FULL_IMAGE" \
  --os-type Linux
```

#### Option B: Elastic Premium Plan (Better Performance)

```bash
# Create App Service Plan
PLAN_NAME=prox-func-plan
az functionapp plan create \
  -g "$RG" \
  -n "$PLAN_NAME" \
  --location "$LOC" \
  --number-of-workers 1 \
  --sku EP1 \
  --is-linux

# Create Function App with Elastic Premium plan
FUNC_NAME=prox-af2-location-processor
az functionapp create \
  -g "$RG" \
  -p "$PLAN_NAME" \
  -n "$FUNC_NAME" \
  --storage-account "$STORAGE_NAME" \
  --functions-version 4 \
  --deployment-container-image-name "$FULL_IMAGE" \
  --os-type Linux
```

### Step 5: Configure App Settings

```bash
# Configure core environment variables
az functionapp config appsettings set -g "$RG" -n "$FUNC_NAME" --settings \
  FUNCTIONS_WORKER_RUNTIME=node \
  NODE_ENV=production \
  WEBSITE_RUN_FROM_PACKAGE=0 \
  FUNCTIONS_EXTENSION_VERSION=~4

# Configure Event Hub settings
az functionapp config appsettings set -g "$RG" -n "$FUNC_NAME" --settings \
  EH_CONN="Endpoint=sb://your-namespace.servicebus.windows.net/;SharedAccessKeyName=RootManageSharedAccessKey;SharedAccessKey=your-key" \
  EH_LOCATIONS="locations-eh" \
  EH_CONSUMER_GROUP="af2-cg"

# Configure database settings
az functionapp config appsettings set -g "$RG" -n "$FUNC_NAME" --settings \
  PG_CONNECTION_STRING="postgresql://user:pass@host:5432/db" \
  REDIS_URL="redis://host:6379"

# Configure Cosmos DB settings
az functionapp config appsettings set -g "$RG" -n "$FUNC_NAME" --settings \
  COSMOS_ENDPOINT="https://your-account.documents.azure.com:443/" \
  COSMOS_KEY="your-cosmos-key" \
  COSMOS_DB="proximity-db" \
  COSMOS_AUTO_PROVISION="true"

# Configure proximity alerts settings
az functionapp config appsettings set -g "$RG" -n "$FUNC_NAME" --settings \
  PERIMETER_REMINDER_INTERVAL_MS=1800000 \
  CATCHUP_MIN_DISTANCE_METERS=200 \
  CATCHUP_MIN_INTERVAL_MS=300000 \
  USER_LOCATIONS_GEOHASH_PRECISION=5

# Configure logging
az functionapp config appsettings set -g "$RG" -n "$FUNC_NAME" --settings \
  LOG_LEVEL=info \
  APPINSIGHTS_INSTRUMENTATIONKEY="your-instrumentation-key"
```

### Step 6: Grant ACR Permissions

#### Option A: Managed Identity (Recommended)

```bash
# Enable managed identity
PRINCIPAL_ID=$(az functionapp identity assign -g "$RG" -n "$FUNC_NAME" --query principalId -o tsv)

# Get ACR resource ID
ACR_ID=$(az acr show -n "$ACR_NAME" -g "$RG" --query id -o tsv)

# Grant AcrPull role
az role assignment create \
  --assignee "$PRINCIPAL_ID" \
  --scope "$ACR_ID" \
  --role "AcrPull"
```

#### Option B: Admin Credentials (Not Recommended for Production)

```bash
# Get admin credentials
az acr credential show -n "$ACR_NAME" --query username -o tsv
az acr credential show -n "$ACR_NAME" --query passwords[0].value -o tsv

# Configure in Function App (if using admin credentials)
az functionapp config appsettings set -g "$RG" -n "$FUNC_NAME" --settings \
  DOCKER_REGISTRY_SERVER_URL="https://${ACR_NAME}.azurecr.io" \
  DOCKER_REGISTRY_SERVER_USERNAME="$(az acr credential show -n "$ACR_NAME" --query username -o tsv)" \
  DOCKER_REGISTRY_SERVER_PASSWORD="$(az acr credential show -n "$ACR_NAME" --query passwords[0].value -o tsv)"
```

### Step 7: Enable Event Hub Trigger

```bash
# Remove disable flag (if present)
az functionapp config appsettings delete -g "$RG" -n "$FUNC_NAME" --setting-names AzureWebJobs.locationProcessor.Disabled

# Verify function is enabled
az functionapp function list -g "$RG" -n "$FUNC_NAME" -o table
```

## Post-Deployment Testing

### Step 1: Verify Function is Running

```bash
# Check Function App status
az functionapp show -g "$RG" -n "$FUNC_NAME" --query state

# Check function status
az functionapp function list -g "$RG" -n "$FUNC_NAME" -o table

# Get Function App URL
az functionapp show -g "$RG" -n "$FUNC_NAME" --query defaultHostName -o tsv
```

### Step 2: Monitor Logs

```bash
# Stream logs in real-time
az functionapp log tail -g "$RG" -n "$FUNC_NAME"

# Get recent logs
az functionapp log download -g "$RG" -n "$FUNC_NAME" --log-file logs.zip
```

### Step 3: Send Test Events

```bash
# Set Event Hub variables
EH_NS=your-eventhub-namespace
EH_RG=your-eventhub-resource-group

# Send test location event
az eventhubs event send \
  --resource-group "$EH_RG" \
  --namespace-name "$EH_NS" \
  --eventhub-name locations-eh \
  --body '{
    "userId": "11111111-1111-1111-1111-111111111111",
    "lat": 40.7589,
    "lon": -73.9851,
    "proximityKm": 2,
    "timestamp": '$(date +%s000)'
  }'
```

### Step 4: Verify Processing

```bash
# Check Function App logs for processing
az functionapp log tail -g "$RG" -n "$FUNC_NAME" | grep -E "(locationProcessor|Successfully processed)"

# Verify database state (if accessible)
# Check PostgreSQL for user_perimeter_state updates
# Check Redis for cached state
# Check Cosmos DB for notification jobs
```

## Monitoring and Observability

### Application Insights Setup

```bash
# Create Application Insights workspace
az monitor app-insights component create \
  -g "$RG" \
  -l "$LOC" \
  -a "prox-af2-ai"

# Get instrumentation key
INSTRUMENTATION_KEY=$(az monitor app-insights component show \
  -g "$RG" \
  -a "prox-af2-ai" \
  --query instrumentationKey -o tsv)

# Configure in Function App
az functionapp config appsettings set \
  -g "$RG" \
  -n "$FUNC_NAME" \
  --settings APPINSIGHTS_INSTRUMENTATIONKEY="$INSTRUMENTATION_KEY"
```

### Custom Metrics and Alerts

```bash
# Create alert for function failures
az monitor metrics alert create \
  -n "Function Failures" \
  -g "$RG" \
  --scopes "/subscriptions/{subscription-id}/resourceGroups/$RG/providers/Microsoft.Web/sites/$FUNC_NAME" \
  --condition "count Microsoft.Web/sites/functions/result == 'Failure' > 5" \
  --description "Alert when function failures exceed threshold"

# Create alert for high latency
az monitor metrics alert create \
  -n "High Function Latency" \
  -g "$RG" \
  --scopes "/subscriptions/{subscription-id}/resourceGroups/$RG/providers/Microsoft.Web/sites/$FUNC_NAME" \
  --condition "avg Microsoft.Web/sites/functions/duration > 5000" \
  --description "Alert when function duration exceeds 5 seconds"
```

### Log Analytics Queries

```kusto
// Function execution summary
traces
| where timestamp > ago(1h)
| where message has "locationProcessor"
| summarize count() by bin(timestamp, 5m)
| render timechart

// Error analysis
traces
| where timestamp > ago(1h)
| where severityLevel >= 3
| project timestamp, message, customDimensions
| order by timestamp desc

// Performance metrics
traces
| where timestamp > ago(1h)
| where message has "Successfully processed location events"
| extend duration = toreal(customDimensions.duration)
| summarize avg(duration), max(duration), count() by bin(timestamp, 5m)
| render timechart
```

## Deployment Slots

### Create Staging Slot

```bash
# Create staging slot
az functionapp deployment slot create \
  -g "$RG" \
  -n "$FUNC_NAME" \
  --slot staging

# Deploy to staging
az functionapp config container set \
  -g "$RG" \
  -n "$FUNC_NAME" \
  --slot staging \
  --docker-custom-image-name "$FULL_IMAGE"

# Configure staging-specific settings
az functionapp config appsettings set \
  -g "$RG" \
  -n "$FUNC_NAME" \
  --slot staging \
  --settings SLOT_SETTING=staging
```

### Swap Slots

```bash
# Swap staging to production
az functionapp deployment slot swap \
  -g "$RG" \
  -n "$FUNC_NAME" \
  --slot staging \
  --target-slot production

# Verify swap
az functionapp show -g "$RG" -n "$FUNC_NAME" --query deploymentSlots[0].name -o tsv
```

## Production Hardening

### Security Configuration

```bash
# Enable HTTPS only
az functionapp config set -g "$RG" -n "$FUNC_NAME" --https-only true

# Configure managed identity for database access
az functionapp identity assign -g "$RG" -n "$FUNC_NAME"

# Use Key Vault for secrets (recommended)
az keyvault create -n "prox-kv-$RANDOM" -g "$RG" -l "$LOC"

# Store secrets in Key Vault
az keyvault secret set --vault-name "prox-kv-$RANDOM" --name "cosmos-key" --value "your-cosmos-key"
az keyvault secret set --vault-name "prox-kv-$RANDOM" --name "eh-conn" --value "your-eventhub-connection"

# Configure Function App to use Key Vault
az functionapp config appsettings set \
  -g "$RG" \
  -n "$FUNC_NAME" \
  --settings \
  COSMOS_KEY="@Microsoft.KeyVault(SecretUri=https://prox-kv-$RANDOM.vault.azure.net/secrets/cosmos-key/)" \
  EH_CONN="@Microsoft.KeyVault(SecretUri=https://prox-kv-$RANDOM.vault.azure.net/secrets/eh-conn/)"
```

### Performance Optimization

```bash
# Configure connection pooling
az functionapp config appsettings set \
  -g "$RG" \
  -n "$FUNC_NAME" \
  --settings \
  PG_POOL_MIN=2 \
  PG_POOL_MAX=10 \
  REDIS_POOL_MIN=2 \
  REDIS_POOL_MAX=10

# Configure batch processing
az functionapp config appsettings set \
  -g "$RG" \
  -n "$FUNC_NAME" \
  --settings \
  EH_MAX_BATCH_SIZE=10 \
  EH_MAX_WAIT_TIME_SEC=5

# Enable application insights sampling
az functionapp config appsettings set \
  -g "$RG" \
  -n "$FUNC_NAME" \
  --settings \
  APPINSIGHTS_SAMPLING_PERCENTAGE=10
```

### Backup and Recovery

```bash
# Enable backup for storage account
az storage account update \
  -n "$STORAGE_NAME" \
  -g "$RG" \
  --enable-hierarchical-namespace false \
  --enable-https-traffic-only true

# Configure Cosmos DB backup
az cosmosdb update \
  -n "your-cosmos-account" \
  -g "$RG" \
  --backup-policy-type Periodic \
  --backup-interval 240 \
  --backup-retention 8
```

## Updates and Rollbacks

### Deploy New Version

```bash
# Build new image with updated tag
NEW_TAG=$(git rev-parse --short HEAD)
NEW_IMAGE="${ACR_NAME}.azurecr.io/${IMAGE_REPO}:${NEW_TAG}"

# Build and push new image
docker build -f services/proximity-alerts/adapters/azure-functions/af2-location-processor/Dockerfile.af2 -t "$NEW_IMAGE" .
docker push "$NEW_IMAGE"

# Update Function App to new image
az functionapp config container set \
  -g "$RG" \
  -n "$FUNC_NAME" \
  --docker-custom-image-name "$NEW_IMAGE"
```

### Rollback to Previous Version

```bash
# Rollback to previous image
az functionapp config container set \
  -g "$RG" \
  -n "$FUNC_NAME" \
  --docker-custom-image-name "$PREVIOUS_IMAGE"
```

### Blue-Green Deployment

```bash
# Deploy to staging slot first
az functionapp config container set \
  -g "$RG" \
  -n "$FUNC_NAME" \
  --slot staging \
  --docker-custom-image-name "$NEW_IMAGE"

# Test staging slot
# ... run tests ...

# Swap to production
az functionapp deployment slot swap \
  -g "$RG" \
  -n "$FUNC_NAME" \
  --slot staging \
  --target-slot production
```

## Troubleshooting

### Common Deployment Issues

#### Container Won't Start

**Symptoms**: Function App shows "Container failed to start"
**Causes**:
- Invalid container image
- Missing environment variables
- Resource constraints

**Solutions**:
```bash
# Check container logs
az functionapp log tail -g "$RG" -n "$FUNC_NAME"

# Verify image exists in ACR
az acr repository show-tags -n "$ACR_NAME" --repository "$IMAGE_REPO"

# Check environment variables
az functionapp config appsettings list -g "$RG" -n "$FUNC_NAME" -o table
```

#### Function Not Triggering

**Symptoms**: No function executions despite events being sent
**Causes**:
- Event Hub connection issues
- Wrong consumer group
- Function disabled

**Solutions**:
```bash
# Check Event Hub connection
az functionapp config appsettings list -g "$RG" -n "$FUNC_NAME" --query "[?name=='EH_CONN']"

# Verify consumer group exists
az eventhubs eventhub consumer-group show \
  --resource-group "$EH_RG" \
  --namespace-name "$EH_NS" \
  --eventhub-name locations-eh \
  --name af2-cg

# Check function status
az functionapp function list -g "$RG" -n "$FUNC_NAME" -o table
```

#### High Latency

**Symptoms**: Function executions taking too long
**Causes**:
- Cold start delays
- Database connection issues
- Resource constraints

**Solutions**:
```bash
# Check Application Insights metrics
# Monitor function duration and cold starts

# Consider Elastic Premium plan for better performance
az functionapp plan create \
  -g "$RG" \
  -n "$PLAN_NAME" \
  --location "$LOC" \
  --sku EP1 \
  --is-linux

# Optimize database connections
az functionapp config appsettings set \
  -g "$RG" \
  -n "$FUNC_NAME" \
  --settings PG_POOL_MAX=20
```

### Monitoring and Debugging

#### Application Insights Queries

```kusto
// Function execution timeline
traces
| where timestamp > ago(1h)
| where message has "locationProcessor"
| project timestamp, message, customDimensions
| order by timestamp desc

// Error analysis
exceptions
| where timestamp > ago(1h)
| project timestamp, type, message, details
| order by timestamp desc

// Performance analysis
requests
| where timestamp > ago(1h)
| where name has "locationProcessor"
| summarize avg(duration), max(duration), count() by bin(timestamp, 5m)
| render timechart
```

#### Health Checks

```bash
# Check Function App health
az functionapp show -g "$RG" -n "$FUNC_NAME" --query state

# Check function status
az functionapp function list -g "$RG" -n "$FUNC_NAME" -o table

# Monitor metrics
az monitor metrics list \
  --resource "/subscriptions/{subscription-id}/resourceGroups/$RG/providers/Microsoft.Web/sites/$FUNC_NAME" \
  --metric "FunctionExecutionCount" \
  --interval PT1M
```

## Cleanup

### Remove All Resources

```bash
# Delete resource group (removes all resources)
az group delete -n "$RG" --yes --no-wait

# Verify deletion
az group show -n "$RG"
```

### Partial Cleanup

```bash
# Delete specific resources
az functionapp delete -g "$RG" -n "$FUNC_NAME" --yes
az storage account delete -n "$STORAGE_NAME" -g "$RG" --yes
az acr delete -n "$ACR_NAME" -g "$RG" --yes
```

## Best Practices

### Security
- Use managed identity for authentication
- Store secrets in Azure Key Vault
- Enable HTTPS only
- Use private endpoints for sensitive resources
- Implement least-privilege access

### Performance
- Use appropriate Function App plan for your needs
- Optimize database connection pooling
- Monitor cold start performance
- Use deployment slots for zero-downtime updates
- Implement proper caching strategies

### Monitoring
- Set up comprehensive alerting
- Use Application Insights for observability
- Monitor both technical and business metrics
- Implement health checks
- Track performance trends

### Maintenance
- Regular security updates
- Monitor resource usage and costs
- Implement automated backups
- Use infrastructure as code
- Document deployment procedures
