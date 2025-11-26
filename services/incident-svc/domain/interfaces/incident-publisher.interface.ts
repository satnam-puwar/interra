import type { Agency, CommandTeam, County, Incident, Perimeter, WildfireMetadata } from '@domain/entities';

/**
 * Public incident event data that will be published to Service Bus
 * Uses actual domain entities for consistency with IncidentDetailsServiceData
 * This is wrapped in an Event<> envelope when published via IEventLogPublisher
 */
export interface PublicIncidentEvent extends Record<string, unknown> {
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
