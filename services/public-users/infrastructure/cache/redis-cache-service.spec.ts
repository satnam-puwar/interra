import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { RedisCacheService } from './redis-cache-service';

// Integration test that requires Redis to be running
describe('RedisCacheService Integration', () => {
  let cacheService: RedisCacheService;
  const testKey = 'test-key';
  const testValue = 'test-value';

  beforeAll(async () => {
    // Use test Redis URL or default
    cacheService = new RedisCacheService(process.env.REDIS_TEST_URL ?? 'redis://localhost:6379');
    await cacheService.initialize();
  });

  afterAll(async () => {
    await cacheService.disconnect();
  });

  beforeEach(async () => {
    // Clean up test key before each test
    await cacheService.del(testKey);
  });

  it('should store and retrieve a value', async () => {
    // Store value
    await cacheService.set(testKey, testValue);

    // Retrieve value
    const result = await cacheService.get(testKey);
    expect(result).toBe(testValue);
  });

  it('should store value with TTL and expire', async () => {
    // Store with 1 second TTL
    await cacheService.set(testKey, testValue, { EX: 1 });

    // Should exist immediately
    const result1 = await cacheService.get(testKey);
    expect(result1).toBe(testValue);

    // Wait for expiration
    await new Promise(resolve => setTimeout(resolve, 1100));

    // Should be expired
    const result2 = await cacheService.get(testKey);
    expect(result2).toBeNull();
  });

  it('should delete a value', async () => {
    // Store value
    await cacheService.set(testKey, testValue);

    // Verify it exists
    expect(await cacheService.get(testKey)).toBe(testValue);

    // Delete value
    await cacheService.del(testKey);

    // Verify it's deleted
    expect(await cacheService.get(testKey)).toBeNull();
  });

  it('should return null for non-existent key', async () => {
    const result = await cacheService.get('non-existent-key');
    expect(result).toBeNull();
  });
});
