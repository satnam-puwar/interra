import {
  ServiceBusAdministrationClient,
  ServiceBusClient,
  type ServiceBusReceivedMessage,
  type ServiceBusReceiver,
} from '@azure/service-bus';
import type { Principal } from '@intterra/authz';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { BaseLogger } from 'pino';
import type { SystemUserConfig } from '../../config/environment';
import type { IEventLogProcessingRepository } from '../../domain/repositories/event-log-processing.repo';
import type { CreateLogMessageHandler } from './handlers/create-log.handler';
import type { CreateLogMessage } from './schemas/create-log-message.schema';
import type { IServiceBusConsumer, ServiceBusHealthStatus } from './service-bus-consumer.interface';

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

export class ServiceBusConsumer implements IServiceBusConsumer {
  private client: ServiceBusClient | null = null;
  private adminClient: ServiceBusAdministrationClient | null = null;
  private receiver: ServiceBusReceiver | null = null;
  private isStarted = false;
  private lastSuccessfulProcessing: Date | null = null;
  private reconnectionAttempts = 0;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private isStopping = false;

  constructor(
    private readonly config: ServiceBusConsumerConfig,
    private readonly messageHandler: CreateLogMessageHandler,
    private readonly processingRepository: IEventLogProcessingRepository,
    private readonly systemUserConfig: SystemUserConfig,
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
        this.receiver = this.client.createReceiver(this.config.topicName, this.config.subscriptionName, {
          receiveMode: 'peekLock',
          maxAutoLockRenewalDurationInMs: this.config.maxAutoLockRenewalDurationInMs ?? 30000,
        });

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
              suggestion: 'Please create the topic and subscription in Azure Service Bus, or enable autoCreateEntities',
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
          await this.processMessageWithDeduplication(message);
        },
        processError: async args => {
          this.logger.error({
            error: args.error.message,
            errorSource: args.errorSource,
            entityPath: args.entityPath,
            fullyQualifiedNamespace: args.fullyQualifiedNamespace,
            event: 'service_bus_error',
          });

          // Check if this is a connection-related error that requires reconnection
          const isConnectionError = ServiceBusConsumer.isConnectionError(args.error);
          if (isConnectionError && !this.isStopping) {
            this.logger.warn({
              error: args.error.message,
              event: 'service_bus_connection_error_detected',
            });
            // Attempt reconnection
            this.scheduleReconnection();
          }

          return Promise.resolve();
        },
      },
      {
        maxConcurrentCalls: this.config.maxConcurrentCalls ?? 1,
      },
    );
  }

  /**
   * Check if an error indicates a connection problem that requires reconnection
   */
  private static isConnectionError(error: Error): boolean {
    const connectionErrorPatterns = [
      'ECONNRESET',
      'ECONNREFUSED',
      'ETIMEDOUT',
      'socket hang up',
      'Connection lost',
      'AMQP connection',
      'network error',
      'ServiceUnavailable',
      'ServerBusy',
    ];

    const errorMessage = error.message.toLowerCase();
    return connectionErrorPatterns.some(pattern => errorMessage.includes(pattern.toLowerCase()));
  }

  /**
   * Schedule a reconnection attempt with exponential backoff
   */
  private scheduleReconnection(): void {
    if (this.isStopping || this.reconnectTimer != null) {
      return; // Already stopping or reconnection already scheduled
    }

    this.reconnectionAttempts++;
    const maxReconnectDelay = 60000; // 1 minute max
    const baseDelay = 1000; // 1 second base

    // Exponential backoff: min(baseDelay * 2^attempts, maxDelay)
    const delay = Math.min(baseDelay * Math.pow(2, this.reconnectionAttempts - 1), maxReconnectDelay);

    this.logger.info({
      reconnectionAttempts: this.reconnectionAttempts,
      delayMs: delay,
      event: 'scheduling_reconnection',
    });

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.attemptReconnection();
    }, delay);
  }

  /**
   * Attempt to reconnect to the Service Bus
   */
  private async attemptReconnection(): Promise<void> {
    if (this.isStopping) {
      return;
    }

    this.logger.info({
      attempt: this.reconnectionAttempts,
      event: 'attempting_reconnection',
    });

    try {
      // Clean up existing connections
      await this.cleanup();

      // Reset started flag temporarily
      this.isStarted = false;

      // Attempt to restart
      await this.start();

      this.logger.info({
        attempts: this.reconnectionAttempts,
        event: 'reconnection_successful',
      });
    } catch (error) {
      this.logger.error({
        error: error instanceof Error ? error.message : 'Unknown error',
        attempts: this.reconnectionAttempts,
        event: 'reconnection_failed',
      });

      // Schedule another reconnection attempt
      this.scheduleReconnection();
    }
  }

  private async processMessageWithDeduplication(message: ServiceBusReceivedMessage): Promise<void> {
    const startTime = Date.now();
    const messageId = String(message.messageId);
    const correlationId = message.correlationId != null ? String(message.correlationId) : 'unknown';

    this.logger.info({
      messageId,
      correlationId,
      event: 'message_received',
    });

    try {
      // Parse message body - it may be a Buffer or already parsed object
      let messageBody: CreateLogMessage;
      if (Buffer.isBuffer(message.body)) {
        messageBody = JSON.parse(message.body.toString('utf-8')) as CreateLogMessage;
      } else if (typeof message.body === 'string') {
        messageBody = JSON.parse(message.body) as CreateLogMessage;
      } else {
        messageBody = message.body as CreateLogMessage;
      }

      // Create system principal for processing repository operations
      const tenantId = new UUID(messageBody.tenantId);
      const systemPrincipal: Principal = {
        authenticated: true,
        userId: new UUID(this.systemUserConfig.userId),
        tenantId: new UUID(this.systemUserConfig.tenantId),
      };

      // Check for duplicate message
      const isProcessed = await this.processingRepository.isMessageProcessed(messageId, systemPrincipal, tenantId);

      if (isProcessed) {
        this.logger.info({
          messageId,
          correlationId,
          tenantId: messageBody.tenantId,
          event: 'message_already_processed',
        });

        // Complete the message to remove it from queue
        await this.receiver!.completeMessage(message);
        return;
      }

      // Create processing record
      const messageSize = Buffer.isBuffer(message.body) ? message.body.length : JSON.stringify(message.body).length;

      const processingRecord = await this.processingRepository.create(
        {
          messageId,
          correlationId: correlationId === 'unknown' ? null : correlationId,
          tenantId: messageBody.tenantId,
          service: messageBody.service,
          eventType: messageBody.eventType,
          maxRetries: 3,
          messageSize,
        },
        systemPrincipal,
        tenantId,
      );

      // Update status to processing
      await this.processingRepository.update(
        processingRecord.id,
        {
          processingStatus: 'processing',
          startedAt: new Date(),
        },
        systemPrincipal,
        tenantId,
      );

      try {
        // Process the message using the handler
        await this.messageHandler.handle(message.body, message.applicationProperties);

        // Update processing record to completed
        const processingTime = Date.now() - startTime;
        await this.processingRepository.update(
          processingRecord.id,
          {
            processingStatus: 'completed',
            completedAt: new Date(),
            processingDurationMs: processingTime,
          },
          systemPrincipal,
          tenantId,
        );

        // Complete the message (remove from queue)
        await this.receiver!.completeMessage(message);

        // Track successful processing for health check
        this.lastSuccessfulProcessing = new Date();
        this.reconnectionAttempts = 0;

        this.logger.info({
          messageId,
          correlationId,
          processingTimeMs: processingTime,
          event: 'message_processed_successfully',
        });
      } catch (processingError) {
        // Update processing record to failed
        const processingTime = Date.now() - startTime;
        await this.processingRepository.update(
          processingRecord.id,
          {
            processingStatus: 'failed',
            errorMessage: processingError instanceof Error ? processingError.message : 'Unknown error',
            errorDetails: {
              error: processingError instanceof Error ? processingError.stack : processingError,
              messageId,
              correlationId,
            },
            processingDurationMs: processingTime,
            retryCount: processingRecord.retryCount + 1,
            nextRetryAt: ServiceBusConsumer.calculateNextRetryTime(processingRecord.retryCount + 1),
          },
          systemPrincipal,
          tenantId,
        );

        this.logger.error({
          messageId,
          correlationId,
          processingTimeMs: processingTime,
          error: processingError instanceof Error ? processingError.message : 'Unknown error',
          event: 'message_processing_failed',
        });

        // Abandon the message (will be retried by Service Bus)
        await this.receiver!.abandonMessage(message);
        throw processingError;
      }
    } catch (error) {
      const processingTime = Date.now() - startTime;
      this.logger.error({
        messageId,
        correlationId,
        processingTimeMs: processingTime,
        error: error instanceof Error ? error.message : 'Unknown error',
        event: 'message_processing_failed',
      });

      // Abandon the message (will be retried)
      await this.receiver!.abandonMessage(message);
      throw error;
    }
  }

  private static calculateNextRetryTime(retryCount: number): Date {
    // Exponential backoff: 2^retryCount minutes
    const delayMinutes = Math.pow(2, retryCount);
    const nextRetryTime = new Date();
    nextRetryTime.setMinutes(nextRetryTime.getMinutes() + delayMinutes);
    return nextRetryTime;
  }

  async stop(): Promise<void> {
    if (!this.isStarted) {
      return;
    }

    this.isStopping = true;
    this.logger.info('Stopping ServiceBusConsumer...');

    // Clear any pending reconnection timer
    if (this.reconnectTimer != null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    try {
      await this.cleanup();
      this.isStarted = false;
      this.isStopping = false;
      this.logger.info('ServiceBusConsumer stopped successfully');
    } catch (error) {
      this.isStopping = false;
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

        await this.adminClient.createSubscription(this.config.topicName, this.config.subscriptionName, {
          lockDuration: 'PT30S', // 30 seconds
          maxDeliveryCount: 10,
          deadLetteringOnMessageExpiration: true,
          defaultMessageTimeToLive: 'P14D', // 14 days
        });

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

  /**
   * Check the health status of the Service Bus consumer.
   * Returns health information including connection state and processing status.
   */
  healthCheck(): ServiceBusHealthStatus {
    const connected = this.client != null;
    const receiverActive = this.receiver != null;
    const healthy = this.isStarted && connected && receiverActive && !this.isStopping;

    const status: ServiceBusHealthStatus = {
      healthy,
      started: this.isStarted,
      connected,
      receiverActive,
    };

    if (this.lastSuccessfulProcessing != null) {
      status.lastSuccessfulProcessing = this.lastSuccessfulProcessing;
    }

    if (this.reconnectionAttempts > 0) {
      status.reconnectionAttempts = this.reconnectionAttempts;
    }

    if (!healthy) {
      const reasons: string[] = [];
      if (!this.isStarted) reasons.push('not started');
      if (!connected) reasons.push('client not connected');
      if (!receiverActive) reasons.push('receiver not active');
      if (this.isStopping) reasons.push('stopping');

      status.error = `Consumer unhealthy: ${reasons.join(', ')}`;
    }

    return status;
  }

  get started(): boolean {
    return this.isStarted;
  }
}
