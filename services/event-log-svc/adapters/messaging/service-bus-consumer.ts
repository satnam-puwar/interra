import type { ServiceBusClient, ServiceBusReceivedMessage, ServiceBusReceiver } from '@azure/service-bus';
import type { IServiceBusConsumer, ServiceBusHealthStatus } from '@domain/interfaces/service-bus-consumer.interface';
import type { Request as CreateLogMessage } from '@features/events/create-event/create-event.use-case';
import type { Principal } from '@intterra/authz';
import { createEventLoggingContext, type EventContext as EventPublishContext } from '@intterra/event-log';
import { type IdentityContext, type LoggingContext } from '@intterra/mediator';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { EventLogServiceMediator } from '@src/bootstrap';
import type { Ctx } from '@src/features/use-cases';
import { SERVICE_NAME } from '@src/service-name';
import type { BaseLogger } from 'pino';
import type { SystemUserConfig } from '../../config/environment';
import type { IEventLogProcessingRepository } from '../../domain/repositories/event-log-processing.repo';

export interface ServiceBusConsumerConfig {
  topicName: string;
  subscriptionName: string;
  maxConcurrentCalls?: number;
}

export class ServiceBusConsumer implements IServiceBusConsumer {
  private isStarted = false;
  private lastSuccessfulProcessing: Date | null = null;
  private reconnectionAttempts = 0;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private isStopping = false;

  constructor(
    private readonly client: ServiceBusClient,
    private readonly receiver: ServiceBusReceiver,
    private readonly config: ServiceBusConsumerConfig,
    private readonly mediator: EventLogServiceMediator,
    private readonly processingRepository: IEventLogProcessingRepository,
    private readonly systemUserConfig: SystemUserConfig,
    private readonly logger: BaseLogger,
  ) {
    // Auto-start on construction
    void this.start();
  }

  async start(): Promise<void> {
    if (this.isStarted) {
      this.logger.warn('ServiceBusConsumer is already started');
      return Promise.resolve();
    }

    try {
      this.logger.info({
        topicName: this.config.topicName,
        subscriptionName: this.config.subscriptionName,
        event: 'starting_service_bus_consumer',
      });

      // Setup message handling
      this.setupMessageHandling();
      this.isStarted = true;

      this.logger.info({
        topicName: this.config.topicName,
        subscriptionName: this.config.subscriptionName,
        maxConcurrentCalls: this.config.maxConcurrentCalls ?? 1,
        event: 'service_bus_consumer_started',
      });

      return Promise.resolve();
    } catch (error) {
      this.logger.error({
        error: error instanceof Error ? error.message : 'Unknown error',
        event: 'service_bus_consumer_start_failed',
      });
      throw error;
    }
  }

  private setupMessageHandling(): void {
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
      this.attemptReconnection();
    }, delay);
  }

  /**
   * Attempt to reconnect to the Service Bus
   */
  private attemptReconnection(): void {
    if (this.isStopping) {
      return;
    }

    this.logger.info({
      attempt: this.reconnectionAttempts,
      event: 'attempting_reconnection',
    });

    try {
      // Reset started flag temporarily
      this.isStarted = false;

      // Attempt to restart message handling
      this.setupMessageHandling();
      this.isStarted = true;

      this.logger.info({
        attempts: this.reconnectionAttempts,
        event: 'reconnection_successful',
      });

      // Reset reconnection attempts on success
      this.reconnectionAttempts = 0;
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
        await this.receiver.completeMessage(message);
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
        // Process the message using event.create use case
        // create the context for the mediator
        const ctx = this.createMediatorCtx(systemPrincipal, tenantId, messageBody);

        // run the use case
        await this.mediator.execute('event.create', ctx, messageBody);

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
        await this.receiver.completeMessage(message);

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
        await this.receiver.abandonMessage(message);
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
      await this.receiver.abandonMessage(message);
      throw error;
    }
  }

  private createMediatorCtx(principal: Principal, resolvedTenantId: UUID, req: CreateLogMessage): Ctx {
    const identityContext: IdentityContext = {
      principal,
    };

    const loggingContext: LoggingContext = {
      logger: this.logger,
    };

    const resolvedTenantContext = {
      resolvedTenantId,
    };

    const eventPublishContext: EventPublishContext = {
      service: SERVICE_NAME,
      userId: principal.userId,
      tenantId: resolvedTenantId,
      occurredAt: new Date().toISOString(),
      ipAddress: req.ipAddress,
      correlationId: req.correlationId,
      sessionId: req.sessionId,
      userAgent: req.userAgent,
    };

    const eventsContext = createEventLoggingContext(eventPublishContext);

    return {
      ...identityContext,
      ...loggingContext,
      ...resolvedTenantContext,
      ...eventsContext,
    };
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
    try {
      await this.receiver.close();
    } catch (error) {
      this.logger.warn({
        error: error instanceof Error ? error.message : 'Unknown error',
        event: 'receiver_close_failed',
      });
    }

    // Close client
    try {
      await this.client.close();
    } catch (error) {
      this.logger.warn({
        error: error instanceof Error ? error.message : 'Unknown error',
        event: 'client_close_failed',
      });
    }
  }

  /**
   * Check the health status of the Service Bus consumer.
   * Returns health information including connection state and processing status.
   */
  healthCheck(): ServiceBusHealthStatus {
    // Since clients are injected and always present, we check if started and not stopping
    const healthy = this.isStarted && !this.isStopping;

    const status: ServiceBusHealthStatus = {
      healthy,
      started: this.isStarted,
      connected: true, // Always true since client is injected
      receiverActive: true, // Always true since receiver is injected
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
      if (this.isStopping) reasons.push('stopping');

      status.error = `Consumer unhealthy: ${reasons.join(', ')}`;
    }

    return status;
  }

  get started(): boolean {
    return this.isStarted;
  }
}
