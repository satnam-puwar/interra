import type { EnvironmentConfig } from '@infrastructure/config/environment';
import { RedisService } from '@infrastructure/services/redis.service';
import { createClient, type RedisClientType } from 'redis';

export function buildRedis(env: EnvironmentConfig): RedisService {
  const client: RedisClientType = createClient({
    url: env.redisUrl,
    socket: {
      connectTimeout: 10000, // 10 seconds
      // Enable automatic reconnection with limited retries
      reconnectStrategy: retries => {
        if (retries > 5) {
          return false; // Stop after 5 retries
        }
        return Math.min(retries * 100, 1000); // Exponential backoff: 100ms, 200ms, ..., max 1s
      },
    },
  });
  return new RedisService(client);
}
