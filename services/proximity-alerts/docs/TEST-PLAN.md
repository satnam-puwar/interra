# Proximity Alerts — Comprehensive Test Plan

This document defines a complete test strategy for the Proximity Alerts service, organized per feature with multiple scenarios and a final end‑to‑end checklist. It aligns with the existing unit tests and the local/E2E tooling in this repo.

- Service path: `services/proximity-alerts`
- Unit tests: `services/proximity-alerts/__tests__/*.spec.ts`
- Local harness: `scripts/test-proximity-af2.sh`
- AF2 Event Hub E2E: `scripts/test-proximity-af2-eventhub.sh` (see also `docs/EVENTHUB-TRIGGER-TEST.md`)

## Test execution modes

- Unit tests (fast): run with Vitest to validate business logic in isolation.
- Local harness (no Event Hub): runs the processor against sample events with the trigger disabled.
- Event Hub E2E (AF2): spins up infra, starts the Functions host, publishes events to Event Hub, verifies DB/Redis and optionally Cosmos.

## Environment matrix (versions and toggles)

Validate core flows across these versions/configs:

- Node.js: 20.x (primary), 18.x (compat) — ensure Functions host Node version is supported.
- Azure Functions Core Tools v4 (required for Node 18+/20+; local AF2).
- Storage for triggers: Azurite (`UseDevelopmentStorage=true`) vs real Azure Storage connection string.
- Event Hubs: different consumer groups (default `af2-cg`, custom), alternate hub names via `EH_LOCATIONS`.
- Cosmos DB: disabled (default via `SKIP_COSMOS_VERIFY=true`), enabled with real Azure Cosmos connection or emulator; auto-provision on/off (`COSMOS_AUTO_PROVISION`).
- Postgres/Redis: via Docker Compose profiles (default).

Record Node/func/OS versions in test run notes when discrepancies arise.

## Prerequisites

- Docker Desktop running.
- pnpm (or corepack enabled) and Node LTS installed.
- Azure Functions Core Tools installed and in PATH (`func -v`).
- For Event Hub E2E: an Event Hubs namespace + hub and a connection string with Send+Listen.
- For Cosmos-enabled tests: a real Azure Cosmos connection or emulator credentials in `local.settings.json`.

## How to run (high level)

- Unit tests: `pnpm -w test` (or from `services/proximity-alerts` package scope as configured)
- Local harness: `./scripts/test-proximity-af2.sh [--no-install] [--rebuild] [--keep-containers]`
- Event Hub E2E: `./scripts/test-proximity-af2-eventhub.sh --eh-conn "..." [options]`
- All-in-one: `./scripts/test-proximity-all.sh [--no-install] [--fast] [--eh-conn "..."] [--use-cosmos] [--verify-cosmos-jobs]`

See `docs/EVENTHUB-TRIGGER-TEST.md` for full E2E options and troubleshooting.

---

## Feature A — Location event processing (EventHub -> processor)

Source:
- `app/services/location-processor.service.ts`
- Validators: `domain/events/validators.ts`

Key responsibilities:
- Subscribe to Event Hub batches, validate/rout events (LocationEvent; optional LOI events), process location events.
- Apply catch‑up guardrail based on movement/time thresholds.
- Find nearby incidents, compute perimeter transitions, enqueue deduped notifications, update Redis geospatial and location keys, update RGI for active LOIs.

Scenarios:

A1. Valid single location event — happy path
- Setup: One active incident within proximity; Cosmos disabled.
- Steps: Publish 1 LocationEvent for a user near the incident.
- Expected: `findIncidentsWithinPerimeter` called; `checkPerimeterTransition` returns an entry; notifications enqueued via `NotificationQueueService.enqueueTransitions`; Redis `user_locations:<geohash>` updated; `user:location:<user>` set with TTL; logs: “Successfully processed 1 location events…”

Sample data (save as `events/a1-single.json`):

```json
[
  {
    "userId": "11111111-1111-1111-1111-111111111111",
    "lat": 40.7589,
    "lon": -73.9851,
    "proximityKm": 2,
    "timestamp": 1739577600000
  }
]
```

Run (using existing publisher):

```bash
export EH_CONN="<your-event-hub-connection>"
export EH_LOCATIONS="locations-eh"
pnpm tsx services/proximity-alerts/adapters/azure-functions/af2-location-processor/scripts/publish-location-event.ts \
  --file services/proximity-alerts/docs/events/a1-single.json
```

A2. Invalid payload — skipped
- Setup: Publish an event missing required fields.
- Expected: Validation warns; event is skipped; no Redis/DB writes; logs show invalid payload warning.

A3. Mixed batch: valid + invalid
- Setup: Publish a batch with one valid LocationEvent and one invalid.
- Expected: Valid is processed; invalid skipped; batch summary logs counts for both categories.

Note: The current publisher validates event shape and will not send invalid payloads. For E2E invalid payload testing, send batches via a raw publisher (see note below). For unit-level invalid payload coverage, rely on `validators.spec.ts`.

Sample data (valid event only, save as `events/a3-mixed-valid.json`):

```json
[
  { "userId": "11111111-1111-1111-1111-111111111111", "lat": 40.7589, "lon": -73.9851, "proximityKm": 2 }
]
```

Raw publish option for an invalid extra record (bypasses the helper script; requires @azure/event-hubs in workspace):

```bash
node -e '
const { EventHubProducerClient } = require("@azure/event-hubs");
const cs = process.env.EH_CONN; const hub = process.env.EH_LOCATIONS;
(async () => {
  const p = new EventHubProducerClient(cs, hub);
  try {
    const batch = await p.createBatch();
    batch.tryAdd({ body: { userId: "11111111-1111-1111-1111-111111111111", lat: 40.7589, lon: -73.9851, proximityKm: 2 } });
    // Intentionally invalid payload (missing lat/lon):
    batch.tryAdd({ body: { userId: "bad-user" } });
    await p.sendBatch(batch);
    console.log("Published mixed batch");
  } finally { await p.close(); }
})();
'
```

A4. Zero events in batch
- Setup: Function receives an empty batch (can be simulated in unit test).
- Expected: Early return; no side effects; no errors.

A5. LOI event in location stream — enabled
- Setup: Set `enableLoiEventsInLocationStream=true` in config; include a valid LOI update event in the batch.
- Expected: `loiUpdateProcessorService.processLoiUpdate` called; location events continue to process as normal; final log counts both location and LOI events.

Note: The existing publisher only sends LocationEvent shapes. To push an LOI update into the same stream when `enableLoiEventsInLocationStream=true`, use a raw publish:

Sample raw publish (replace LOI fields with your schema):

```bash
node -e '
const { EventHubProducerClient } = require("@azure/event-hubs");
const cs = process.env.EH_CONN; const hub = process.env.EH_LOCATIONS;
(async () => {
  const p = new EventHubProducerClient(cs, hub);
  try {
    const b = await p.createBatch();
    // Valid LocationEvent
    b.tryAdd({ body: { userId: "11111111-1111-1111-1111-111111111111", lat: 40.7589, lon: -73.9851, proximityKm: 2 } });
    // LOI update event (example shape)
    b.tryAdd({ body: { type: "loi_update", loiId: "loi-123", userId: "11111111-1111-1111-1111-111111111111", action: "upsert", payload: { name: "Home" } } });
    await p.sendBatch(b);
    console.log("Published location + LOI batch");
  } finally { await p.close(); }
})();
'
```

A6. LOI event in location stream — disabled
- Setup: Default config; batch includes a LOI event.
- Expected: LOI event ignored; warning when neither validator matches.

A7. Catch‑up: first event forces catch‑up
- Setup: No `user:catchup:<user>` key in Redis; at least one recent incident in range since (now-1h).
- Steps: Send first location event for the user.
- Expected: `findRecentIncidentsWithinPerimeter` invoked; transitions evaluated and enqueued; `user:catchup:` hash populated with lat/lon/timestamp and TTL (1 day).

Run (seed an incident and send first event):

```bash
# Seed an incident near Times Square (radius 750m)
docker exec -i horizon-platform-dev-pg-1 psql -U local-admin -d proximity -c \
  "INSERT INTO proximity.incidents (tenant_id, name, description, location, radius_meters, status, metadata)
    VALUES (gen_random_uuid(), 'Catchup Seed', 'Recent incident for catch-up', ST_GeogFromText('SRID=4326;POINT(-73.9851 40.7589)'), 750, 'active', '{"seed":true}');"

# Publish the first-ever location for this user
export EH_CONN="<your-event-hub-connection>"; export EH_LOCATIONS="locations-eh"
pnpm tsx services/proximity-alerts/adapters/azure-functions/af2-location-processor/scripts/publish-location-event.ts \
  --user 11111111-1111-1111-1111-111111111111 --lat 40.7589 --lon -73.9851 --proximityKm 2
```

A8. Catch‑up: below distance/time thresholds — skip
- Setup: Existing `user:catchup` with recent timestamp and small movement (< min distance).
- Steps: Send event with minimal movement.
- Expected: No catch‑up recent-incidents query; normal incident scan still runs.

A9. Catch‑up: exceeds distance or time — run
- Setup: Existing `user:catchup` with old timestamp OR large movement (> threshold).
- Expected: Recent incidents query runs; transitions processed; key updated.

Sample sequence (simulate large move):

```bash
export EH_CONN="<your-event-hub-connection>"; export EH_LOCATIONS="locations-eh"
# Event 1: Midtown Manhattan
pnpm tsx services/proximity-alerts/adapters/azure-functions/af2-location-processor/scripts/publish-location-event.ts \
  --user 11111111-1111-1111-1111-111111111111 --lat 40.7589 --lon -73.9851 --proximityKm 2
# Event 2: Significant move to Central Park (triggers catch-up by distance)
pnpm tsx services/proximity-alerts/adapters/azure-functions/af2-location-processor/scripts/publish-location-event.ts \
  --user 11111111-1111-1111-1111-111111111111 --lat 40.7812 --lon -73.9665 --proximityKm 2
```

A10. Incident details missing during enrichment
- Setup: `incidentRepository.getById` returns null for an incident id returned by perimeter query.
- Expected: Error logged “Incident not found: …”; processing continues for remaining incidents.

A11. Dedup notification via Cosmos — shouldEnqueue=false
- Setup: Cosmos enabled; `shouldEnqueue` returns false for the (user, incident) pair.
- Expected: No job created; Redis geospatial/location still updated; no exceptions.

A12. RGI update path — active incidents present
- Setup: `reverseGeofenceService.findActiveIncidentsForUser` returns ≥1; `rgiIndexService.computeIncidentsForLoi` available.
- Expected: Each LOI triggers recompute with provided lat/lon; logs mention count of active incidents.

A13. RGI skip path — none present
- Setup: `findActiveIncidentsForUser` returns empty array.
- Expected: No RGI calls; no errors.

A14. Health check
- Steps: Call `healthCheck()` while consumer is healthy.
- Expected: resolves; when consumer throws, error surfaced with informative message.

Edge cases:
- Very large batch sizes (bounded by `maxBatchSize`) — ensure processing loops continue after a failure in one item.
- Processor start/stop idempotency — second `start()` fails with “already running”; `stop()` cleans up subscription and client.

Verification:
- Logs contain batch processing messages; Redis contains `user_locations:<geohash>` and `user:location:<user>` with TTL; when Cosmos enabled, jobs may be created; Postgres `proximity.user_perimeter_state` updated via PerimeterStateService.

---

## Feature B — Perimeter state and notifications

Source:
- `app/services/perimeter-state.service.ts`
- Interfaces/repos: `domain/interfaces/*`

Key responsibilities:
- Determine transitions: entry, exit, stay_inside, stay_outside.
- Decide when to notify (always on entry; reminders for sustained inside after a configured interval).
- Upsert state in Postgres and cache state in Redis with TTL.

Scenarios:

B1. Entry from outside
- Setup: Previous state absent or outside; current distance <= radius.
- Expected: transition=entry; shouldNotify=true; DB upsert with enteredAt, lastNotifiedAt set to now; notificationCount incremented; Redis hash updated; 7‑day TTL.

Sample data for an entry near a seeded incident (save as `events/b1-entry.json`):

```json
[
  { "userId": "22222222-2222-2222-2222-222222222222", "lat": 40.7589, "lon": -73.9851, "proximityKm": 2 }
]
```

Run:

```bash
export EH_CONN="<conn>"; export EH_LOCATIONS="locations-eh"
pnpm tsx services/proximity-alerts/adapters/azure-functions/af2-location-processor/scripts/publish-location-event.ts \
  --file services/proximity-alerts/docs/events/b1-entry.json
```

B2. Exit from inside
- Setup: Previous state inside; current distance > radius.
- Expected: transition=exit; shouldNotify=false; DB/Redis updated; enteredAt retained from original entry; lastNotifiedAt unchanged.

Sample data (inside then outside, save as `events/b2-exit.json`):

```json
[
  { "userId": "22222222-2222-2222-2222-222222222222", "lat": 40.7589, "lon": -73.9851, "proximityKm": 2, "timestamp": 1739577600000 },
  { "userId": "22222222-2222-2222-2222-222222222222", "lat": 40.6500, "lon": -73.9496, "proximityKm": 2, "timestamp": 1739577700000 }
]
```

Run:

```bash
export EH_CONN="<conn>"; export EH_LOCATIONS="locations-eh"
pnpm tsx services/proximity-alerts/adapters/azure-functions/af2-location-processor/scripts/publish-location-event.ts \
  --file services/proximity-alerts/docs/events/b2-exit.json
```

B3. Stay inside without reminder (not elapsed)
- Setup: Inside→inside; lastNotifiedAt is recent (< PERIMETER_REMINDER_INTERVAL_MS).
- Expected: transition=stay_inside; shouldNotify=false; DB/Redis updated; notificationCount unchanged.

B4. Stay inside with reminder (elapsed)
- Setup: Inside→inside; lastNotifiedAt is older than reminder interval.
- Expected: transition=stay_inside; shouldNotify=true; lastNotifiedAt updated to now; notificationCount incremented.

Sample sequence (short reminder window):

```bash
# In your Functions environment, set a small interval, e.g., 2s
export PERIMETER_REMINDER_INTERVAL_MS=2000
export EH_CONN="<conn>"; export EH_LOCATIONS="locations-eh"

# Entry event (inside)
pnpm tsx services/proximity-alerts/adapters/azure-functions/af2-location-processor/scripts/publish-location-event.ts \
  --user 33333333-3333-3333-3333-333333333333 --lat 40.7589 --lon -73.9851 --proximityKm 2

# Wait > 2s, then send another inside event for reminder
sleep 3
pnpm tsx services/proximity-alerts/adapters/azure-functions/af2-location-processor/scripts/publish-location-event.ts \
  --user 33333333-3333-3333-3333-333333333333 --lat 40.7589 --lon -73.9851 --proximityKm 2
```

B5. Stay outside
- Setup: Outside→outside.
- Expected: transition=stay_outside; shouldNotify=false; minimal updates as applicable.

B6. Redis-first read, DB fallback
- Setup: Redis missing state key; DB has state.
- Expected: Service reads DB, returns state, and backfills Redis cache.

B7. Parse Redis state
- Setup: Redis hash contains string fields; ensure parsing to booleans/numbers/dates is correct.
- Expected: Parsed `UserPerimeterState` fields set appropriately; missing values yield nulls.

Edge cases:
- Clock skew in tests: use fake timers to simulate reminder intervals.
- Extremely large distance values — stored as number or null when unknown.

---

## Feature C — Cosmos notification queueing

Source:
- `app/services/cosmos.service.ts`
- `app/services/notification-queue.service.ts`

Key responsibilities:
- Ensure database/containers (optional auto‑provision).
- Idempotent job creation; avoid duplicates via history/in‑flight checks.
- Provide job shard access for workers; track status updates; write history.

Scenarios:

C1. Infrastructure verify — auto‑provision on
- Setup: `COSMOS_AUTO_PROVISION=true`.
- Steps: Construct service and call `verifyInfrastructure()`.
- Expected: Database exists; `notification_jobs` and `notification_history` containers present; logs confirm.

C2. Infrastructure verify — auto‑provision off
- Setup: `COSMOS_AUTO_PROVISION=false` and containers missing.
- Expected: `verifyInfrastructure()` logs warnings; no throws; methods still await `_ready`.

C3. shouldEnqueue — both absent
- Setup: No history for (user,incident); no PENDING/PROCESSING job.
- Expected: returns true.

C4. shouldEnqueue — history exists
- Setup: Existing history doc.
- Expected: returns false.

C5. shouldEnqueue — in‑flight job exists
- Setup: Existing job with status PENDING or PROCESSING.
- Expected: returns false.

C6. enqueueNotification — job shape and idempotency
- Setup: Call `enqueueNotification` twice quickly for same (user,incident).
- Expected: First creates job; second hits 409 conflict and returns existing via `createJobIdempotent`.

Sample sequence (same (user,incident) should not create duplicates):

```bash
# Enable Cosmos in local.settings.json and run E2E with Cosmos enabled
./scripts/test-proximity-af2-eventhub.sh --eh-conn "<conn>" --use-cosmos --seed-incident --require-consume

# Send two identical inside events quickly to produce a single job for the same (user, incident)
export EH_CONN="<conn>"; export EH_LOCATIONS="locations-eh"
pnpm tsx services/proximity-alerts/adapters/azure-functions/af2-location-processor/scripts/publish-location-event.ts \
  --user 44444444-4444-4444-4444-444444444444 --lat 40.7589 --lon -73.9851 --proximityKm 2
pnpm tsx services/proximity-alerts/adapters/azure-functions/af2-location-processor/scripts/publish-location-event.ts \
  --user 44444444-4444-4444-4444-444444444444 --lat 40.7589 --lon -73.9851 --proximityKm 2

# Optionally verify jobs
pnpm tsx services/proximity-alerts/adapters/azure-functions/af2-location-processor/scripts/query-cosmos-jobs.ts --user 44444444-4444-4444-4444-444444444444
```

C7. updateJobStatus — partition key required
- Setup: Existing job with shardId; call `updateJobStatus(jobId, "PROCESSING")`.
- Expected: Replace succeeds when using `(jobId, shardId)`; updatedAt changes; error when wrong pk supplied.

C8. createHistory / getHistory
- Setup: Write a history doc; fetch by userId+incidentId.
- Expected: Returns the same doc; `historyExists` true.

C9. healthCheck
- Steps: Call `healthCheck()`.
- Expected: Database read succeeds; throws if account unreachable.

C10. NotificationQueueService.enqueueTransitions — skip when shouldEnqueue=false
- Setup: `shouldEnqueue` mocked to return false; multiple transitions passed in.
- Expected: No jobs enqueued; `{ attempted: n, enqueued: 0 }` returned.

---

## Feature D — Event Hub integration and host

Source:
- AF2 handler: `azure-functions/af2-location-processor/locationProcessor/index.js`
- Service consumer: `location-processor.service.ts`
- Scripts: `scripts/test-proximity-af2-eventhub.sh`

Scenarios:

D1. Subscribe lifecycle — start/stop
- Steps: `start()` then `stop()`.
- Expected: Subscription created and closed; client closed; idempotency error on second start.

D2. processError handler logging
- Setup: Force an error in `processError` (simulate network hiccup).
- Expected: Error logged with partition id; processing resumes for next batches.

D3. Empty batch path
- Steps: `processLocationEvents([])`.
- Expected: No work; return early.

D4. Mixed batch routing (Location + LOI)
- Setup: enable LOI flag; batch contains both event types.
- Expected: Each routed to its respective processor; final log count reflects both.

D5. Host startup — port conflict
- Setup: Occupy default port; start host.
- Expected: Script finds a free port; host starts; logs show port change; otherwise error surfaced clearly.

D6. Host startup — incompatible Node
- Setup: Use unsupported Node for Functions host.
- Expected: Script detects “Incompatible Node.js version” in logs and exits with guidance.

D7. Event Hub networking/firewall
- Setup: Connection string valid but your IP isn’t allowed.
- Expected: Consumption fails; troubleshooting guidance in `EVENTHUB-TRIGGER-TEST.md` applies (allowlist IP, adjust public access, or connect to VNet).

---

## End‑to‑End checklist (run last)

E2E‑1. Local harness (no Event Hub)
- Command (example):
  - `./scripts/test-proximity-af2.sh --no-install`
- Verify:
  - Postgres: recent rows in `proximity.user_perimeter_state`.
  - Redis: `user:perimeter:*` keys exist; `user:location:<user>` set.
  - No Functions host required; trigger disabled via `AzureWebJobs.locationProcessor.Disabled=true`.

E2E‑2. Event Hub E2E — minimal (Cosmos disabled)
- Command (example):
  - `./scripts/test-proximity-af2-eventhub.sh --eh-conn "<conn>" --eh-hub <hub> --user <uuid> --lat <x> --lon <y> --proximityKm 2 --require-consume --seed-incident`
- Verify:
  - Host log shows “Job host started” and “Successfully processed … location events”.
  - Postgres perimeter state rows for the user; Redis keys updated; log lines with `locationProcessor` present.

Sample run:

```bash
./scripts/test-proximity-af2-eventhub.sh \
  --eh-conn "<conn>" \
  --eh-hub locations-eh \
  --user 55555555-5555-5555-5555-555555555555 \
  --lat 40.7589 --lon -73.9851 --proximityKm 2 \
  --seed-incident \
  --require-consume
```

E2E‑3. Event Hub E2E — Cosmos enabled + verify jobs
E2E‑7. One‑shot full run (unit + harness + optional E2E)
- Command (example):

```bash
# Unit tests + local harness only
./scripts/test-proximity-all.sh --no-install

# Unit tests + local harness + E2E minimal
./scripts/test-proximity-all.sh --eh-conn "<conn>" --eh-hub locations-eh --user 55555555-5555-5555-5555-555555555555 --lat 40.7589 --lon -73.9851 --proximityKm 2

# Unit tests + local harness + E2E with Cosmos verification
./scripts/test-proximity-all.sh --eh-conn "<conn>" --use-cosmos --verify-cosmos-jobs
```

- Command (example):
  - `./scripts/test-proximity-af2-eventhub.sh --eh-conn "<conn>" --use-cosmos --verify-cosmos-jobs --seed-incident --require-consume`
- Verify:
  - Cosmos DB containers present or auto‑provisioned; notification jobs appear in `notification_jobs` (PENDING); history may be empty unless a worker is running.

Sample run:

```bash
./scripts/test-proximity-af2-eventhub.sh \
  --eh-conn "<conn>" \
  --use-cosmos \
  --verify-cosmos-jobs \
  --seed-incident \
  --require-consume
```

E2E‑4. Event Hub E2E — no matching incident
- Command: same as minimal, but choose coordinates with no active incidents and omit `--seed-incident`.
- Verify:
  - If `--require-consume` set, script passes if logs show successful processing even if no perimeter state rows exist (as designed).

E2E‑5. Alternate consumer group / hub name
- Setup: Use `--eh-hub` for a different hub and ensure the consumer group exists (default `af2-cg`).
- Verify: Trigger consumes from that hub/group; no errors.

E2E‑6. Networking failure (diagnostic only)
- Setup: Intentionally disallow your IP for the namespace.
- Verify: Errors align with guidance in `EVENTHUB-TRIGGER-TEST.md`; fix and re‑run.

Cleanup:
- Stop Functions host unless `--keep-host` is used.
- Containers remain running for iterative testing; use Docker Desktop to stop if desired.

---

## Coverage mapping (tests and artifacts)

- Unit tests present: `__tests__/location-processor.service.spec.ts`, `__tests__/proximity.service.spec.ts`, `__tests__/perimeter-state.service.spec.ts`, `__tests__/event-hub.service.spec.ts`, `__tests__/redis.service.spec.ts`, `__tests__/database.service.spec.ts`, `__tests__/validators.spec.ts`, `__tests__/geohash.spec.ts`.
- Add/extend tests as needed for scenarios not currently covered (e.g., catch‑up thresholds with timers; Cosmos idempotency paths; error branches in incident enrichment).

## Notes and tips

- Set `PERIMETER_REMINDER_INTERVAL_MS` to a small value in local runs to exercise reminder paths quickly.
- Use deterministic user IDs and coordinates to make DB/Redis checks repeatable.
- Avoid committing secrets; pass connection strings via `--eh-conn` or local settings not checked into VCS.

---

## Appendix — Quick reference commands (optional)

- Show recent user perimeter state rows:
  - Docker psql: `docker exec -it horizon-platform-dev-pg-1 psql -U local-admin -d proximity -c "SELECT * FROM proximity.user_perimeter_state ORDER BY updated_at DESC LIMIT 5;"`
- Show a user’s Redis location key:
  - `docker exec -it horizon-platform-dev-redis-1 redis-cli HGETALL user:location:<userId>`
- Tail Functions host log used by the E2E script: path is printed at the end when `--keep-host` is set.
