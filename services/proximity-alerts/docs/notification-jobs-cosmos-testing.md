# Testing Notification Job Creation with Cosmos DB

This guide explains how to test the complete proximity alerts flow including notification job creation in Cosmos DB.

## Overview

The proximity alerts system creates notification jobs in Azure Cosmos DB when users enter or exit incident perimeters. By default, the test script **skips** Cosmos DB interaction for faster testing. Use the flags below to enable full end-to-end testing.

## Quick Start

### Test with Azure Cosmos DB

Your `local.settings.json` contains Azure Cosmos DB credentials. Simply add the `--use-cosmos` flag:

```bash
pnpm test:proximity:eh-trigger \
  --eh-conn "Endpoint=sb://..." \
  --seed-incident \
  --use-cosmos \
  --verify-cosmos-jobs \
  --require-consume
```

**What happens:**
1. Reads existing `COSMOS_CONNECTION_STRING` from `local.settings.json`
2. Removes `SKIP_COSMOS_VERIFY=true` to enable job creation
3. Publishes location event → Perimeter calculation → Notification job created
4. Queries Azure Cosmos DB to verify jobs were created

**No emulator needed** - uses your existing Azure Cosmos DB instance at `cosno-pub-dev-cus-01.documents.azure.com`

## Test Flags

| Flag | Description |
|------|-------------|
| `--use-cosmos` | Enable real Cosmos DB interaction (uses Azure or starts emulator) |
| `--verify-cosmos-jobs` | Query Cosmos DB after test to show notification jobs (implies `--use-cosmos`) |
| `--seed-incident` | Insert synthetic incident at test coordinates (guarantees perimeter match) |
| `--require-consume` | Fail test if no perimeter state rows created |
| `--host-wait N` | Wait up to N seconds for Functions host startup (default: 45) |
| `--consume-wait N` | Wait N seconds after publishing event (default: 12) |

## What Gets Created in Cosmos DB

### Container: `notification_jobs`
**Partition Key:** `/shardId`

Jobs are created when:
- User **enters** incident perimeter → `notificationType: "ENTRY"`
- User **exits** incident perimeter → `notificationType: "EXIT"`

Example job document:
```json
{
  "id": "11111111-1111-1111-1111-111111111111-abc-123-1729021139744",
  "userId": "11111111-1111-1111-1111-111111111111",
  "incidentId": "abc-123-...",
  "status": "PENDING",
  "shardId": 7,
  "createdAt": "2025-10-14T19:25:44.000Z",
  "updatedAt": "2025-10-14T19:25:44.000Z",
  "metadata": {
    "notificationType": "ENTRY"
  }
}
```

### Container: `notification_history`
**Partition Key:** `/userId`

History records are created after notification delivery (by a separate notification worker service).

## Querying Cosmos DB Manually

Use the helper script to inspect notification jobs:

```bash
# Query jobs for specific user
pnpm tsx scripts/query-cosmos-jobs.ts --user="11111111-1111-1111-1111-111111111111"

# List all jobs
pnpm tsx scripts/query-cosmos-jobs.ts --list-all

# List notification history
pnpm tsx scripts/query-cosmos-jobs.ts --list-history

# Query specific user+incident
pnpm tsx scripts/query-cosmos-jobs.ts \
  --user="11111111-1111-1111-1111-111111111111" \
  --incident="abc-123-..."
```

The script reads connection info from environment variables or `local.settings.json`.

## Deduplication Logic

Before creating a job, the system checks:

1. **History Check**: Has this user+incident already been notified?
2. **Job Check**: Is there already a PENDING/PROCESSING job for this user+incident?

Jobs are **only created** if both checks return false.

This prevents:
- ❌ Duplicate notifications for the same event
- ❌ Notification spam when users move within a perimeter
- ❌ Re-notification after reconnection (catch-up logic respects history)

## Expected Test Output

When running with `--verify-cosmos-jobs`, you should see:

```
[verify] Cosmos DB notification jobs and history
[info] Querying Cosmos DB: cosno-pub-dev-cus-01.documents.azure.com / database: cosnodb-pub

=== Notification Jobs for User: 11111111-1111-1111-1111-111111111111 ===
Found 1 job(s):

1. ID: 11111111-1111-1111-1111-111111111111-abc-123-1729021139744
   Incident: abc-123-...
   Status: PENDING
   Shard: 7
   Created: 2025-10-14T19:25:44.000Z
   Type: ENTRY

=== Notification History for User: 11111111-1111-1111-1111-111111111111 ===
No history records found (notifications not yet delivered by worker)
```

## Troubleshooting

### No Jobs Created

**Symptom**: Query shows "No jobs found for this user"

**Causes:**
1. `SKIP_COSMOS_VERIFY=true` still set (check test output for "ENABLE Cosmos DB")
2. No perimeter state change detected (user not close enough to incident)
3. Deduplication prevented creation (job/history already exists)

**Solutions:**
- Ensure `--use-cosmos` flag is present
- Use `--seed-incident` to guarantee incident match
- Check perimeter state: `docker exec -i horizon-platform-dev-pg-1 psql -U local-admin -d proximity -c "SELECT * FROM proximity.user_perimeter_state WHERE user_id = '...'"`

### Cosmos Connection Errors

**Symptom**: "Error querying jobs: Request failed with status code 401"

**Causes:**
1. Invalid/expired Cosmos DB key
2. Emulator certificate not trusted (if using emulator)

**Solutions:**
- Verify `COSMOS_CONNECTION_STRING` in `local.settings.json`
- For emulator: `export NODE_TLS_REJECT_UNAUTHORIZED=0` (dev only!)
- Or use real Azure Cosmos DB instead of emulator

### Container Not Found (404)

**Symptom**: "Container 'notification_jobs' not found"

**Causes:**
1. Containers not auto-provisioned
2. Using wrong database name

**Solutions:**
- Ensure `COSMOS_AUTO_PROVISION=true` in config
- Manually create containers via Azure Portal or Data Explorer
- Verify `COSMOS_DB` value matches actual database name

## Configuration Reference

### local.settings.json (Cosmos Disabled - Default)

```json
{
  "Values": {
    "SKIP_COSMOS_VERIFY": "true",
    "COSMOS_ENDPOINT": "https://dummy.documents.azure.com:443/",
    "COSMOS_KEY": "dummy-key",
    "COSMOS_DB": "dummy-db"
  }
}
```

### local.settings.json (Azure Cosmos Enabled)

```json
{
  "Values": {
    "COSMOS_CONNECTION_STRING": "AccountEndpoint=https://cosno-pub-dev-cus-01.documents.azure.com:443/;AccountKey=...;",
    "COSMOS_DB": "cosnodb-pub",
    "COSMOS_AUTO_PROVISION": "false"
  }
}
```

### Environment Variables

The test script reads Cosmos connection from `local.settings.json`:
- `COSMOS_CONNECTION_STRING` - Full Azure connection string (preferred)
- `COSMOS_ENDPOINT` - Parsed from connection string
- `COSMOS_KEY` - Parsed from connection string
- `COSMOS_DB` - Database name (e.g., `cosnodb-pub`)

## Next Steps

Once notification jobs are created, they need to be **consumed by a notification worker service** that:

1. Polls `notification_jobs` by shard
2. Fetches user notification preferences
3. Sends notifications (email/SMS/push)
4. Updates job status to `DONE`/`FAILED`
5. Creates `notification_history` record

This worker service is separate from the Event Hub trigger and is not covered by this test.
