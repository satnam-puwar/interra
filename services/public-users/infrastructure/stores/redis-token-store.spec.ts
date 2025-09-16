import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { MockedFunction } from 'vitest';
import { RedisTokenStore } from './redis-token-store';
import type { CacheService } from '../cache/cache-service';

describe('RedisTokenStore', () => {
  let tokenStore: RedisTokenStore;
  let mockCacheService: {
    get: MockedFunction<CacheService['get']>;
    set: MockedFunction<CacheService['set']>;
    del: MockedFunction<CacheService['del']>;
    getdel: MockedFunction<CacheService['getdel']>;
    disconnect: MockedFunction<CacheService['disconnect']>;
  };

  beforeEach(() => {
    // Create mock cache service
    mockCacheService = {
      get: vi.fn(),
      set: vi.fn(),
      del: vi.fn(),
      getdel: vi.fn(),
      disconnect: vi.fn(),
    };

    tokenStore = new RedisTokenStore(mockCacheService as CacheService);
  });

  describe('storeAccessToken', () => {
    it('should store access token with correct key and TTL', async () => {
      const token = 'access-token-123';
      const userId = 'user-id-456';
      const ttlSeconds = 3600;

      await tokenStore.storeAccessToken(token, userId, ttlSeconds);

      const key = RedisTokenStore.buildAccessTokenKey(token);
      expect(mockCacheService.set).toHaveBeenCalledWith(key, userId, {
        EX: ttlSeconds,
      });
    });

    it('should handle different TTL values', async () => {
      const token = 'access-token-456';
      const userId = 'user-id-456';
      const ttlSeconds = 7200;

      await tokenStore.storeAccessToken(token, userId, ttlSeconds);
      const key = RedisTokenStore.buildAccessTokenKey(token);
      expect(mockCacheService.set).toHaveBeenCalledWith(key, userId, {
        EX: ttlSeconds,
      });
    });
  });

  describe('storeRefreshToken', () => {
    it('should store refresh token with correct key and TTL', async () => {
      const token = 'refresh-token-123';
      const userId = 'user-id-456';
      const ttlSeconds = 86400; // 24 hours

      await tokenStore.storeRefreshToken(token, userId, ttlSeconds);

      const key = RedisTokenStore.buildRefreshTokenKey(token);
      expect(mockCacheService.set).toHaveBeenCalledWith(key, userId, {
        EX: ttlSeconds,
      });
    });

    it('should handle long refresh token TTL', async () => {
      const token = 'refresh-token-789';
      const userId = 'user-id-123';
      const ttlSeconds = 2592000; // 30 days

      await tokenStore.storeRefreshToken(token, userId, ttlSeconds);
      const key = RedisTokenStore.buildRefreshTokenKey(token);
      expect(mockCacheService.set).toHaveBeenCalledWith(key, userId, {
        EX: ttlSeconds,
      });
    });
  });

  describe('getAccessTokenUserId', () => {
    it('should retrieve user ID for valid access token', async () => {
      const token = 'access-token-123';
      const userId = 'user-id-456';
      mockCacheService.get.mockResolvedValue(userId);

      const result = await tokenStore.getAccessTokenUserId(token);
      const key = RedisTokenStore.buildAccessTokenKey(token);
      expect(mockCacheService.get).toHaveBeenCalledWith(key);
      expect(result).toBe(userId);
    });

    it('should return null for non-existent refresh token', async () => {
      const token = 'non-existent-token';
      mockCacheService.get.mockResolvedValue(null);

      const result = await tokenStore.getAccessTokenUserId(token);
      const key = RedisTokenStore.buildAccessTokenKey(token);
      expect(mockCacheService.get).toHaveBeenCalledWith(key);
      expect(result).toBeNull();
    });
  });

  describe('getRefreshTokenUserId', () => {
    it('should retrieve user ID for valid refresh token', async () => {
      const token = 'refresh-token-123';
      const userId = 'user-id-456';
      mockCacheService.get.mockResolvedValue(userId);

      const result = await tokenStore.getRefreshTokenUserId(token);
      const key = RedisTokenStore.buildRefreshTokenKey(token);
      expect(mockCacheService.get).toHaveBeenCalledWith(key);
      expect(result).toBe(userId);
    });

    it('should return null for non-existent refresh token', async () => {
      const token = 'non-existent-token';
      mockCacheService.get.mockResolvedValue(null);

      const result = await tokenStore.getRefreshTokenUserId(token);
      const key = RedisTokenStore.buildRefreshTokenKey(token);
      expect(mockCacheService.get).toHaveBeenCalledWith(key);
      expect(result).toBeNull();
    });
  });

  describe('consumeRefreshToken', () => {
    it('should atomically retrieve and delete refresh token', async () => {
      const token = 'refresh-token-123';
      const userId = 'user-id-456';
      mockCacheService.getdel.mockResolvedValue(userId);

      const result = await tokenStore.consumeRefreshToken(token);
      const key = RedisTokenStore.buildRefreshTokenKey(token);
      expect(mockCacheService.getdel).toHaveBeenCalledWith(key);
      expect(result).toBe(userId);
    });

    it('should return null for non-existent refresh token', async () => {
      const token = 'non-existent-token';
      mockCacheService.getdel.mockResolvedValue(null);

      const result = await tokenStore.consumeRefreshToken(token);
      const key = RedisTokenStore.buildRefreshTokenKey(token);
      expect(mockCacheService.getdel).toHaveBeenCalledWith(key);
      expect(result).toBeNull();
    });

    it('should ensure single-use behavior (token consumed once)', async () => {
      const token = 'single-use-token';
      const userId = 'user-id-123';
      
      // First call returns the userId (token exists)
      mockCacheService.getdel.mockResolvedValueOnce(userId);
      // Second call returns null (token was deleted by first call)
      mockCacheService.getdel.mockResolvedValueOnce(null);

      const firstResult = await tokenStore.consumeRefreshToken(token);
      const secondResult = await tokenStore.consumeRefreshToken(token);

      expect(firstResult).toBe(userId);
      expect(secondResult).toBeNull();
      expect(mockCacheService.getdel).toHaveBeenCalledTimes(2);
    });
  });

  describe('revokeRefreshToken', () => {
    it('should delete refresh token from cache', async () => {
      const token = 'refresh-token-to-revoke';

      await tokenStore.revokeRefreshToken(token);
      const key = RedisTokenStore.buildRefreshTokenKey(token);
      expect(mockCacheService.del).toHaveBeenCalledWith(key);
    });

    it('should handle revocation of non-existent token', async () => {
      const token = 'non-existent-token';

      await tokenStore.revokeRefreshToken(token);
      const key = RedisTokenStore.buildRefreshTokenKey(token);
      expect(mockCacheService.del).toHaveBeenCalledWith(key);
    });
  });

  describe('revokeAccessToken', () => {
    it('should delete access token from cache', async () => {
      const token = 'access-token-to-revoke';

      await tokenStore.revokeAccessToken(token);
      const key = RedisTokenStore.buildAccessTokenKey(token);
      expect(mockCacheService.del).toHaveBeenCalledWith(key);
    });

    it('should handle revocation of non-existent access token', async () => {
      const token = 'non-existent-access-token';

      await tokenStore.revokeAccessToken(token);
      const key = RedisTokenStore.buildAccessTokenKey(token);
      expect(mockCacheService.del).toHaveBeenCalledWith(key);
    });
  });

  describe('integration scenarios', () => {
    it('should handle complete token lifecycle', async () => {
      const accessToken = 'access-123';
      const refreshToken = 'refresh-123';
      const userId = 'user-456';

      // Store both tokens
      await tokenStore.storeAccessToken(accessToken, userId, 3600);
      await tokenStore.storeRefreshToken(refreshToken, userId, 86400);

      // Retrieve refresh token user
      mockCacheService.get.mockResolvedValue(userId);
      const retrievedUserId = await tokenStore.getRefreshTokenUserId(refreshToken);
      expect(retrievedUserId).toBe(userId);

      // Revoke both tokens
      await tokenStore.revokeAccessToken(accessToken);
      await tokenStore.revokeRefreshToken(refreshToken);

      expect(mockCacheService.set).toHaveBeenCalledTimes(2);
      expect(mockCacheService.get).toHaveBeenCalledTimes(1);
      expect(mockCacheService.del).toHaveBeenCalledTimes(2);
    });
  });
});
