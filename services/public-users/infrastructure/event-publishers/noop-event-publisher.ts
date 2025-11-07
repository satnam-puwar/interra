import type { IEventPublisher, LocationEvent } from '@domain/interfaces';

/**
 * Logger interface matching Fastify/Pino
 */
interface Logger {
  info: (obj: Record<string, unknown>, msg?: string) => void;
  warn: (obj: Record<string, unknown>, msg?: string) => void;
  error: (obj: Record<string, unknown>, msg?: string) => void;
}

/**
 * No-op Event Publisher for local development
 *
 * This implementation logs location events instead of publishing them to Azure Event Hub.
 * Useful for local development environments where Event Hub is not accessible.
 */
export class NoOpEventPublisher implements IEventPublisher<LocationEvent> {
  private logger?: Logger;

  /**
   * Set the logger instance for this publisher
   */
  setLogger(logger: Logger): void {
    this.logger = logger;
  }

  /**
   * "Publish" event by logging it (no-op for actual publishing)
   */
  async publish(event: LocationEvent): Promise<void> {
    this.logger?.info(
      {
        eventType: 'LocationEvent',
        userId: event.userId,
        lat: event.lat,
        lon: event.lon,
        timestamp: event.timestamp,
        metadata: event.metadata,
      },
      '[NoOp] Location event logged (Event Hub disabled)',
    );

    // Satisfy async requirement
    await Promise.resolve();
  }

  /**
   * No-op close (nothing to clean up)
   */
  async close(): Promise<void> {
    this.logger?.info({}, '[NoOp] Event publisher closed (no resources to clean up)');

    // Satisfy async requirement
    await Promise.resolve();
  }
}
