import {
  EventHubConsumerClient,
  type PartitionContext,
  type ReceivedEventData,
  type Subscription,
} from '@azure/event-hubs';
import type { IProcessorService, ILoiUpdateProcessorService } from '@domain/interfaces';
import type { LocationEvent } from '@domain/types/events';
import { UnprocessableEntityError } from '@intterra/errors';
import type { LocationProcessorDeps } from './location-processor-core.service';
import {
  LocationProcessorCoreService,
  type LocationProcessorCoreConfig,
} from './location-processor-core.service';
import pino from 'pino';
import { getEnvironment } from '@infrastructure/config/environment';

const logger = pino({
  level: getEnvironment().logLevel,
  base: { service: 'location-processor' },
});

export interface LocationProcessorConfig extends LocationProcessorCoreConfig {
  connectionString: string;
  eventHubName: string;
  consumerGroup: string;
  maxBatchSize: number;
  maxWaitTimeInSeconds: number;
}

/**
 * LocationProcessorService - EventHub consumer wrapper around core processing logic
 * This service creates an EventHub consumer client and polls for messages.
 * For Azure Functions triggers, use LocationProcessorCoreService directly to avoid
 * unnecessary EventHub consumer initialization.
 */
export class LocationProcessorService implements IProcessorService<LocationEvent> {
  private consumerClient: EventHubConsumerClient | undefined;
  private isProcessing = false;
  private subscription: Subscription | undefined;
  private readonly core: LocationProcessorCoreService;

  constructor(
    private readonly config: LocationProcessorConfig,
    container: LocationProcessorDeps,
  ) {
    const coreConfig = LocationProcessorService.buildCoreConfig(config);
    this.core = new LocationProcessorCoreService(coreConfig, container);

    // Eagerly create consumer so tests can stub methods on it
    this.consumerClient = this.createConsumer();
  }

  public setLoiUpdateProcessorService(svc: ILoiUpdateProcessorService): void {
    this.core.setLoiUpdateProcessorService(svc);
  }

  private getOrCreateConsumer(): EventHubConsumerClient {
    this.consumerClient ??= this.createConsumer();
    return this.consumerClient;
  }

  private static buildCoreConfig(config: LocationProcessorConfig): LocationProcessorCoreConfig {
    const coreConfig: LocationProcessorCoreConfig = {
      catchupMinDistanceMeters: config.catchupMinDistanceMeters,
      catchupMinIntervalMs: config.catchupMinIntervalMs,
      userLocationsGeohashPrecision: config.userLocationsGeohashPrecision,
    };
    if (config.enableLoiEventsInLocationStream !== undefined) {
      coreConfig.enableLoiEventsInLocationStream = config.enableLoiEventsInLocationStream;
    }
    return coreConfig;
  }

  private createConsumer(): EventHubConsumerClient {
    return new EventHubConsumerClient(
      this.config.consumerGroup,
      this.config.connectionString,
      this.config.eventHubName,
    );
  }

  async start(): Promise<void> {
    if (this.isProcessing) {
      throw new UnprocessableEntityError('Location processor is already running');
    }

    const consumer = this.getOrCreateConsumer();

    try {
      this.subscription = consumer.subscribe(
        {
          processEvents: async (
            events: ReceivedEventData[],
            context: PartitionContext,
          ): Promise<void> => {
            const locationEvents = events.map((e: ReceivedEventData) => e.body) as LocationEvent[];
            await this.core.processLocationEvents(locationEvents, {
              sourcePartitionId: context.partitionId,
            });
          },
          processError: async (err: Error, context: PartitionContext): Promise<void> => {
            await Promise.resolve();
            logger.error(
              { partitionId: context?.partitionId, error: err },
              'Error processing events in partition',
            );
          },
        },
        {
          maxBatchSize: this.config.maxBatchSize,
          maxWaitTimeInSeconds: this.config.maxWaitTimeInSeconds,
        },
      );
      await consumer.getEventHubProperties();
      this.isProcessing = true;
      logger.info('Location processor started successfully');
    } catch (err) {
      // Ensure we clean up any partially initialized resources
      this.isProcessing = false;
      try {
        if (this.subscription) {
          await this.subscription.close();
          this.subscription = undefined;
        }
      } catch (closeErr) {
        logger.warn({ error: closeErr }, 'Error closing subscription after start failure');
      }
      try {
        if (this.consumerClient) {
          await this.consumerClient.close();
          this.consumerClient = undefined;
        }
      } catch (clientCloseErr) {
        logger.warn({ error: clientCloseErr }, 'Error closing consumer client after start failure');
      }
      logger.error({ error: err }, 'Failed to start location processor subscription');
      throw err;
    }
  }

  async stop(): Promise<void> {
    this.isProcessing = false;
    if (this.subscription) {
      await this.subscription.close();
      this.subscription = undefined;
    }
    if (this.consumerClient) {
      await this.consumerClient.close();
      this.consumerClient = undefined;
    }
    logger.info('Location processor stopped');
  }

  async processLocationEvents(
    events: LocationEvent[],
    meta?: { sourcePartitionId?: string },
  ): Promise<void> {
    return this.core.processLocationEvents(events, meta);
  }

  // Generic processor contract compatibility
  async processEvents(
    events: LocationEvent[],
    meta?: { sourcePartitionId?: string },
  ): Promise<void> {
    return this.processLocationEvents(events, meta);
  }

  async healthCheck(): Promise<void> {
    const consumer = this.getOrCreateConsumer();
    try {
      await consumer.getEventHubProperties();
    } catch (error) {
      throw new UnprocessableEntityError(
        `Event Hub consumer health check failed: ${
          error instanceof Error ? error.message : 'Unknown error'
        }`,
      );
    }
  }
}
