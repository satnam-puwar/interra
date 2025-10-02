import { ServiceBusClient, ServiceBusReceiver } from '@azure/service-bus';
import type { Logger } from 'pino';
import type { CreateLogMessageHandler } from './handlers/create-log.handler';

export interface ServiceBusConsumerConfig {
  connectionString: string;
  topicName: string;
  subscriptionName: string;
  maxConcurrentCalls?: number;
  maxAutoLockRenewalDurationInMs?: number;
}

export class ServiceBusConsumer {
  private client: ServiceBusClient | null = null;
  private receiver: ServiceBusReceiver | null = null;
  private isStarted = false;

  constructor(
    private readonly config: ServiceBusConsumerConfig,
    private readonly messageHandler: CreateLogMessageHandler,
    private readonly logger: Logger,
  ) {}

  async start(): Promise<void> {
    if (this.isStarted) {
      this.logger.warn('ServiceBusConsumer is already started');
      return;
    }

    try {
      this.logger.info('Starting ServiceBusConsumer...');

      // Create Service Bus client
      this.client = new ServiceBusClient(this.config.connectionString);

      // Create receiver for the topic subscription
      this.receiver = this.client.createReceiver(
        this.config.topicName,
        this.config.subscriptionName,
        {
          receiveMode: 'peekLock',
          maxAutoLockRenewalDurationInMs: this.config.maxAutoLockRenewalDurationInMs ?? 30000,
        },
      );

      // Subscribe to messages
      this.receiver.subscribe(
        {
          processMessage: async (message) => {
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
          processError: async (args) => {
            this.logger.error({
              error: args.error.message,
              errorSource: args.errorSource,
              entityPath: args.entityPath,
              fullyQualifiedNamespace: args.fullyQualifiedNamespace,
              event: 'service_bus_error',
            });
          },
        },
        {
          maxConcurrentCalls: this.config.maxConcurrentCalls ?? 1,
        },
      );

      this.isStarted = true;
      this.logger.info({
        topicName: this.config.topicName,
        subscriptionName: this.config.subscriptionName,
        maxConcurrentCalls: this.config.maxConcurrentCalls ?? 1,
        event: 'service_bus_consumer_started',
      });
    } catch (error) {
      this.logger.error({
        error: error instanceof Error ? error.message : 'Unknown error',
        event: 'service_bus_consumer_start_failed',
      });

      // Clean up on failure
      await this.stop();
      throw error;
    }
  }

  async stop(): Promise<void> {
    if (!this.isStarted) {
      return;
    }

    this.logger.info('Stopping ServiceBusConsumer...');

    try {
      // Close receiver
      if (this.receiver) {
        await this.receiver.close();
        this.receiver = null;
      }

      // Close client
      if (this.client) {
        await this.client.close();
        this.client = null;
      }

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

  get started(): boolean {
    return this.isStarted;
  }
}