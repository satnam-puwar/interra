import type { IncidentEvent, LocationEvent } from '@domain/types/events';

export type { IncidentEvent, LocationEvent };

export interface IEventHubService {
  publishIncident(incident: IncidentEvent): Promise<void>;
  publishLocation(location: LocationEvent): Promise<void>;
  healthCheck(): Promise<void>;
  close(): Promise<void>;
}
