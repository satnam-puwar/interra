import { NativeConnection, Worker } from '@temporalio/worker';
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
  _deps: TemporalWorkerDependencies,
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
      // Activities will be registered in PR #3
    },
  });

  logger.info('Temporal worker created', {
    namespace: config.temporal.namespace,
    taskQueue: config.temporal.taskQueue,
  });

  return worker;
}

export async function runTemporalWorker(worker: Worker, logger: BaseLogger): Promise<void> {
  logger.info('Starting Temporal worker...');
  await worker.run();
  logger.info('Temporal worker stopped');
}
