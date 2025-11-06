import { ConfigurationError } from '@intterra/errors';
import type { EnvironmentConfig } from '@infrastructure/config/environment';
import { CosmosService } from '@infrastructure/services/cosmos.service';

export function buildCosmos(env: EnvironmentConfig): CosmosService {
  if (env.cosmosEndpoint === undefined || env.cosmosEndpoint === null || env.cosmosEndpoint.trim() === '') {
    throw new ConfigurationError('COSMOS_ENDPOINT must be set');
  }

  if (env.cosmosKey === undefined || env.cosmosKey === null || env.cosmosKey.trim() === '') {
    throw new ConfigurationError('COSMOS_KEY must be set');
  }

  const svc = new CosmosService(
    env.cosmosEndpoint,
    env.cosmosKey,
    env.cosmosDb,
    env.cosmosRequestTimeoutMs,
    env.cosmosMaxWaitTimeSec,
  );
  return svc;
}
