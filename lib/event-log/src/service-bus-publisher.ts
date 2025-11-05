import { ServiceBusClient, type ServiceBusSender } from '@azure/service-bus';
import type { Event } from './event';
import type { IEventLogPublisher, PublishResult } from './publisher.interface';

/**
 * Configuration for Azure Service Bus Event Log Publisher
 */
export interface ServiceBusPublisherConfig {
  connectionString: string;
  topicName: string;
  maxRetries?: number;
  retryDelayMs?: number;
  maxRetryDelayMs?: number;
}

/**
 * Azure Service Bus implementation of IEventLogPublisher.
 * Publishes events to an Azure Service Bus topic for consumption by event-log-svc.
 */
export class ServiceBusEventLogPublisher implements IEventLogPublisher {
  private readonly client: ServiceBusClient;
  private readonly sender: ServiceBusSender;
  private isInitialized = false;

  constructor(private readonly config: ServiceBusPublisherConfig) {
    this.client = new ServiceBusClient(config.connectionString);
    this.sender = this.client.createSender(config.topicName);
    this.isInitialized = true;
  }

  /**
   * Publish a single event to the Service Bus topic
   */
  async publish<T extends Record<string, unknown>>(event: Event<T>): Promise<PublishResult> {
    if (!this.isInitialized) {
      return {
        success: false,
        error: 'Publisher is not initialized',
        event: event as Event<Record<string, unknown>>,
      };
    }

    const maxRetries = this.config.maxRetries ?? 3;
    let lastError: Error | undefined;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        await this.sender.sendMessages({
          body: event,
          contentType: 'application/json',
        });

        return {
          success: true,
          event: event as Event<Record<string, unknown>>,
        };
      } catch (error) {
        lastError = error as Error;

        if (attempt < maxRetries) {
          const delay = this.calculateRetryDelay(attempt);
          await ServiceBusEventLogPublisher.sleep(delay);
        }
      }
    }

    return {
      success: false,
      error: lastError?.message ?? 'Unknown error',
      event: event as Event<Record<string, unknown>>,
    };
  }

  /**
   * Publish multiple events in batch
   */
  async publishBatch<T extends Record<string, unknown>>(
    events: Event<T>[],
  ): Promise<PublishResult[]> {
    if (!this.isInitialized) {
      return events.map(event => ({
        success: false,
        error: 'Publisher is not initialized',
        event: event as Event<Record<string, unknown>>,
      }));
    }

    if (events.length === 0) {
      return [];
    }

    const maxRetries = this.config.maxRetries ?? 3;
    let lastError: Error | undefined;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const messages = events.map(event => ({
          body: event,
          contentType: 'application/json',
        }));

        await this.sender.sendMessages(messages);

        return events.map(event => ({
          success: true,
          event: event as Event<Record<string, unknown>>,
        }));
      } catch (error) {
        lastError = error as Error;

        if (attempt < maxRetries) {
          const delay = this.calculateRetryDelay(attempt);
          await ServiceBusEventLogPublisher.sleep(delay);
        }
      }
    }

    // If all retries failed, return failure for all events
    return events.map(event => ({
      success: false,
      error: lastError?.message ?? 'Unknown error',
      event: event as Event<Record<string, unknown>>,
    }));
  }

  /**
   * Close the publisher and clean up resources
   */
  async close(): Promise<void> {
    if (this.isInitialized) {
      await this.sender.close();
      await this.client.close();
      this.isInitialized = false;
    }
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
