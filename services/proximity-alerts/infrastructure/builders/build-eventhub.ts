import type { EnvironmentConfig } from '@infrastructure/config/environment';
import { EventHubService } from '@app/services/event-hub.service';

export function buildEventHub(env: EnvironmentConfig): EventHubService {
  return new EventHubService(
    env.eventHubConnectionString,
    env.incidentsEventHubName,
    env.locationsEventHubName,
  );
}
