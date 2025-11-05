import type { EnvironmentConfig } from '@infrastructure/config/environment';
import { CosmosService } from '@infrastructure/services/cosmos.service';

export function buildCosmos(env: EnvironmentConfig): CosmosService {
  const svc = new CosmosService(
    env.cosmosEndpoint!,
    env.cosmosKey!,
    env.cosmosDb,
    env.cosmosRequestTimeoutMs,
    env.cosmosMaxWaitTimeSec,
  );
  return svc;
}
