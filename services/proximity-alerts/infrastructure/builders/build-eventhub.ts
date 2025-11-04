import type { EnvironmentConfig } from '@infrastructure/config/environment';
import { AzureEventPublisher } from '@infrastructure/services/event-hub.service.azure';
import type { IEventPublisher } from '@domain/interfaces';
import type { LocationEvent } from '@domain/types/events';

export function buildLocationPublisher(env: EnvironmentConfig): IEventPublisher<LocationEvent> {
  return new AzureEventPublisher<LocationEvent>(
    env.eventHubConnectionString,
    env.locationsEventHubName,
  );
}
