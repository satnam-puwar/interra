import type { EnvironmentConfig } from '@infrastructure/config/environment';
import { RedisService } from '@app/services/redis.service';

export function buildRedis(env: EnvironmentConfig): RedisService {
  return new RedisService(env.redisUrl, env.redisReconnectMultiplier, env.redisReconnectMaxDelayMs);
}
