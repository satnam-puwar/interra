import type { TokenStore } from '../../domain/interfaces/token-store';
import type { CacheService } from '../cache/cache-service';

export class RedisTokenStore implements TokenStore {
  constructor(private readonly cacheService: CacheService) {}

  async storeAccessToken(token: string, userEmail: string, ttlSeconds: number): Promise<void> {
    await this.cacheService.set(RedisTokenStore.buildAccessTokenKey(token), userEmail, {
      EX: ttlSeconds,
    });
  }

  async storeRefreshToken(token: string, userId: string, ttlSeconds: number): Promise<void> {
    await this.cacheService.set(RedisTokenStore.buildRefreshTokenKey(token), userId, {
      EX: ttlSeconds,
    });
  }

  async getAccessToken(token: string): Promise<string | null> {
    return await this.cacheService.get(RedisTokenStore.buildAccessTokenKey(token));
  }

  async getRefreshTokenUser(token: string): Promise<string | null> {
    return await this.cacheService.get(RedisTokenStore.buildRefreshTokenKey(token));
  }

  async revokeRefreshToken(token: string): Promise<void> {
    await this.cacheService.del(RedisTokenStore.buildRefreshTokenKey(token));
  }

  async revokeAccessToken(token: string): Promise<void> {
    await this.cacheService.del(RedisTokenStore.buildAccessTokenKey(token));
  }

  private static buildAccessTokenKey(token: string): string {
    return `accessToken:${token}`;
  }

  private static buildRefreshTokenKey(token: string): string {
    return `refreshToken:${token}`;
  }
}
