import type { Agency, CommandTeam, County, Incident, Perimeter, WildfireMetadata } from '@domain/entities';

/**
 * Interface for publishing public incidents to Azure Service Bus
 * This is separate from event-log to publish to a specific queue for incident processing
 */

/**
 * Public incident event that will be published to Service Bus
 * Uses actual domain entities for consistency with IncidentDetailsServiceData
 */
export interface PublicIncidentEvent {
  // Core incident entity
  incident: Incident;

  // Related entities (same as IncidentDetailsServiceData)
  counties: County[];
  agencies: Agency[];
  commandTeam?: CommandTeam;
  wildfireMetadata?: WildfireMetadata;
  perimeters: Perimeter[];

  // Event metadata
  eventType: 'CREATED' | 'UPDATED' | 'DELETED';
  publishedAt: number; // Unix milliseconds
}

/**
 * Interface for incident event publisher
 * Publishes public incident events to Azure Service Bus Queue
 */
export interface IIncidentPublisher {
  /**
   * Publish a public incident event to the Service Bus queue
   * @param event - The public incident event to publish
   * @returns Promise that resolves when the event is successfully published
   * @throws Error if publishing fails after all retry attempts
   */
  publish(event: PublicIncidentEvent): Promise<void>;

  /**
   * Gracefully close the publisher and clean up resources
   * Should be called during application shutdown
   */
  close(): Promise<void>;
}
