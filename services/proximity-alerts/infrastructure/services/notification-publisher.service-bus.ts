import type { ServiceBusClient, ServiceBusSender } from '@azure/service-bus';
import type { INotificationPublisher } from '@domain/interfaces/notification-publisher.interface';
import type { NotificationJobEvent } from '@domain/types/notification-events';

/**
 * Configuration for Azure Service Bus Notification Publisher
 */
export interface ServiceBusNotificationPublisherConfig {
  maxRetries?: number;
  retryDelayMs?: number;
  maxRetryDelayMs?: number;
}

/**
 * Azure Service Bus implementation of INotificationPublisher.
 * Publishes notification job events to an Azure Service Bus topic/queue.
 */
export class ServiceBusNotificationPublisher implements INotificationPublisher {
  constructor(
    private readonly client: ServiceBusClient,
    private readonly sender: ServiceBusSender,
    private readonly config: ServiceBusNotificationPublisherConfig,
  ) {}

  /**
   * Publish a notification job event to the Service Bus topic/queue
   */
  async publish(event: NotificationJobEvent): Promise<void> {
    const maxRetries = this.config.maxRetries ?? 3;
    let lastError: Error | undefined;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        await this.sender.sendMessages({
          body: event,
          contentType: 'application/json',
        });
        return;
      } catch (error) {
        lastError = error as Error;

        if (attempt < maxRetries) {
          const delay = this.calculateRetryDelay(attempt);
          await ServiceBusNotificationPublisher.sleep(delay);
        }
      }
    }

    // If all retries failed, throw the last error
    throw new Error(
      `Failed to publish notification event after ${maxRetries} retries: ${lastError?.message ?? 'Unknown error'}`,
      {
        cause: lastError,
      },
    );
  }

  /**
   * Health check to verify Service Bus connectivity
   */
  async healthCheck(): Promise<void> {
    // Service Bus doesn't have a direct health check API, so we'll just verify the sender is available
    // The actual connection will be tested on the first publish
    // Verify sender exists (required constructor parameter, always defined)
    if (this.sender == null) {
      throw new Error('Service Bus sender is not initialized');
    }
    // Return successfully - actual connectivity will be tested on first publish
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
