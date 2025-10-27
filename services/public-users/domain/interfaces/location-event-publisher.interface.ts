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
 * Interface for publishing location update events to Azure Event Hub
 * This follows DDD dependency inversion principle - domain defines the interface,
 * infrastructure provides the implementation
 */
export interface ILocationEventPublisher {
  /**
   * Verify connection to the Event Hub during application startup
   * Tests ability to connect and retrieve Event Hub properties
   *
   * @throws {Error} If connection check fails
   */
  checkConnection(): Promise<void>;

  /**
   * Warm up Event Hub connection by establishing connection pool
   * This should be called during startup after checkConnection to avoid
   * cold start latency on the first real request
   *
   * @throws {Error} If warmup fails
   */
  warmup(): Promise<void>;

  /**
   * Publish a location update event to the Event Hub
   *
   * @param event - Location event matching AF2 schema
   * @throws {Error} If publishing fails after all retry attempts
   */
  publishLocationUpdate(event: LocationEvent): Promise<void>;

  /**
   * Gracefully close the Event Hub connection
   * Should be called during application shutdown
   */
  close(): Promise<void>;
}
