#!/usr/bin/env tsx
/**
 * Script to cleanup Temporal workflows and schedules
 * 
 * Usage:
 *   pnpm tsx scripts/cleanup-temporal.ts [options]
 * 
 * Options:
 *   --schedules-only    Only delete schedules, skip workflows
 *   --workflows-only    Only handle workflows, skip schedules
 *   --terminate         Terminate running workflows (default: false, will cancel instead)
 *   --dry-run           Show what would be deleted without actually deleting
 *   --help              Show this help message
 * 
 * Environment Variables:
 *   TEMPORAL_ADDRESS     Temporal server address (default: localhost:7233)
 *   TEMPORAL_NAMESPACE   Temporal namespace (default: default)
 */

import { Client, Connection } from '@temporalio/client';

interface CleanupOptions {
  schedulesOnly: boolean;
  workflowsOnly: boolean;
  terminate: boolean;
  dryRun: boolean;
}

function parseArgs(): CleanupOptions {
  const args = process.argv.slice(2);

  if (args.includes('--help')) {
    console.log(`
Temporal Cleanup Script

Usage:
  pnpm tsx scripts/cleanup-temporal.ts [options]

Options:
  --schedules-only    Only delete schedules, skip workflows
  --workflows-only    Only handle workflows, skip schedules
  --terminate         Terminate running workflows (default: cancel)
  --dry-run           Show what would be deleted without actually deleting
  --help              Show this help message

Environment Variables:
  TEMPORAL_ADDRESS     Temporal server address (default: localhost:7233)
  TEMPORAL_NAMESPACE   Temporal namespace (default: default)

Examples:
  # Cleanup everything (schedules and workflows)
  pnpm tsx scripts/cleanup-temporal.ts

  # Dry run to see what would be deleted
  pnpm tsx scripts/cleanup-temporal.ts --dry-run

  # Only delete schedules
  pnpm tsx scripts/cleanup-temporal.ts --schedules-only

  # Only cancel running workflows
  pnpm tsx scripts/cleanup-temporal.ts --workflows-only

  # Terminate workflows instead of canceling
  pnpm tsx scripts/cleanup-temporal.ts --terminate
    `);
    process.exit(0);
  }

  return {
    schedulesOnly: args.includes('--schedules-only'),
    workflowsOnly: args.includes('--workflows-only'),
    terminate: args.includes('--terminate'),
    dryRun: args.includes('--dry-run'),
  };
}

async function cleanupSchedules(client: Client, dryRun: boolean): Promise<number> {
  console.log('\n📅 Checking for schedules...');

  const scheduleList = client.schedule.list();
  const schedules: { id: string; info: any }[] = [];

  for await (const schedule of scheduleList) {
    schedules.push({
      id: schedule.scheduleId,
      info: schedule.info,
    });
  }

  if (schedules.length === 0) {
    console.log('✅ No schedules found');
    return 0;
  }

  console.log(`\n🔍 Found ${schedules.length} schedule(s):`);
  schedules.forEach(schedule => {
    console.log(`   - ${schedule.id}`);
    if (schedule.info?.spec) {
      if (schedule.info.spec.cronExpressions?.length > 0) {
        console.log(`     Cron: ${schedule.info.spec.cronExpressions.join(', ')}`);
      }
      if (schedule.info.spec.intervals?.length > 0) {
        const intervalMs = schedule.info.spec.intervals[0].every;
        const intervalSec = Math.floor(intervalMs / 1000);
        console.log(`     Interval: ${intervalSec}s`);
      }
    }
  });

  if (dryRun) {
    console.log('\n🔸 DRY RUN: Would delete these schedules');
    return schedules.length;
  }

  console.log('\n🗑️  Deleting schedules...');
  let deletedCount = 0;

  for (const schedule of schedules) {
    try {
      const handle = client.schedule.getHandle(schedule.id);
      await handle.delete();
      console.log(`   ✅ Deleted: ${schedule.id}`);
      deletedCount++;
    } catch (error) {
      console.error(`   ❌ Failed to delete ${schedule.id}:`, error instanceof Error ? error.message : error);
    }
  }

  console.log(`\n✅ Deleted ${deletedCount} of ${schedules.length} schedule(s)`);
  return deletedCount;
}

async function cleanupWorkflows(client: Client, terminate: boolean, dryRun: boolean): Promise<number> {
  console.log('\n🔄 Checking for running workflows...');

  const workflowList = client.workflow.list({
    query: 'ExecutionStatus = "Running"',
  });

  const workflows: { workflowId: string; runId: string; workflowType: string }[] = [];

  for await (const workflow of workflowList) {
    workflows.push({
      workflowId: workflow.workflowId,
      runId: workflow.runId,
      workflowType: workflow.workflowType,
    });
  }

  if (workflows.length === 0) {
    console.log('✅ No running workflows found');
    return 0;
  }

  console.log(`\n🔍 Found ${workflows.length} running workflow(s):`);
  workflows.forEach(wf => {
    console.log(`   - ${wf.workflowId} (${wf.workflowType})`);
    console.log(`     Run ID: ${wf.runId}`);
  });

  const action = terminate ? 'terminate' : 'cancel';

  if (dryRun) {
    console.log(`\n🔸 DRY RUN: Would ${action} these workflows`);
    return workflows.length;
  }

  console.log(`\n⚠️  ${terminate ? 'Terminating' : 'Canceling'} workflows...`);
  let processedCount = 0;

  for (const wf of workflows) {
    try {
      const handle = client.workflow.getHandle(wf.workflowId, wf.runId);

      if (terminate) {
        await handle.terminate('Cleanup script');
        console.log(`   ✅ Terminated: ${wf.workflowId}`);
      } else {
        await handle.cancel();
        console.log(`   ✅ Canceled: ${wf.workflowId}`);
      }

      processedCount++;
    } catch (error) {
      console.error(
        `   ❌ Failed to ${action} ${wf.workflowId}:`,
        error instanceof Error ? error.message : error,
      );
    }
  }

  console.log(`\n✅ ${terminate ? 'Terminated' : 'Canceled'} ${processedCount} of ${workflows.length} workflow(s)`);
  return processedCount;
}

async function main() {
  const options = parseArgs();

  // Validate conflicting options
  if (options.schedulesOnly && options.workflowsOnly) {
    console.error('❌ Error: Cannot use both --schedules-only and --workflows-only');
    process.exit(1);
  }

  const temporalAddress = process.env.TEMPORAL_ADDRESS ?? 'localhost:7233';
  const temporalNamespace = process.env.TEMPORAL_NAMESPACE ?? 'default';

  console.log('🚀 Temporal Cleanup Script');
  console.log('==========================');
  console.log(`📍 Address: ${temporalAddress}`);
  console.log(`📦 Namespace: ${temporalNamespace}`);
  console.log(`🔸 Dry Run: ${options.dryRun ? 'YES' : 'NO'}`);
  console.log('==========================');

  let connection: Connection | null = null;

  try {
    // Connect to Temporal
    console.log('\n🔌 Connecting to Temporal server...');
    connection = await Connection.connect({
      address: temporalAddress,
    });

    const client = new Client({
      connection,
      namespace: temporalNamespace,
    });

    console.log('✅ Connected to Temporal server');

    let totalCleaned = 0;

    // Cleanup schedules
    if (!options.workflowsOnly) {
      const schedulesDeleted = await cleanupSchedules(client, options.dryRun);
      totalCleaned += schedulesDeleted;
    }

    // Cleanup workflows
    if (!options.schedulesOnly) {
      const workflowsProcessed = await cleanupWorkflows(client, options.terminate, options.dryRun);
      totalCleaned += workflowsProcessed;
    }

    console.log('\n==========================');
    if (options.dryRun) {
      console.log(`🔸 DRY RUN: Would clean up ${totalCleaned} item(s)`);
      console.log('Run without --dry-run to actually delete');
    } else {
      console.log(`✅ Cleanup complete! Processed ${totalCleaned} item(s)`);
    }
    console.log('==========================\n');
  } catch (error) {
    console.error('\n❌ Error during cleanup:', error instanceof Error ? error.message : error);

    if (error instanceof Error && error.stack) {
      console.error('\nStack trace:', error.stack);
    }

    process.exit(1);
  } finally {
    // Close connection
    if (connection) {
      console.log('🔌 Closing Temporal connection...');
      await connection.close();
      console.log('✅ Connection closed');
    }
  }
}

// Run the script
main().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
