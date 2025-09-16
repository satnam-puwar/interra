import { createHash } from 'crypto';
import type { TokenStore } from '../../domain/interfaces/token-store';
import type { CacheService } from '../cache/cache-service';

export class RedisTokenStore implements TokenStore {
  constructor(private readonly cacheService: CacheService) {}

  async storeAccessToken(token: string, userId: string, ttlSeconds: number): Promise<void> {
    await this.cacheService.set(RedisTokenStore.buildAccessTokenKey(token), userId, {
      EX: ttlSeconds,
    });
  }

  async storeRefreshToken(token: string, userId: string, ttlSeconds: number): Promise<void> {
    await this.cacheService.set(RedisTokenStore.buildRefreshTokenKey(token), userId, {
      EX: ttlSeconds,
    });
  }

  async getAccessTokenUserId(token: string): Promise<string | null> {
    return await this.cacheService.get(RedisTokenStore.buildAccessTokenKey(token));
  }

  async getRefreshTokenUserId(token: string): Promise<string | null> {
    return await this.cacheService.get(RedisTokenStore.buildRefreshTokenKey(token));
  }

  async consumeRefreshToken(token: string): Promise<string | null> {
    return await this.cacheService.getdel(RedisTokenStore.buildRefreshTokenKey(token));
  }

  async revokeRefreshToken(token: string): Promise<void> {
    await this.cacheService.del(RedisTokenStore.buildRefreshTokenKey(token));
  }

  async revokeAccessToken(token: string): Promise<void> {
    await this.cacheService.del(RedisTokenStore.buildAccessTokenKey(token));
  }

  private static readonly ns = 'public-users:auth';

  public static buildAccessTokenKey(token: string): string {
    return `${this.ns}:accessToken:sha256:${this.hash(token)}`;
  }

  public static buildRefreshTokenKey(token: string): string {
    return `${this.ns}:refreshToken:sha256:${this.hash(token)}`;
  }

  private static hash(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}
