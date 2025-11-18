import { NativeConnection, Worker } from '@temporalio/worker';
import * as activities from '@infrastructure/temporal/activities';
import type { ServiceConfig } from '@src/config';
import type { BaseLogger } from 'pino';
import type { ServiceBusPublisher } from '@infrastructure/messaging/service-bus-publisher';
import type { IIncidentWarehouseRepository } from '@domain/repositories/incident-warehouse.repo.interface';

export interface TemporalWorkerDependencies {
  incidentWarehouseRepository?: IIncidentWarehouseRepository | undefined;
  incidentPublisher?: ServiceBusPublisher<unknown> | undefined;
  attachmentPublisher?: ServiceBusPublisher<unknown> | undefined;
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
      storeIncidents: (config: unknown) =>
        activities.storeIncidents(config as activities.StoreIncidentsConfig, {
          incidentWarehouseRepository: deps.incidentWarehouseRepository,
        }),
      storeAttachments: (config: unknown) =>
        activities.storeAttachments(config as activities.StoreAttachmentsConfig, {
          attachmentPublisher: deps.attachmentPublisher,
        }),
      publishIncidentsAvailable: (config: unknown) =>
        activities.publishIncidentsAvailable(config as activities.PublishIncidentsAvailableConfig, {
          eventPublisher: deps.eventPublisher,
        }),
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

