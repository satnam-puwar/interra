/**
 * Location event structure that matches the schema expected by AF2
 * Reference: services/proximity-alerts/domain/types/events.ts - LocationEvent
 */
export interface LocationEvent {
  userId: string; // UUID string format
  lat: number; // -90 to 90
  lon: number; // -180 to 180
  timestamp: number; // Unix milliseconds (client or server-generated)
  metadata?: Record<string, unknown>; // Optional client context
}

/**
 * Generic event publisher interface
 * This follows DDD dependency inversion principle - domain defines the interface,
 * infrastructure provides the implementation
 *
 * @template TEvent - The type of event being published
 */
export interface IEventPublisher<TEvent> {
  /**
   * Publish an event
   *
   * @param event - Event to publish
   * @throws {Error} If publishing fails after all retry attempts
   */
  publish(event: TEvent): Promise<void>;

  /**
   * Gracefully close the publisher connection
   * Should be called during application shutdown
   */
  close(): Promise<void>;
}
