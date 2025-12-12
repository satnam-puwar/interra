import type { ServiceBusSender } from '@azure/service-bus';
import { ServiceBusClient } from '@azure/service-bus';
import type { IMessagePublisher, PublishResult } from './message-publisher.interface';

export type ServiceBusConfiguration = {
  connectionString: string;
  topicName: string;
  disablePublishing?: true;
  retryConfig?: {
    maxRetries: number;
    retryDelayMs: number;
    maxRetryDelayMs: number;
  };
  batchConfig?: {
    maxSize: number;
    maxWaitMs: number;
  };
};

/**
 * Azure Service Bus implementation of IMessagePublisher.
 * Publishes messages to an Azure Service Bus topic for consumption.
 */
export class AzureServiceBusMessagePublisher implements IMessagePublisher {
  constructor(
    private readonly client: ServiceBusClient,
    private readonly sender: ServiceBusSender,
    private readonly config: ServiceBusConfiguration,
  ) {}

  static create(config: ServiceBusConfiguration): AzureServiceBusMessagePublisher {
    // Create Service Bus client and sender
    const client = new ServiceBusClient(config.connectionString);
    const sender = client.createSender(config.topicName);

    // Create Service Bus publisher with injected dependencies
    return new AzureServiceBusMessagePublisher(client, sender, config);
  }

  /**
   * Publish a single event to the Service Bus topic
   */
  async publish<T extends Record<string, unknown>>(message: T): Promise<PublishResult<T>> {
    if (this.config.disablePublishing) {
      console.warn('Publishing is disabled. Message not sent to Azure Service Bus.');
      return {
        success: true,
        message: message,
      };
    }

    const maxRetries = this.config.retryConfig?.maxRetries ?? 3;
    let lastError: Error | undefined;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        await this.sender.sendMessages({
          body: message,
          contentType: 'application/json',
        });

        return {
          success: true,
          message: message,
        };
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(JSON.stringify(error));

        if (attempt < maxRetries) {
          const delay = this.calculateRetryDelay(attempt);
          await AzureServiceBusMessagePublisher.sleep(delay);
        }
      }
    }

    return {
      success: false,
      error: lastError?.message ?? 'Unknown error',
      message: message,
    };
  }

  /**
   * Publish multiple events in batch
   */
  async publishBatch<T extends Record<string, unknown>>(messages: T[]): Promise<PublishResult<T>[]> {
    if (this.config.disablePublishing) {
      console.warn('Publishing is disabled. Message not sent to Azure Service Bus.');
      return [];
    }

    if (messages.length === 0) return [];

    const maxRetries = this.config.retryConfig?.maxRetries ?? 3;
    let lastError: Error | undefined;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        await this.sender.sendMessages(
          messages.map(message => ({
            body: message,
            contentType: 'application/json',
          })),
        );

        return messages.map(message => ({
          success: true,
          message: message,
        }));
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(JSON.stringify(error));

        if (attempt < maxRetries) {
          const delay = this.calculateRetryDelay(attempt);
          await AzureServiceBusMessagePublisher.sleep(delay);
        }
      }
    }

    // If all retries failed, return failure for all events
    return messages.map(message => ({
      success: false,
      error: lastError?.message ?? 'Unknown error',
      message: message,
    }));
  }

  /**
   * Close the publisher and clean up resources
   */
  async close(): Promise<void> {
    await this.sender.close();
    await this.client.close();
  }

  /**
   * Calculate exponential backoff delay for retries
   */
  private calculateRetryDelay(attempt: number): number {
    const baseDelay = this.config.retryConfig?.retryDelayMs ?? 1000;
    const maxDelay = this.config.retryConfig?.maxRetryDelayMs ?? 30000;
    const exponentialDelay = baseDelay * Math.pow(2, attempt);
    return Math.min(exponentialDelay, maxDelay);
  }

  /**
   * Sleep for a specified duration
   */
  private static async sleep(ms: number): Promise<void> {
    return new Promise(resolve => {
      setTimeout(resolve, ms);
    });
  }
}
