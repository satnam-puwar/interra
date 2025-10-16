# Event Hub Trigger Test: End-to-End Guide

This guide explains how to run the Event Hub–triggered end-to-end test for the AF2 location processor, describes all options, and details what happens under the hood.

- Script: `scripts/test-proximity-af2-eventhub.sh`
- NPM script alias: `pnpm test:proximity:eh-trigger`
- Function app directory: `services/proximity-alerts/adapters/azure-functions/af2-location-processor`

For a broader, per‑feature test plan covering unit, integration, and multiple E2E scenarios, see `docs/TEST-PLAN.md`.

## Quick start

Example invocation (replace placeholders):

```bash
pnpm test:proximity:eh-trigger \
  --eh-conn "Endpoint=sb://<namespace>.servicebus.windows.net/;SharedAccessKeyName=<policy>;SharedAccessKey=<key>" \
  --eh-hub locations-eh \
  --user 11111113-1111-1111-1111-111111111111 \
  --lat 40.7589 --lon -73.9851 --proximityKm 2 \
  --seed-incident \
  --require-consume \
  --host-wait 40 \
  --consume-wait 20 \
  --use-cosmos \
  --verify-cosmos-jobs
```

What this does:
- Starts Postgres and Redis (Docker), runs proximity migrations
- Enables the AF2 Event Hub trigger and starts the Functions host locally
- Optionally seeds an incident near the provided lat/lon
- Publishes a location event for the given user to your Event Hub
- Waits for processing, then verifies DB/Redis and optionally Cosmos DB
- Asserts that consumption happened (if `--require-consume`)

## All options

- `--eh-conn <string>` (required)
  - Event Hubs connection string with Send+Listen. Can also be provided via `EH_CONN` env var.
- `--eh-hub <name>` (default: `locations-eh`)
  - Event Hub (hub) name for publishing and triggering.
- `--user <uuid>` (default: `11111111-1111-1111-1111-111111111111`)
  - Test user ID included in the published event.
- `--lat <number>` `--lon <number>` (defaults: Times Square)
  - Coordinates for the test location event.
- `--proximityKm <number>` (default: `2`)
  - Approximate radius used in the publish helper to craft the event payload.
- `--no-install`
  - Skip `pnpm install` for faster iteration.
- `--keep-host`
  - Leave the Functions host running after the script finishes (prints PID and log path).
- `--skip-migrations`
  - Skip running Flyway migrations (assumes DB already prepared).
- `--seed-incident`
  - Inserts a synthetic active incident at the provided coordinates to guarantee a perimeter match.
- `--require-consume`
  - Fails if no perimeter state rows are found for the user after processing.
- `--debug-host`
  - Prints the full Functions host log at the end.
- `--host-wait <seconds>` (default: `45`)
  - Max time to wait for the Functions host to reach “Job host started”.
- `--consume-wait <seconds>` (default: `12`)
  - Time to wait after publishing the event before running verifications.
- `--use-cosmos`
  - Enables real Cosmos DB usage based on `local.settings.json` values (disables `SKIP_COSMOS_VERIFY`).
- `--verify-cosmos-jobs`
  - After processing, runs the `query-cosmos-jobs.ts` tool to list jobs/history (implies `--use-cosmos`).

## What happens under the hood

1. Prereqs check
   - Verifies `pnpm` and `func` (Azure Functions Core Tools) are available.
2. Install dependencies (unless `--no-install`)
3. Start infrastructure
   - `docker compose up` for Postgres and Redis; waits for Postgres readiness.
   - Runs proximity-alerts Flyway migrations (unless `--skip-migrations`).
4. Prepare `local.settings.json`
   - Ensures the Event Hub trigger is enabled by removing `AzureWebJobs.locationProcessor.Disabled`.
   - Sets `EH_CONN`, `EH_LOCATIONS`, `EH_CONSUMER_GROUP` values.
   - Ensures `AzureWebJobsStorage` is set (Azurite or a real storage account).
   - If `--use-cosmos`:
     - Removes `SKIP_COSMOS_VERIFY` so Cosmos infra is verified/used.
     - If `COSMOS_CONNECTION_STRING` is present and not dummy:
       - Parses and sets `COSMOS_ENDPOINT`, `COSMOS_KEY`, `COSMOS_DB`, and `COSMOS_AUTO_PROVISION`.
     - Otherwise logs a warning that Cosmos interaction will fail.
   - If not `--use-cosmos`:
     - Sets `SKIP_COSMOS_VERIFY=true` and provides dummy Cosmos values so DI validation passes.
5. Build AF2 DI bundle
   - Runs `pnpm run build:af2-di` to produce the dependency container at the expected path for the function handler.
6. Start the Functions host
   - Launches `func start` in the AF2 directory, finds an available port (default 7072), and tails logs to a temp file.
   - Waits up to `--host-wait` seconds for “Job host started”.
7. Optional: Seed an incident
   - Inserts an active incident near the provided coordinates to ensure proximity.
8. Publish the test location event
   - Exports `EH_CONN` and `EH_LOCATIONS`, runs `scripts/publish-location-event.ts` with provided user/lat/lon.
9. Wait for processing
   - Sleeps for `--consume-wait` seconds to allow the AF2 processor to run.
10. Verify results
    - Postgres: queries recent rows in `proximity.user_perimeter_state` and for the test user.
    - Redis: prints `user:location:<userId>` hash if present (sanity check for recent location caching).
    - Functions log: shows recent lines tagged with `locationProcessor`.
    - Cosmos (if `--verify-cosmos-jobs`):
      - Reads Cosmos configuration from `local.settings.json`.
      - Runs `scripts/query-cosmos-jobs.ts` to list jobs for the user, all jobs, and history.
11. Assert consumption (if `--require-consume`)
    - Fails if no perimeter state row exists for the user and no “Successfully processed location events” log is found.
12. Cleanup
    - Stops the Functions host unless `--keep-host` is set.

## Data flow in the processor

- The Event Hub trigger invokes AF2 `locationProcessor`.
- Location events are validated and routed to the location processing service.
- The service computes proximity transitions using PostGIS and the existing perimeter state:
  - `entry`: always notifies
  - `stay_inside`: may notify (reminder) based on `PERIMETER_REMINDER_INTERVAL_MS`
  - `exit`: tracked for state, no notification
- Notifications are deduped and enqueued:
  - `NotificationQueueService` calls `CosmosService.shouldEnqueue` and `enqueueNotification`.
  - Writes a job to `notification_jobs` only if history+in-flight checks are clear.
- Delivery history is not written here; a downstream worker marks job status and writes to `notification_history` after delivery.

## Expected outputs

- Postgres rows in `proximity.user_perimeter_state` for the user/incident (entry or stay_inside).
- Redis entries for `user:perimeter:<userId>:<incidentId>` and possibly `user:location:<userId>`.
- Functions log lines containing `locationProcessor` showing processing steps.
- Cosmos (when enabled): New `PENDING` job(s) in `notification_jobs`; history is usually empty unless a delivery worker is running.

## Troubleshooting

- Missing Azure Functions Core Tools
  - Install v4; ensure `func` is on PATH.
- Host doesn’t start
  - Check Node.js version in the log; use a supported LTS (e.g., Node 20).
  - Port conflict on 7072: script auto-selects a free port; if still failing, kill stray `func` processes.
- Event Hub connection errors
  - Error: "Ip has been prevented to connect to the endpoint"
    - Cause: Your current public IP is blocked by Event Hubs networking (firewall rules, selected networks, or private endpoints).
    - Fix options:
      - Azure portal: Event Hubs Namespace → Networking
        - If using Public network access: set to "Selected networks" and add your current public IP, or temporarily set to "Enabled" for testing.
        - If using Private endpoints: connect your machine to the VNet (VPN/ExpressRoute) so you can reach the private endpoint.
        - Ensure the Event Hub consumer group used by the function (default: `af2-cg`) exists on the `--eh-hub`.
      - Azure CLI (examples):
        - Add your IP to the namespace allowlist
          - az eventhubs namespace network-rule add --resource-group <rg> --namespace-name <ns> --ip-address <your_public_ip> --action Allow
        - Ensure public network access is enabled (if desired)
          - az eventhubs namespace update --resource-group <rg> --name <ns> --public-network-access Enabled
        - Create the consumer group if needed
          - az eventhubs eventhub consumer-group create --resource-group <rg> --namespace-name <ns> --eventhub-name <hub> --name af2-cg
      - Get your public IP (macOS):
        - curl -s ifconfig.me
    - After applying changes, re-run the script.
  - Ensure `--eh-conn` is valid and has Send+Listen; confirm your network can reach the namespace (corporate VPNs/firewalls may block AMQP over TLS on port 5671).
- Trigger requires storage
  - Ensure `AzureWebJobsStorage` is set (`UseDevelopmentStorage=true` for Azurite or a real storage connection string).
- Postgres not ready
  - The script waits up to ~30s; extend or verify the container is healthy.
- Cosmos verification fails
  - Use `--use-cosmos` only if `local.settings.json` has a real `COSMOS_CONNECTION_STRING` or endpoint/key; otherwise you can skip Cosmos with default behavior.

- Docker daemon not running (macOS)
  - Error: "Cannot connect to the Docker daemon at ... Is the docker daemon running?"
    - Start Docker Desktop and wait until it shows "Docker is running".
    - Verify with: docker info
    - Re-run the script.

## Security notes

- Do not commit secrets (Event Hub connection strings, Cosmos keys). These are used locally via the script and `local.settings.json`.
- Prefer using environment variables or injected settings for local runs.

## References

- Script: `scripts/test-proximity-af2-eventhub.sh`
- Publisher: `services/proximity-alerts/adapters/azure-functions/af2-location-processor/scripts/publish-location-event.ts`
- Cosmos query tool: `services/proximity-alerts/adapters/azure-functions/af2-location-processor/scripts/query-cosmos-jobs.ts`
- AF2 handler: `services/proximity-alerts/adapters/azure-functions/af2-location-processor/locationProcessor/index.js`
- Processor services and Cosmos logic:
  - `services/proximity-alerts/app/services/location-processor.service.ts`
  - `services/proximity-alerts/app/services/notification-queue.service.ts`
  - `services/proximity-alerts/app/services/cosmos.service.ts`
