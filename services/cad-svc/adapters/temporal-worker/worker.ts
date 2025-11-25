import { NativeConnection, Worker } from '@temporalio/worker';
import { TASK_QUEUES } from '@intterra/temporal-contracts';
import * as activities from '@infrastructure/temporal/activities';
import type { BaseLogger } from 'pino';

export interface CADWorkerConfig {
  temporal: {
    address: string;
    namespace: string;
  };
}

// eslint-disable-next-line @typescript-eslint/no-empty-interface
export interface TemporalWorkerDependencies {
  // Add dependencies as needed (e.g., database, repositories)
  // Example:
  // db?: Kysely<CADDatabase>;
  // callRepository?: ICallRepository;
}

export async function createTemporalWorker(
  config: CADWorkerConfig,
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
    taskQueue: TASK_QUEUES.cad,
    // CAD service only runs activities, not workflows
    // Workflows are orchestrated by ETL service
    activities: {
      ...activities,
      // Add dependency injection for activities if needed
      // Example:
      // loadCallsForService: async (input: LoadCallsForServiceInput) => {
      //   return activities.loadCallsForService(input, {
      //     callRepository: deps.callRepository,
      //   });
      // },
    },
  });

  logger.info('CAD Temporal worker created', {
    namespace: config.temporal.namespace,
    taskQueue: TASK_QUEUES.cad,
    activitiesCount: Object.keys(activities).length,
  });

  return worker;
}

export async function runTemporalWorker(worker: Worker, logger: BaseLogger): Promise<void> {
  logger.info('Starting CAD Temporal worker...');
  await worker.run();
  logger.info('CAD Temporal worker stopped');
}
