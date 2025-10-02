import {
  ServiceBusClient,
  ServiceBusAdministrationClient,
  type ServiceBusReceiver,
} from '@azure/service-bus';
import type { BaseLogger } from 'pino';
import type { CreateLogMessageHandler } from './handlers/create-log.handler';

export interface ServiceBusConsumerConfig {
  connectionString: string;
  topicName: string;
  subscriptionName: string;
  maxConcurrentCalls?: number;
  maxAutoLockRenewalDurationInMs?: number;
  autoCreateEntities?: boolean;
  retryOptions?: {
    maxRetries?: number;
    retryDelayInMs?: number;
    maxRetryDelayInMs?: number;
  };
}

export class ServiceBusConsumer {
  private client: ServiceBusClient | null = null;
  private adminClient: ServiceBusAdministrationClient | null = null;
  private receiver: ServiceBusReceiver | null = null;
  private isStarted = false;

  constructor(
    private readonly config: ServiceBusConsumerConfig,
    private readonly messageHandler: CreateLogMessageHandler,
    private readonly logger: BaseLogger,
  ) {}

  async start(): Promise<void> {
    if (this.isStarted) {
      this.logger.warn('ServiceBusConsumer is already started');
      return;
    }

    const maxRetries = this.config.retryOptions?.maxRetries ?? 3;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        this.logger.info({
          attempt: attempt + 1,
          maxRetries: maxRetries + 1,
          topicName: this.config.topicName,
          subscriptionName: this.config.subscriptionName,
          event: 'starting_service_bus_consumer',
        });

        // Create Service Bus client
        this.client = new ServiceBusClient(this.config.connectionString);

        // Create administration client for entity management
        this.adminClient = new ServiceBusAdministrationClient(this.config.connectionString);

        // Ensure topic and subscription exist if auto-create is enabled
        if (this.config.autoCreateEntities === true) {
          await this.ensureEntitiesExist();
        }

        // Create receiver for the topic subscription
        this.receiver = this.client.createReceiver(
          this.config.topicName,
          this.config.subscriptionName,
          {
            receiveMode: 'peekLock',
            maxAutoLockRenewalDurationInMs: this.config.maxAutoLockRenewalDurationInMs ?? 30000,
          },
        );

        // Test the connection by attempting to peek a message
        await this.receiver.peekMessages(1);

        // If we get here, the connection is successful
        this.setupMessageHandling();
        this.isStarted = true;

        this.logger.info({
          topicName: this.config.topicName,
          subscriptionName: this.config.subscriptionName,
          maxConcurrentCalls: this.config.maxConcurrentCalls ?? 1,
          event: 'service_bus_consumer_started',
        });

        return; // Success, exit method
      } catch (error) {
        await this.cleanup();

        const isEntityNotFoundError =
          error instanceof Error &&
          (error.message.includes('could not be found') ||
            error.message.includes('does not exist') ||
            error.message.includes('messaging entity'));

        if (isEntityNotFoundError) {
          if (this.config.autoCreateEntities === true) {
            this.logger.info({
              topicName: this.config.topicName,
              subscriptionName: this.config.subscriptionName,
              attempt: attempt + 1,
              event: 'service_bus_entity_not_found_attempting_creation',
            });

            try {
              await this.ensureEntitiesExist();
              this.logger.info({
                topicName: this.config.topicName,
                subscriptionName: this.config.subscriptionName,
                event: 'service_bus_entities_created_successfully',
              });
              continue; // Retry the connection attempt
            } catch (createError) {
              this.logger.error({
                topicName: this.config.topicName,
                subscriptionName: this.config.subscriptionName,
                error: createError instanceof Error ? createError.message : 'Unknown error',
                event: 'service_bus_entity_creation_failed',
              });
            }
          } else {
            this.logger.error({
              topicName: this.config.topicName,
              subscriptionName: this.config.subscriptionName,
              namespace: this.extractNamespaceFromConnectionString(),
              error: 'Service Bus topic or subscription does not exist',
              suggestion:
                'Please create the topic and subscription in Azure Service Bus, or enable autoCreateEntities',
              attempt: attempt + 1,
              errorMessage: error instanceof Error ? error.message : 'Unknown error',
              event: 'service_bus_entity_not_found',
            });
          }
        }

        if (attempt === maxRetries) {
          this.logger.error({
            error: error instanceof Error ? error.message : 'Unknown error',
            attempts: attempt + 1,
            event: 'service_bus_consumer_start_failed_final',
          });
          throw error;
        }

        const retryDelay = Math.min(
          (this.config.retryOptions?.retryDelayInMs ?? 1000) * Math.pow(2, attempt),
          this.config.retryOptions?.maxRetryDelayInMs ?? 30000,
        );

        this.logger.warn({
          error: error instanceof Error ? error.message : 'Unknown error',
          attempt: attempt + 1,
          retryInMs: retryDelay,
          event: 'service_bus_consumer_start_retry',
        });

        await ServiceBusConsumer.delay(retryDelay);
      }
    }
  }

  private setupMessageHandling(): void {
    if (!this.receiver) {
      throw new Error('Receiver is not initialized');
    }

    // Subscribe to messages
    this.receiver.subscribe(
      {
        processMessage: async message => {
          const startTime = Date.now();
          const correlationId = message.correlationId ?? 'unknown';

          this.logger.info({
            messageId: message.messageId,
            correlationId,
            event: 'message_received',
          });

          try {
            // Process the message using the handler
            await this.messageHandler.handle(message.body, message.applicationProperties);

            // Complete the message (remove from queue)
            await this.receiver!.completeMessage(message);

            const processingTime = Date.now() - startTime;
            this.logger.info({
              messageId: message.messageId,
              correlationId,
              processingTimeMs: processingTime,
              event: 'message_processed_successfully',
            });
          } catch (error) {
            const processingTime = Date.now() - startTime;
            this.logger.error({
              messageId: message.messageId,
              correlationId,
              processingTimeMs: processingTime,
              error: error instanceof Error ? error.message : 'Unknown error',
              event: 'message_processing_failed',
            });

            // Abandon the message (will be retried)
            await this.receiver!.abandonMessage(message);
            throw error;
          }
        },
        processError: async args => {
          this.logger.error({
            error: args.error.message,
            errorSource: args.errorSource,
            entityPath: args.entityPath,
            fullyQualifiedNamespace: args.fullyQualifiedNamespace,
            event: 'service_bus_error',
          });
          return Promise.resolve();
        },
      },
      {
        maxConcurrentCalls: this.config.maxConcurrentCalls ?? 1,
      },
    );
  }

  async stop(): Promise<void> {
    if (!this.isStarted) {
      return;
    }

    this.logger.info('Stopping ServiceBusConsumer...');

    try {
      await this.cleanup();
      this.isStarted = false;
      this.logger.info('ServiceBusConsumer stopped successfully');
    } catch (error) {
      this.logger.error({
        error: error instanceof Error ? error.message : 'Unknown error',
        event: 'service_bus_consumer_stop_failed',
      });
      throw error;
    }
  }

  private async cleanup(): Promise<void> {
    // Close receiver
    if (this.receiver) {
      try {
        await this.receiver.close();
      } catch (error) {
        this.logger.warn({
          error: error instanceof Error ? error.message : 'Unknown error',
          event: 'receiver_close_failed',
        });
      }
      this.receiver = null;
    }

    // Close client
    if (this.client) {
      try {
        await this.client.close();
      } catch (error) {
        this.logger.warn({
          error: error instanceof Error ? error.message : 'Unknown error',
          event: 'client_close_failed',
        });
      }
      this.client = null;
    }

    // Reset administration client reference
    if (this.adminClient) {
      this.adminClient = null;
    }
  }

  private async ensureEntitiesExist(): Promise<void> {
    if (!this.adminClient) {
      throw new Error('Administration client is not initialized');
    }

    try {
      // Check if topic exists, create if it doesn't
      const topicExists = await this.adminClient.topicExists(this.config.topicName);
      if (!topicExists) {
        this.logger.info({
          topicName: this.config.topicName,
          event: 'creating_service_bus_topic',
        });

        await this.adminClient.createTopic(this.config.topicName, {
          enablePartitioning: false,
          maxSizeInMegabytes: 5120, // 5GB default
          defaultMessageTimeToLive: 'P14D', // 14 days
        });

        this.logger.info({
          topicName: this.config.topicName,
          event: 'service_bus_topic_created',
        });
      }

      // Check if subscription exists, create if it doesn't
      const subscriptionExists = await this.adminClient.subscriptionExists(
        this.config.topicName,
        this.config.subscriptionName,
      );

      if (!subscriptionExists) {
        this.logger.info({
          topicName: this.config.topicName,
          subscriptionName: this.config.subscriptionName,
          event: 'creating_service_bus_subscription',
        });

        await this.adminClient.createSubscription(
          this.config.topicName,
          this.config.subscriptionName,
          {
            lockDuration: 'PT30S', // 30 seconds
            maxDeliveryCount: 10,
            deadLetteringOnMessageExpiration: true,
            defaultMessageTimeToLive: 'P14D', // 14 days
          },
        );

        this.logger.info({
          topicName: this.config.topicName,
          subscriptionName: this.config.subscriptionName,
          event: 'service_bus_subscription_created',
        });
      }
    } catch (error) {
      this.logger.error({
        topicName: this.config.topicName,
        subscriptionName: this.config.subscriptionName,
        error: error instanceof Error ? error.message : 'Unknown error',
        event: 'ensure_entities_exist_failed',
      });
      throw error;
    }
  }

  private extractNamespaceFromConnectionString(): string {
    try {
      const match = this.config.connectionString.match(/Endpoint=sb:\/\/([^;]+)/);
      return match?.[1] ?? 'unknown';
    } catch {
      return 'unknown';
    }
  }

  private static async delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  get started(): boolean {
    return this.isStarted;
  }
}
