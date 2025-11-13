import type { IncidentEvent, LocationEvent } from '@domain/types/events';

export type { IncidentEvent, LocationEvent };

export interface IEventPublisher<T> {
  publish(event: T): Promise<void>;
  healthCheck(): Promise<void>;
  close(): Promise<void>;
}
