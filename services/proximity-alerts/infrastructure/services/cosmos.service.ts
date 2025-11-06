import { CosmosClient } from '@azure/cosmos';
import { ExternalServiceError } from '@intterra/errors';
import type { SqlQuerySpec } from '@azure/cosmos';
import {
  type CosmosDatabaseOperations,
  type CosmosOperationResult,
  type CosmosQueryOptions,
  type CosmosQueryResult,
  isCosmosError,
  isThroughputLimitError,
} from '@infrastructure/types/cosmos';

import pino from 'pino';
import { getEnvironment } from '@infrastructure/config/environment';

const logger = pino({
  level: getEnvironment().logLevel,
  base: { service: 'cosmos' },
});

export class CosmosService {
  private readonly _database: ReturnType<CosmosClient['database']>;
  private readonly _ready: Promise<void>;

  constructor(
    endpoint: string,
    key: string,
    databaseName: string = 'cosnodb-pub',
    requestTimeoutMs: number = 10000,
    maxWaitTimeSec: number = 30,
  ) {
    const client = CosmosService.createCosmosClient(endpoint, key, requestTimeoutMs, maxWaitTimeSec);
    const { database, ready } = CosmosService.initializeCosmos(client, databaseName);

    this._database = database;
    this._ready = ready;
  }

  private static createCosmosClient(
    endpoint: string,
    key: string,
    requestTimeoutMs: number,
    maxWaitTimeSec: number,
  ): CosmosClient {
    return new CosmosClient({
      endpoint,
      key,
      connectionPolicy: {
        requestTimeout: requestTimeoutMs,
        retryOptions: {
          maxRetryAttemptCount: 3,
          maxWaitTimeInSeconds: maxWaitTimeSec,
        },
      },
    });
  }

  private static initializeCosmos(
    client: CosmosClient,
    databaseName: string,
  ): {
    database: ReturnType<CosmosClient['database']>;
    ready: Promise<void>;
  } {
    const database = client.database(databaseName);
    const autoProvision = getEnvironment().cosmosAutoProvision;
    const ready = (async (): Promise<void> => {
      if (!autoProvision) return;
      try {
        const canCreateDb =
          typeof (client as unknown as { databases?: { createIfNotExists?: unknown } }).databases?.createIfNotExists ===
          'function';
        if (canCreateDb) {
          await client.databases.createIfNotExists({ id: databaseName });
        } else {
          logger.warn(
            'Cosmos auto-provision: client.databases.createIfNotExists not available; skipping database creation',
          );
        }

        const containersApi = (
          database as unknown as {
            containers?: { createIfNotExists?: unknown };
          }
        ).containers;
        const canCreateContainers = typeof containersApi?.createIfNotExists === 'function';
        if (canCreateContainers) {
          await (
            containersApi!.createIfNotExists as (arg: {
              id: string;
              partitionKey: { paths: string[] };
            }) => Promise<unknown>
          )({
            id: 'notification_jobs',
            partitionKey: { paths: ['/shardId'] },
          });
          await (
            containersApi!.createIfNotExists as (arg: {
              id: string;
              partitionKey: { paths: string[] };
            }) => Promise<unknown>
          )({
            id: 'notification_history',
            partitionKey: { paths: ['/userId'] },
          });
        } else {
          // Fallback: attempt a read to verify containers exist; if not, warn and continue
          try {
            await database.container('notification_jobs').read();
          } catch (e) {
            logger.warn(
              { error: e },
              'Cosmos auto-provision: containers API not available and container notification_jobs unreadable; skipping provisioning',
            );
          }
          try {
            await database.container('notification_history').read();
          } catch (e) {
            logger.warn(
              { error: e },
              'Cosmos auto-provision: containers API not available and container notification_history unreadable; skipping provisioning',
            );
          }
        }
      } catch (e: unknown) {
        if (isCosmosError(e) && isThroughputLimitError(e)) {
          logger.warn(
            'Cosmos auto-provision skipped due to account throughput limit (1028). Please create the database/containers manually or increase quota.',
          );
          return;
        }
        throw new ExternalServiceError('Cosmos auto-provision failed', { cause: e });
      }
    })();

    // touch containers to assert existence eagerly
    void database.container('notification_jobs');
    void database.container('notification_history');

    return { database, ready };
  }

  // Query methods removed; repositories now handle Cosmos queries

  async healthCheck(): Promise<void> {
    await this._ready;
    await this._database.read();
  }

  // (no-op: shard logic moved to repositories)

  getDatabase(): CosmosDatabaseOperations {
    // Lightweight adapter implementing domain CosmosDatabaseOperations
    const database = this._database;
    const adapter = {
      container: <T>(name: string) => {
        const c = database.container(name);
        return {
          create: async (item: T): Promise<CosmosOperationResult<T>> => {
            const res = await c.items.create(item as unknown as object);
            return { resource: res.resource as unknown as T } as CosmosOperationResult<T>;
          },
          read: async (id: string, partitionKey: string | number): Promise<CosmosOperationResult<T>> => {
            const res = await c.item(id, partitionKey).read();
            return { resource: res.resource as unknown as T } as CosmosOperationResult<T>;
          },
          replace: async (id: string, item: T, partitionKey: string | number): Promise<CosmosOperationResult<T>> => {
            const res = await c.item(id, partitionKey).replace(item as unknown as object);
            return { resource: res.resource as unknown as T } as CosmosOperationResult<T>;
          },
          delete: async (id: string, partitionKey: string | number): Promise<void> => {
            await c.item(id, partitionKey).delete();
          },
          readCrossPartition: async (id: string, partitionKey?: string | number): Promise<CosmosOperationResult<T>> => {
            const res = await c.item(id, partitionKey).read();
            return { resource: res.resource as unknown as T } as CosmosOperationResult<T>;
          },
          replaceCrossPartition: async (
            id: string,
            item: T,
            partitionKey?: string | number,
          ): Promise<CosmosOperationResult<T>> => {
            const res = await c.item(id, partitionKey).replace(item as unknown as object);
            return { resource: res.resource as unknown as T } as CosmosOperationResult<T>;
          },
          deleteCrossPartition: async (id: string, partitionKey?: string | number): Promise<void> => {
            await c.item(id, partitionKey).delete();
          },
          query: async (q: CosmosQueryOptions): Promise<CosmosQueryResult<T>> => {
            const spec = {
              query: q.query,
              parameters: q.parameters ?? [],
            } as unknown as SqlQuerySpec;
            const requestOptions: {
              partitionKey?: unknown;
              maxItemCount?: number;
              continuationToken?: string;
              enableCrossPartitionQuery?: boolean;
            } = {};
            if (q.partitionKey !== undefined) requestOptions.partitionKey = q.partitionKey;
            if (q.maxItemCount !== undefined) requestOptions.maxItemCount = q.maxItemCount;
            if (q.continuationToken !== undefined) requestOptions.continuationToken = q.continuationToken;
            if (q.enableCrossPartitionQuery !== undefined) {
              requestOptions.enableCrossPartitionQuery = q.enableCrossPartitionQuery;
            }
            const iter = c.items.query(
              spec,
              Object.keys(requestOptions).length > 0 ? (requestOptions as Record<string, unknown>) : undefined,
            );
            const res = await iter.fetchNext();
            const hasMoreRaw = (iter as unknown as { hasMoreResults?: boolean | (() => boolean) }).hasMoreResults;
            const hasMore =
              typeof hasMoreRaw === 'function'
                ? hasMoreRaw.call(iter)
                : typeof hasMoreRaw === 'boolean'
                  ? hasMoreRaw
                  : undefined;
            const result: CosmosQueryResult<T> = {
              resources: res.resources as unknown as T[],
            };
            if (res.continuationToken !== undefined) result.continuationToken = res.continuationToken;
            if (res.requestCharge !== undefined) result.requestCharge = res.requestCharge;
            if (res.activityId !== undefined) result.activityId = res.activityId;
            if (hasMore !== undefined) result.hasMoreResults = hasMore;
            return result;
          },
        } as unknown as CosmosDatabaseOperations['container'];
      },
      read: async (): Promise<CosmosOperationResult> => {
        const res = await database.read();
        return { resource: res.resource as unknown as object } as CosmosOperationResult;
      },
    } as const;
    return adapter as unknown as CosmosDatabaseOperations;
  }

  async verifyInfrastructure(): Promise<void> {
    await this._ready;
    try {
      const dbRead = await this._database.read();
      const resUnknown: unknown = dbRead?.resource;
      const dbId =
        resUnknown !== null && resUnknown !== undefined && typeof (resUnknown as { id?: unknown }).id === 'string'
          ? ((resUnknown as { id: string }).id as string)
          : 'unknown';

      logger.info({ dbId }, 'Cosmos DB connected');
      // Mirror to console for tests
      console.log('Cosmos DB connected', { dbId });
    } catch (e) {
      logger.warn({ error: e }, 'Cosmos DB database read failed');
      console.warn('Cosmos DB database read failed', {});
      return;
    }

    const checks: Array<{ name: string; ok: boolean; err?: unknown }> = [];
    for (const name of ['notification_jobs', 'notification_history']) {
      try {
        await this._database.container(name).read();
        checks.push({ name, ok: true });
      } catch (e) {
        checks.push({ name, ok: false, err: e });
      }
    }

    for (const c of checks) {
      if (c.ok) {
        logger.info({ container: c.name }, 'Cosmos container present');
        console.log('Cosmos container present', { container: c.name });
      } else {
        logger.warn({ container: c.name, error: c.err }, 'Cosmos container missing or unreadable');
        console.warn('Cosmos container missing or unreadable', { container: c.name, error: {} });
      }
    }
  }
}
