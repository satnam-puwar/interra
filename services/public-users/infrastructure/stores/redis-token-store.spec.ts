import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { RedisCacheService } from '../cache/redis-cache-service';
import { RedisTokenStore } from './redis-token-store';

// Integration test that requires Redis to be running
describe('RedisTokenStore Integration', () => {
  let cacheService: RedisCacheService;
  let tokenStore: RedisTokenStore;

  beforeAll(async () => {
    cacheService = new RedisCacheService(process.env.REDIS_TEST_URL ?? 'redis://localhost:6379');
    await cacheService.initialize();
    tokenStore = new RedisTokenStore(cacheService);
  });

  afterAll(async () => {
    await cacheService.disconnect();
  });

  beforeEach(async () => {
    // Clean up any existing test tokens
    await cacheService.del('accessToken:test-access-token');
    await cacheService.del('refreshToken:test-refresh-token');
  });

  it('should store and retrieve access token', async () => {
    const token = 'test-access-token';
    const userEmail = 'test@example.com';
    const ttl = 60; // 1 minute

    // Store access token
    await tokenStore.storeAccessToken(token, userEmail, ttl);

    // Verify it's stored correctly
    const result = await cacheService.get(`accessToken:${token}`);
    expect(result).toBe(userEmail);
  });

  it('should store and retrieve refresh token', async () => {
    const token = 'test-refresh-token';
    const userId = 'user-123';
    const ttl = 3600; // 1 hour

    // Store refresh token
    await tokenStore.storeRefreshToken(token, userId, ttl);

    // Retrieve user ID from refresh token
    const result = await tokenStore.getRefreshTokenUser(token);
    expect(result).toBe(userId);
  });

  it('should revoke refresh token', async () => {
    const token = 'test-refresh-token';
    const userId = 'user-123';

    // Store refresh token
    await tokenStore.storeRefreshToken(token, userId, 3600);

    // Verify it exists
    expect(await tokenStore.getRefreshTokenUser(token)).toBe(userId);

    // Revoke token
    await tokenStore.revokeRefreshToken(token);

    // Verify it's deleted
    expect(await tokenStore.getRefreshTokenUser(token)).toBeNull();
  });

  it('should revoke access token', async () => {
    const token = 'test-access-token';
    const userEmail = 'test@example.com';

    // Store access token
    await tokenStore.storeAccessToken(token, userEmail, 60);

    // Verify it exists
    expect(await cacheService.get(`accessToken:${token}`)).toBe(userEmail);

    // Revoke access token
    await tokenStore.revokeAccessToken(token);

    // Verify it's deleted
    expect(await cacheService.get(`accessToken:${token}`)).toBeNull();
  });

  it('should return null for non-existent refresh token', async () => {
    const result = await tokenStore.getRefreshTokenUser('non-existent-token');
    expect(result).toBeNull();
  });
});
