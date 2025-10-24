#!/usr/bin/env tsx
/**
 * Query Cosmos DB notification_jobs for a specific user
 * Used by test scripts to verify job creation
 */
import { CosmosClient } from '@azure/cosmos';

type NotificationHistoryDoc = {
  id: string;
  userId: string;
  incidentId: string;
  status: string;
  deliveredAt?: string | number;
  provider?: string;
  errorMessage?: string;
};

type NotificationJobDoc = {
  id: string;
  userId: string;
  incidentId: string;
  status: string;
  shardId?: string | number;
  createdAt?: string | number;
  updatedAt?: string | number;
  metadata?: Record<string, unknown>;
  errorMessage?: string;
};

// Parse from connection string if available, otherwise use individual env vars
let endpoint = process.env.COSMOS_ENDPOINT || 'https://localhost:8081';
let key = process.env.COSMOS_KEY || 'cosmosKeyPlaceholder=='; // Default for local emulator, must be overridden in prod/dev

const connStr = process.env.COSMOS_CONNECTION_STRING;
if (connStr) {
  const parts = connStr.split(';').reduce((acc: Record<string, string>, part: string) => {
    const [k, ...vParts] = part.split('=');
    if (k && vParts.length > 0) acc[k.trim()] = vParts.join('=').trim();
    return acc;
  }, {});
  endpoint = parts.AccountEndpoint || parts.Endpoint || endpoint;
  key = parts.AccountKey || parts.Key || key;
}

const databaseName = process.env.COSMOS_DB || 'cosnodb-pub';

const args = process.argv.slice(2);
const userId = args.find(arg => arg.startsWith('--user='))?.split('=')[1];
const incidentId = args.find(arg => arg.startsWith('--incident='))?.split('=')[1];
const listAll = args.includes('--list-all');
const listHistory = args.includes('--list-history');

if (!listAll && !listHistory && !userId) {
  console.error('Usage: query-cosmos-jobs.ts --user=<uuid> [--incident=<uuid>]');
  console.error('       query-cosmos-jobs.ts --list-all');
  console.error('       query-cosmos-jobs.ts --list-history');
  process.exit(1);
}

async function main() {
  const client = new CosmosClient({
    endpoint,
    key,
    connectionPolicy: {
      requestTimeout: 5000,
    },
  });

  const database = client.database(databaseName);

  if (listHistory) {
    console.log(`\n=== Notification History (${databaseName}/notification_history) ===`);
    try {
      const container = database.container('notification_history');
      const { resources } = await container.items
        .query<NotificationHistoryDoc>('SELECT * FROM c ORDER BY c.deliveredAt DESC OFFSET 0 LIMIT 50')
        .fetchAll();

      if (resources.length === 0) {
        console.log('No history records found.');
      } else {
        console.log(`Found ${resources.length} history record(s):\n`);
        resources.forEach((record, idx) => {
          console.log(`${idx + 1}. ID: ${record.id}`);
          console.log(`   User: ${record.userId}`);
          console.log(`   Incident: ${record.incidentId}`);
          console.log(`   Status: ${record.status}`);
          console.log(`   Delivered: ${record.deliveredAt}`);
          console.log(`   Provider: ${record.provider || 'N/A'}`);
          if (record.errorMessage) {
            console.log(`   Error: ${record.errorMessage}`);
          }
          console.log('');
        });
      }
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      console.error(`Error querying history: ${msg}`);
    }
    return;
  }

  if (listAll) {
    console.log(`\n=== All Notification Jobs (${databaseName}/notification_jobs) ===`);
    try {
      const container = database.container('notification_jobs');
      const { resources } = await container.items
        .query<NotificationJobDoc>('SELECT * FROM c ORDER BY c.createdAt DESC OFFSET 0 LIMIT 50')
        .fetchAll();

      if (resources.length === 0) {
        console.log('No jobs found.');
      } else {
        console.log(`Found ${resources.length} job(s):\n`);
        resources.forEach((job, idx) => {
          console.log(`${idx + 1}. ID: ${job.id}`);
          console.log(`   User: ${job.userId}`);
          console.log(`   Incident: ${job.incidentId}`);
          console.log(`   Status: ${job.status}`);
          console.log(`   Shard: ${job.shardId}`);
          console.log(`   Created: ${job.createdAt}`);
          console.log(`   Updated: ${job.updatedAt}`);
          if (job.metadata) {
            console.log(`   Metadata: ${JSON.stringify(job.metadata)}`);
          }
          console.log('');
        });
      }
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      console.error(`Error querying jobs: ${msg}`);
    }
    return;
  }

  // Query by userId (and optionally incidentId)
  console.log(`\n=== Notification Jobs for User: ${userId} ===`);
  try {
    const container = database.container('notification_jobs');
    let query = 'SELECT * FROM c WHERE c.userId = @userId ORDER BY c.createdAt DESC';
    const parameters: Array<{ name: string; value: string }> = [
      { name: '@userId', value: userId! },
    ];

    if (incidentId) {
      query =
        'SELECT * FROM c WHERE c.userId = @userId AND c.incidentId = @incidentId ORDER BY c.createdAt DESC';
      parameters.push({ name: '@incidentId', value: incidentId });
    }

  const { resources } = await container.items.query<NotificationJobDoc>({ query, parameters }).fetchAll();

    if (resources.length === 0) {
      console.log('No jobs found for this user' + (incidentId ? ' and incident' : '') + '.');
    } else {
      console.log(`Found ${resources.length} job(s):\n`);
      resources.forEach((job, idx) => {
        console.log(`${idx + 1}. ID: ${job.id}`);
        console.log(`   Incident: ${job.incidentId}`);
        console.log(`   Status: ${job.status}`);
        console.log(`   Shard: ${job.shardId}`);
        console.log(`   Created: ${job.createdAt}`);
        console.log(`   Updated: ${job.updatedAt}`);
        if (job.metadata && typeof job.metadata === 'object' && 'notificationType' in job.metadata) {
          const notificationType = (job.metadata as { notificationType?: unknown }).notificationType;
          if (typeof notificationType === 'string') {
            console.log(`   Type: ${notificationType}`);
          }
        }
        if (job.errorMessage) {
          console.log(`   Error: ${job.errorMessage}`);
        }
        console.log('');
      });
    }
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error(`Error querying jobs: ${msg}`);
    const maybeCode =
      typeof error === 'object' && error !== null && 'code' in error
        ? (error as { code?: unknown }).code
        : undefined;
    if (typeof maybeCode === 'number' && maybeCode === 404) {
      console.error('Container "notification_jobs" not found. Ensure Cosmos DB is initialized.');
    }
  }

  // Also check history
  console.log(`\n=== Notification History for User: ${userId} ===`);
  try {
    const container = database.container('notification_history');
    let query = 'SELECT * FROM c WHERE c.userId = @userId ORDER BY c.deliveredAt DESC';
    const parameters: Array<{ name: string; value: string }> = [
      { name: '@userId', value: userId! },
    ];

    if (incidentId) {
      query =
        'SELECT * FROM c WHERE c.userId = @userId AND c.incidentId = @incidentId ORDER BY c.deliveredAt DESC';
      parameters.push({ name: '@incidentId', value: incidentId });
    }

  const { resources } = await container.items.query<NotificationHistoryDoc>({ query, parameters }).fetchAll();

    if (resources.length === 0) {
      console.log(
        'No history records found for this user' + (incidentId ? ' and incident' : '') + '.',
      );
    } else {
      console.log(`Found ${resources.length} history record(s):\n`);
      resources.forEach((record, idx) => {
        console.log(`${idx + 1}. ID: ${record.id}`);
        console.log(`   Incident: ${record.incidentId}`);
        console.log(`   Status: ${record.status}`);
        console.log(`   Delivered: ${record.deliveredAt}`);
        console.log(`   Provider: ${record.provider || 'N/A'}`);
        if (record.errorMessage) {
          console.log(`   Error: ${record.errorMessage}`);
        }
        console.log('');
      });
    }
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error(`Error querying history: ${msg}`);
    const maybeCode =
      typeof error === 'object' && error !== null && 'code' in error
        ? (error as { code?: unknown }).code
        : undefined;
    if (typeof maybeCode === 'number' && maybeCode === 404) {
      console.error('Container "notification_history" not found. Ensure Cosmos DB is initialized.');
    }
  }
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
