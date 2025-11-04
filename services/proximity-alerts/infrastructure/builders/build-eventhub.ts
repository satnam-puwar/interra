import type { EnvironmentConfig } from '@infrastructure/config/environment';
import { AzureEventHubService } from '@infrastructure/services/event-hub.service.azure';

export function buildEventHub(env: EnvironmentConfig): AzureEventHubService {
  return new AzureEventHubService(
    env.eventHubConnectionString,
    env.incidentsEventHubName,
    env.locationsEventHubName,
  );
}
