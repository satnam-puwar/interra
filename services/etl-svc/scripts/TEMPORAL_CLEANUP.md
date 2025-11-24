# Temporal Cleanup Script

This script provides a convenient way to cleanup Temporal workflows and schedules during development or maintenance.

## Prerequisites

- Temporal server must be running
- Node.js 22+ and pnpm installed
- Project dependencies installed (`pnpm install`)

## Usage

### Basic Usage

```bash
# From the etl-svc directory
cd services/etl-svc
pnpm temporal:cleanup

# Or from the root directory
pnpm --filter @intterra/etl-svc temporal:cleanup

# Or run directly with tsx
cd services/etl-svc
pnpm tsx scripts/cleanup-temporal.ts
```

### Options

```bash
# Show what would be deleted without actually deleting
cd services/etl-svc
pnpm temporal:cleanup -- --dry-run

# Only delete schedules, skip workflows
cd services/etl-svc
pnpm temporal:cleanup -- --schedules-only

# Only cancel/terminate workflows, skip schedules
cd services/etl-svc
pnpm temporal:cleanup -- --workflows-only

# Terminate workflows instead of canceling them
cd services/etl-svc
pnpm temporal:cleanup -- --terminate

# Show help message
cd services/etl-svc
pnpm temporal:cleanup -- --help
```

### Combined Options

```bash
# Dry run to see what would be deleted
cd services/etl-svc
pnpm temporal:cleanup -- --dry-run

# Only delete schedules (dry run)
cd services/etl-svc
pnpm temporal:cleanup -- --schedules-only --dry-run

# Terminate workflows only (no schedules)
cd services/etl-svc
pnpm temporal:cleanup -- --workflows-only --terminate
```

## Environment Variables

Configure the Temporal connection using environment variables:

| Variable | Description | Default |
|----------|-------------|---------|
| `TEMPORAL_ADDRESS` | Temporal server address | `localhost:7233` |
| `TEMPORAL_NAMESPACE` | Temporal namespace | `default` |

### Example with Custom Configuration

```bash
# Connect to remote Temporal instance
cd services/etl-svc
TEMPORAL_ADDRESS=temporal.example.com:7233 \
TEMPORAL_NAMESPACE=production \
pnpm temporal:cleanup -- --dry-run
```

## What It Does

### Schedules
- Lists all schedules in the namespace
- Shows schedule details (cron expressions or intervals)
- Deletes each schedule
- Reports success/failure for each operation

### Workflows
- Lists all running workflows
- Shows workflow ID, run ID, and type
- Cancels or terminates workflows based on `--terminate` flag
- Reports success/failure for each operation

## Difference Between Cancel and Terminate

- **Cancel** (default): Gracefully requests workflow cancellation. The workflow can handle cancellation and cleanup resources.
- **Terminate** (`--terminate` flag): Forcefully stops workflow execution immediately without cleanup.

**Recommendation**: Use cancel (default) unless workflows are stuck and not responding.

## Examples

### Development Cleanup

```bash
# Quick cleanup during development
cd services/etl-svc
pnpm temporal:cleanup
```

### Safe Preview

```bash
# See what would be deleted before committing
cd services/etl-svc
pnpm temporal:cleanup -- --dry-run
```

### Cleanup Only Schedules

```bash
# Remove all schedules but leave running workflows
cd services/etl-svc
pnpm temporal:cleanup -- --schedules-only
```

### Force Stop Everything

```bash
# Terminate all workflows and delete schedules
cd services/etl-svc
pnpm temporal:cleanup -- --terminate
```

## Output Example

```
🚀 Temporal Cleanup Script
==========================
📍 Address: localhost:7233
📦 Namespace: default
🔸 Dry Run: NO
==========================

🔌 Connecting to Temporal server...
✅ Connected to Temporal server

📅 Checking for schedules...

🔍 Found 2 schedule(s):
   - integration-profile-schedule-123
     Interval: 300s
   - integration-profile-schedule-456
     Cron: 0 0 * * *

🗑️  Deleting schedules...
   ✅ Deleted: integration-profile-schedule-123
   ✅ Deleted: integration-profile-schedule-456

✅ Deleted 2 of 2 schedule(s)

🔄 Checking for running workflows...

🔍 Found 1 running workflow(s):
   - cloud-pull-workflow-789 (cloudPullWorkflow)
     Run ID: abc123def456

⚠️  Canceling workflows...
   ✅ Canceled: cloud-pull-workflow-789

✅ Canceled 1 of 1 workflow(s)

==========================
✅ Cleanup complete! Processed 3 item(s)
==========================

🔌 Closing Temporal connection...
✅ Connection closed
```

## Error Handling

The script handles errors gracefully:
- Connection failures are reported with error messages
- Individual schedule/workflow deletion failures don't stop the entire process
- All errors are logged with context
- Non-zero exit code on failure

## Notes

- **Dry Run**: Always recommended before running in production
- **Namespace Isolation**: Only affects the specified namespace
- **No Confirmation Prompt**: Script runs immediately (use `--dry-run` to preview)
- **Running Workflows**: Only affects workflows in "Running" state
- **Completed Workflows**: Not affected by this script (handled by Temporal retention policies)

## Troubleshooting

### Connection Failed

```
❌ Error during cleanup: Connection refused
```

**Solution**: Ensure Temporal server is running and accessible at the specified address.

```bash
# Check Temporal server status
docker ps | grep temporal

# Start Temporal (if using docker-compose)
docker-compose up -d temporal
```

### Permission Denied

```
❌ Failed to delete schedule-123: permission denied
```

**Solution**: Ensure your Temporal namespace and credentials have sufficient permissions.

### Nothing to Clean

```
✅ No schedules found
✅ No running workflows found
```

This is normal if there are no active schedules or workflows. The script completes successfully.

## Related Commands

```bash
# Start Temporal worker (etl-svc)
pnpm serve:etl-svc

# View Temporal UI
open http://localhost:8233

# Check Temporal container status
docker ps --filter "name=temporal"
```

## Safety Tips

1. **Always use `--dry-run` first** in production environments
2. **Backup critical data** before running cleanup
3. **Test in development** before using in production
4. **Review the output** to ensure expected items are being deleted
5. **Consider workflow state** - canceling might leave resources in inconsistent state

## Support

For issues or questions:
- Check Temporal documentation: https://docs.temporal.io
- Review etl-svc temporal client code: `services/etl-svc/adapters/temporal-client/`
- Check workflow definitions: `services/etl-svc/infrastructure/temporal/workflows/`
