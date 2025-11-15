import type { EnvironmentConfig } from '@infrastructure/config/environment';
import { RedisService } from '@infrastructure/services/redis.service';
import { createClient } from 'redis';

export function buildRedis(env: EnvironmentConfig): RedisService {
  const client = createClient({
    url: env.redisUrl,
    socket: {
      reconnectStrategy: retries =>
        Math.min(retries * (env.redisReconnectMultiplier ?? 50), env.redisReconnectMaxDelayMs ?? 500),
    },
  });
  return new RedisService(client);
}
