/**
 * Temporal Worker Setup
 *
 * This file creates and configures the Temporal worker for executing workflows and activities.
 * Currently provides minimal skeleton setup.
 */

import { NativeConnection, Worker } from '@temporalio/worker';
import { TASK_QUEUES } from '@intterra/temporal-contracts';
import type { ServiceConfig } from '@src/config';
import type { BaseLogger } from 'pino';

// eslint-disable-next-line @typescript-eslint/no-empty-interface
export interface TemporalWorkerDependencies {
  // Will be populated in next PR:
  // db?: Kysely<ETLDatabase>;
  // odsRepository?: IODSRepository;
  // integrationProfileRepository?: IIntegrationProfileRepository;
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
    taskQueue: TASK_QUEUES.etl,
    workflowsPath: require.resolve('@infrastructure/temporal/workflows'),
    activities: {
      // Activities will be registered here
    },
  });

  logger.info('Temporal worker created', {
    namespace: config.temporal.namespace,
    taskQueue: TASK_QUEUES.etl,
  });

  return worker;
}

export async function runTemporalWorker(worker: Worker, logger: BaseLogger): Promise<void> {
  logger.info('Starting Temporal worker...');
  await worker.run();
  logger.info('Temporal worker stopped');
}
