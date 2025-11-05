import type { Event } from './event';

/**
 * Result of publishing an event
 */
export interface PublishResult {
  /** Whether the publish was successful */
  success: boolean;
  /** Error message if publish failed */
  error?: string;
  /** The event that was published (or attempted to publish) */
  event: Event<Record<string, unknown>>;
}

/**
 * Interface for event log publishers.
 * Allows different implementations (Azure Service Bus, mock, etc.)
 */
export interface IEventLogPublisher {
  /**
   * Publish a single event to the event log service
   */
  publish<T extends Record<string, unknown>>(event: Event<T>): Promise<PublishResult>;

  /**
   * Publish multiple events in batch
   */
  publishBatch<T extends Record<string, unknown>>(
    events: ReadonlyArray<Event<T>>,
  ): Promise<PublishResult[]>;

  /**
   * Close the publisher and clean up resources
   */
  close(): Promise<void>;
}
