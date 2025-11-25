/**
 * Temporal Worker Setup
 *
 * This file creates and configures the Temporal worker for executing workflows and activities.
 * Activities are registered with dependency injection context.
 */

import { NativeConnection, Worker } from '@temporalio/worker';
import { TASK_QUEUES } from '@intterra/temporal-contracts';
import type { ServiceConfig } from '@src/config';
import type { BaseLogger } from 'pino';
import type { Kysely } from 'kysely';
import type { ETLDatabase } from '@infrastructure/database/database';
import type { IODSRepository } from '@domain/repositories/ods.repo.interface';
import * as activities from '@infrastructure/temporal/activities';

export interface TemporalWorkerDependencies {
  db?: Kysely<ETLDatabase>;
  odsRepository?: IODSRepository;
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

  // Create activity context with injected dependencies
  const activityContext = {
    odsRepository: deps.odsRepository,
  };

  // Bind activities with context (for dependency injection)
  const activitiesWithContext = {
    // Extract activities (no DI needed)
    fetchFromDatabase: activities.fetchFromDatabase,
    fetchFromWebService: activities.fetchFromWebService,
    fetchFromESRIService: activities.fetchFromESRIService,
    fetchFromFileLocation: activities.fetchFromFileLocation,

    // Load activities (with DI)
    ingestEntitiesToODS: async (config: activities.IngestEntitiesToODSConfig) =>
      activities.ingestEntitiesToODS(config, activityContext),
  };

  const worker = await Worker.create({
    connection,
    namespace: config.temporal.namespace,
    taskQueue: TASK_QUEUES.etl,
    workflowsPath: require.resolve('@infrastructure/temporal/workflows'),
    activities: activitiesWithContext,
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
