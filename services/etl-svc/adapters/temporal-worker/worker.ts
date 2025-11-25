import { NativeConnection, Worker } from '@temporalio/worker';
import { TASK_QUEUES } from '@intterra/temporal-contracts';
import * as activities from '@infrastructure/temporal/activities';
import type { ServiceConfig } from '@src/config';
import type { BaseLogger } from 'pino';
import type { IODSRepository } from '@domain/repositories/ods.repo.interface';
import type { Kysely } from 'kysely';
import type { ETLDatabase } from '@infrastructure/database/database';

export interface TemporalWorkerDependencies {
  db?: Kysely<ETLDatabase> | undefined;
  odsRepository?: IODSRepository | undefined;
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
    taskQueue: TASK_QUEUES.etl,
    workflowsPath: require.resolve('@infrastructure/temporal/workflows'),
    activities: {
      ...activities,
      // Bind activities with context
      ingestEntitiesToODS: async (config: unknown) => {
        if (!deps.odsRepository) {
          throw new Error('ODS repository is required for ingestEntitiesToODS activity');
        }
        return activities.ingestEntitiesToODS(config as activities.IngestEntitiesToODSConfig, {
          odsRepository: deps.odsRepository,
        });
      },
    },
  });

  logger.info('Temporal worker created', {
    namespace: config.temporal.namespace,
    taskQueue: TASK_QUEUES.etl,
    activitiesCount: Object.keys(activities).length,
  });

  return worker;
}

export async function runTemporalWorker(worker: Worker, logger: BaseLogger): Promise<void> {
  logger.info('Starting Temporal worker...');
  await worker.run();
  logger.info('Temporal worker stopped');
}
