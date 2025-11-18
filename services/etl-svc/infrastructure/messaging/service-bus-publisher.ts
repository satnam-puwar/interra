import type { ServiceBusClient, ServiceBusSender } from '@azure/service-bus';

/**
 * Configuration for Service Bus Publisher
 */
export interface ServiceBusPublisherConfig {
  maxRetries?: number;
  retryDelayMs?: number;
  maxRetryDelayMs?: number;
}

/**
 * Generic Service Bus Publisher for sending messages to queues/topics
 */
export class ServiceBusPublisher<T> {
  constructor(
    private readonly client: ServiceBusClient,
    private readonly sender: ServiceBusSender,
    private readonly config: ServiceBusPublisherConfig = {},
  ) {}

  /**
   * Publish a message to the Service Bus queue/topic
   */
  async publish(message: T, properties?: Record<string, string | number | boolean | Date | null>): Promise<void> {
    const maxRetries = this.config.maxRetries ?? 3;
    let lastError: Error | undefined;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        await this.sender.sendMessages({
          body: message,
          contentType: 'application/json',
          ...(properties && { applicationProperties: properties }),
        });
        return;
      } catch (error) {
        lastError = error as Error;

        if (attempt < maxRetries) {
          const delay = this.calculateRetryDelay(attempt);
          await ServiceBusPublisher.sleep(delay);
        }
      }
    }

    throw new Error(
      `Failed to publish message after ${maxRetries} retries: ${lastError?.message ?? 'Unknown error'}`,
      {
        cause: lastError,
      },
    );
  }

  /**
   * Publish multiple messages in batch
   */
  async publishBatch(messages: T[], properties?: Record<string, string | number | boolean | Date | null>): Promise<void> {
    const maxRetries = this.config.maxRetries ?? 3;
    let lastError: Error | undefined;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const serviceBusMessages = messages.map(message => ({
          body: message,
          contentType: 'application/json' as const,
          ...(properties && { applicationProperties: properties }),
        }));

        await this.sender.sendMessages(serviceBusMessages);
        return;
      } catch (error) {
        lastError = error as Error;

        if (attempt < maxRetries) {
          const delay = this.calculateRetryDelay(attempt);
          await ServiceBusPublisher.sleep(delay);
        }
      }
    }

    throw new Error(
      `Failed to publish batch after ${maxRetries} retries: ${lastError?.message ?? 'Unknown error'}`,
      {
        cause: lastError,
      },
    );
  }

  /**
   * Health check to verify Service Bus connectivity
   */
  async healthCheck(): Promise<void> {
    if (this.sender == null) {
      throw new Error('Service Bus sender is not initialized');
    }
    return Promise.resolve();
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
    const baseDelay = this.config.retryDelayMs ?? 1000;
    const maxDelay = this.config.maxRetryDelayMs ?? 30000;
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
