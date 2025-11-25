import type { EnvironmentConfig } from '@infrastructure/config/environment';
import { RedisService } from '@infrastructure/services/redis.service';
import { createClient, type RedisClientType } from 'redis';

export function buildRedis(env: EnvironmentConfig): RedisService {
  const client: RedisClientType = createClient({
    url: env.redisUrl,
    socket: {
      connectTimeout: 10000, // 10 seconds
      // Linear backoff: delay = min(retries * redisReconnectMultiplier, redisReconnectMaxDelayMs)
      // Stops after 5 attempts to avoid infinite retry loops (can be parameterized later)
      reconnectStrategy: retries => {
        const maxRetries = 5;
        if (retries > maxRetries) {
          return false; // Stop after maxRetries
        }
        const multiplier = env.redisReconnectMultiplier; // e.g. 50ms default
        const maxDelay = env.redisReconnectMaxDelayMs; // e.g. 500ms default cap
        return Math.min(retries * multiplier, maxDelay);
      },
    },
  });
  return new RedisService(client);
}
