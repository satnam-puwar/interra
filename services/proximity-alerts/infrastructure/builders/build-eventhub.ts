import type { EnvironmentConfig } from '@infrastructure/config/environment';
import { AzureEventPublisher } from '@infrastructure/services/event-hub.service.azure';
import type { IEventPublisher } from '@domain/interfaces';
import type { LocationEvent } from '@domain/types/events';
import { EventHubProducerClient } from '@azure/event-hubs';

export function buildLocationPublisher(env: EnvironmentConfig): IEventPublisher<LocationEvent> {
  const producer = new EventHubProducerClient(env.eventHubConnectionString, env.locationsEventHubName);
  return new AzureEventPublisher<LocationEvent>(producer);
}
