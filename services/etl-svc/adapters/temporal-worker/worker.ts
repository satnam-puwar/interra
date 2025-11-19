import { NativeConnection, Worker } from '@temporalio/worker';
import * as activities from '@infrastructure/temporal/activities';
import type { ServiceConfig } from '@src/config';
import type { BaseLogger } from 'pino';
import type { ServiceBusPublisher } from '@infrastructure/messaging/service-bus-publisher';
import type { IWarehouseRepository } from '@domain/repositories/warehouse.repo.interface';
import type { Kysely } from 'kysely';
import type { ETLDatabase } from '@infrastructure/database/database';

export interface TemporalWorkerDependencies {
  db?: Kysely<ETLDatabase> | undefined;
  warehouseRepository?: IWarehouseRepository | undefined;
  eventPublisher?: ServiceBusPublisher<unknown> | undefined;
}

export async function createTemporalWorker(
  config: ServiceConfig,
  deps: TemporalWorkerDependencies,
  logger: BaseLogger,
): Promise<Worker> {
  logger.info('Connecting to Temporal server...', { address: config.temporal.address });

  const connection = await NativeConnection.connect({
    address: config.temporal.address,
  });

  const worker = await Worker.create({
    connection,
    namespace: config.temporal.namespace,
    taskQueue: config.temporal.taskQueue,
    workflowsPath: require.resolve('@infrastructure/temporal/workflows'),
    activities: {
      ...activities,
      // Bind activities with context
      storeCloudPullData: (config: unknown) => {
        if (!deps.db) {
          throw new Error('Database connection is required for storeCloudPullData activity');
        }
        return activities.storeCloudPullData(config as activities.StoreCloudPullDataConfig, {
          db: deps.db,
        });
      },
    },
  });

  logger.info('Temporal worker created', {
    namespace: config.temporal.namespace,
    taskQueue: config.temporal.taskQueue,
    activitiesCount: Object.keys(activities).length,
  });

  return worker;
}

export async function runTemporalWorker(worker: Worker, logger: BaseLogger): Promise<void> {
  logger.info('Starting Temporal worker...');
  await worker.run();
  logger.info('Temporal worker stopped');
}

