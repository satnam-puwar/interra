# Proximity Alerts - AF2 Location Processor

This service provides the AF2 Azure Function to process user location events and drive proximity notifications using PostGIS, Redis, Cosmos DB, and Event Hubs.

AF1 is intentionally skipped per project scope.

## Structure

- `azure-functions/af2-location-processor/`
  - Azure Functions app (Node.js) with Event Hub trigger
  - `functions/locationProcessor/` — AF2 handler (`index.js`) and binding (`function.json`)
  - `host.json`, `package.json`
  - co-located tests, e.g. `functions/locationProcessor/index.spec.ts`
- `app/` — infrastructure services (Redis, Cosmos, DB, Event Hub), proximity services
- `domain/` — validation and domain rules (geospatial/jobs removed; PostGIS used instead)
- `infrastructure/database/` — Flyway migrations and seed SQL
- `types/` — shared DTOs and type aliases
- `Dockerfile.af2` — build AF2 container image with pnpm
- `Dockerfile.proximity-alerts-migrations` — Flyway container for DB migrations

## Key Decisions

- Distance calculations use PostGIS functions in queries; Haversine helpers removed.
- No Fastify API; only AF2 function is deployed.
- Handler is JavaScript (`index.js`) for simple Azure Functions hosting; TS sources used by AF2 are transpiled into CommonJS and copied under `/_compiled`.

## Environment Variables

Add these to your environment (see `services/proximity-alerts/env.template` for a starting point):

- `EH_CONN` — Azure Event Hubs connection string
- `EH_LOCATIONS` — Event Hub name for location events (default `locations-eh`)
- `EH_CONSUMER_GROUP` — Consumer group (default `af2-cg`)
- `AzureWebJobsStorage` — AzureWebJobs storage (local dev: `UseDevelopmentStorage=true`)
- Redis, Cosmos, and Postgres variables as required by services (see `di.ts` and service constructors)

## Build Overview

The AF2 image is built from the monorepo using pnpm:

1. Install workspace dependencies via pnpm at repo root
2. Transpile only required TS modules from `services/proximity-alerts` into CommonJS using `tsconfig.af2.json` → `af2-dist`
3. Copy the Azure Function app (`azure-functions/af2-location-processor/`) to `/home/site/wwwroot`
4. Copy the compiled CommonJS outputs to `/home/site/wwwroot/_compiled`
5. Start the Azure Functions host

See `services/proximity-alerts/Dockerfile.af2` for the full steps.

## Migrations (Flyway)

- SQL lives under `services/proximity-alerts/infrastructure/database/migrations`
- The Flyway image is configured by `services/proximity-alerts/Dockerfile.proximity-alerts-migrations`
- Use the existing compose target `proximity-alerts-migrate` (see root `docker-compose.yml`)

### Local Migrations

```bash
# Start database and create databases
docker compose --profile migrations up --build dev-pg-1 dev-pg-1-create-databases

# Run proximity-alerts migrations
docker compose --profile migrations up --build proximity-alerts-migrate
```

## Local Development - AF2

```bash
# Build and run only AF2 (uses Azure Functions host on port 80 in container)
docker compose --profile proximity-alerts up --build proximity-alerts-af2
```

### Send a test Event Hub message

With the AF2 container running (above), you can publish a test location event to trigger the function:

```bash
# Set your Event Hubs connection string
export EH_CONN="<event hubs connection string>"
# Optional: override defaults
export EH_LOCATIONS="locations-eh"
export TEST_USER_ID="11111111-1111-1111-1111-111111111111"
export TEST_LAT=37.7749
export TEST_LON=-122.4194

# Send a location event
pnpm tsx services/proximity-alerts/scripts/send-location-event.ts
```

You should see structured logs in the AF2 container similar to:

```
{"level":30,"service":"proximity-alerts-af2","count":1,"partitionId":"0","msg":"Received location events"}
```

## CI/CD Deployment (Example)

1. Build and push the AF2 image (using `services/proximity-alerts/Dockerfile.af2`)
2. Run Flyway migrations using `Dockerfile.proximity-alerts-migrations`
3. Deploy the AF2 image to your Azure Functions container app

### Sample Build Commands

```bash
# in repo root
export IMAGE=ghcr.io/your-org/proximity-alerts-af2:$(git rev-parse --short HEAD)

# build AF2 image
docker build -f services/proximity-alerts/Dockerfile.af2 -t $IMAGE .

docker push $IMAGE
```

### Deploy to Azure (Container)

- Create an Azure Function App configured for custom container
- Set App Settings (env vars) to match the ones listed above
- Point the Function App to the pushed AF2 image ($IMAGE)

## Handler Details

- `azure-functions/af2-location-processor/functions/locationProcessor/function.json` binds to Event Hub (`EH_CONN`, `EH_LOCATIONS`, `EH_CONSUMER_GROUP`)
- `index.js` uses pino for structured logging and can import compiled modules from `/_compiled`
  - Example: `require('../../_compiled/domain/events/validators.js')`

## Reusing Modules

- pnpm workspaces are used to install monorepo dependencies once
- Only required TS in `services/proximity-alerts` is transpiled and made available to the function
- You can import any compiled module via `require('../../_compiled/...')` from the function handler

## Testing

- Tests are co-located in the respective domains (existing domain tests remain)
- For `af2-location-processor`, consider adding unit tests near `functions/locationProcessor/index.js`

## Troubleshooting

- If the function cannot resolve compiled modules, ensure the `af2-dist` folder was generated and copied to `/_compiled` at build time
- Verify environment variables (Event Hub connection/name/consumer group) are set in the container/app settings
