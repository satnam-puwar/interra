import type { Event } from './event';
import type { IEventLogPublisher, PublishResult } from './publisher.interface';

/**
 * Mock implementation of IEventLogPublisher for testing.
 * Records published events in memory without actually sending them.
 */
export class MockEventLogPublisher implements IEventLogPublisher {
  private publishedEvents: Event<Record<string, unknown>>[] = [];
  private shouldFail = false;
  private failureError = 'Mock publish failure';

  /**
   * Publish a single event (records in memory)
   */
  // eslint-disable-next-line @typescript-eslint/require-await
  async publish<T extends Record<string, unknown>>(event: Event<T>): Promise<PublishResult> {
    if (this.shouldFail) {
      return {
        success: false,
        error: this.failureError,
        event: event as Event<Record<string, unknown>>,
      };
    }

    this.publishedEvents.push(event as Event<Record<string, unknown>>);

    return {
      success: true,
      event: event as Event<Record<string, unknown>>,
    };
  }

  /**
   * Publish multiple events in batch (records in memory)
   */
  // eslint-disable-next-line @typescript-eslint/require-await
  async publishBatch<T extends Record<string, unknown>>(
    events: Event<T>[],
  ): Promise<PublishResult[]> {
    if (this.shouldFail) {
      return events.map(event => ({
        success: false,
        error: this.failureError,
        event: event as Event<Record<string, unknown>>,
      }));
    }

    const results = events.map(event => {
      this.publishedEvents.push(event as Event<Record<string, unknown>>);
      return {
        success: true,
        event: event as Event<Record<string, unknown>>,
      };
    });

    return results;
  }

  /**
   * Close the publisher (no-op for mock)
   */
  // eslint-disable-next-line @typescript-eslint/class-methods-use-this
  async close(): Promise<void> {
    // No-op for mock
  }

  /**
   * Get all published events (for testing/debugging)
   */
  getPublishedEvents(): Event<Record<string, unknown>>[] {
    return [...this.publishedEvents];
  }

  /**
   * Get events of a specific type (for testing)
   */
  getEventsByType(eventType: string): Event<Record<string, unknown>>[] {
    return this.publishedEvents.filter(event => event.eventType === eventType);
  }

  /**
   * Clear all recorded events
   */
  clearEvents(): void {
    this.publishedEvents = [];
  }

  /**
   * Configure the mock to simulate failures
   */
  setFailure(shouldFail: boolean, error?: string): void {
    this.shouldFail = shouldFail;
    if (error !== undefined) {
      this.failureError = error;
    }
  }

  /**
   * Get the count of published events
   */
  getEventCount(): number {
    return this.publishedEvents.length;
  }
}
