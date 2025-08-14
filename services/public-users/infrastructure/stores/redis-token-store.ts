import type { TokenStore } from '../../domain/interfaces/token-store';
import type { CacheService } from '../cache/cache-service';

export class RedisTokenStore implements TokenStore {
  constructor(private readonly cacheService: CacheService) {}

  async storeAccessToken(token: string, userEmail: string, ttlSeconds: number): Promise<void> {
    await this.cacheService.set(`accessToken:${token}`, userEmail, { EX: ttlSeconds });
  }

  async storeRefreshToken(token: string, userId: string, ttlSeconds: number): Promise<void> {
    await this.cacheService.set(`refreshToken:${token}`, userId, { EX: ttlSeconds });
  }

  async getRefreshTokenUser(token: string): Promise<string | null> {
    return await this.cacheService.get(`refreshToken:${token}`);
  }

  async revokeRefreshToken(token: string): Promise<void> {
    await this.cacheService.del(`refreshToken:${token}`);
  }

  async revokeAccessToken(token: string): Promise<void> {
    await this.cacheService.del(`accessToken:${token}`);
  }
}
