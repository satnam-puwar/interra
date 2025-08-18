import { describe, it, expect, beforeEach, vi } from 'vitest';
import { RedisCacheService } from './redis-cache-service';

// Mock Redis client
const mockRedisClient = {
  connect: vi.fn().mockResolvedValue(undefined),
  disconnect: vi.fn().mockResolvedValue(undefined),
  get: vi.fn(),
  set: vi.fn().mockResolvedValue('OK'),
  del: vi.fn().mockResolvedValue(1),
  on: vi.fn().mockReturnValue(undefined),
};

vi.mock('redis', () => ({
  createClient: vi.fn(() => mockRedisClient),
}));

describe('RedisCacheService', () => {
  let service: RedisCacheService;
  let mockClient: any;

  beforeEach(() => {
    // Reset all mocks
    vi.clearAllMocks();

    service = new RedisCacheService();
    mockClient = mockRedisClient;
  });

  describe('constructor', () => {
    it('should create service with default Redis URL when none provided', () => {
      const service = new RedisCacheService();
      expect(service).toBeInstanceOf(RedisCacheService);
    });

    it('should create service with custom Redis URL', () => {
      const customUrl = 'redis://custom-host:6380';
      const service = new RedisCacheService(customUrl);
      expect(service).toBeInstanceOf(RedisCacheService);
    });
  });

  describe('initialize', () => {
    it('should connect to Redis and set up error handler', async () => {
      await service.initialize();

      expect(mockClient.connect).toHaveBeenCalledTimes(1);
      expect(mockClient.on).toHaveBeenCalledWith('error', expect.any(Function));
    });

    it('should handle Redis connection errors gracefully', async () => {
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {
        // Mock implementation to suppress console output
      });

      // Setup error handler
      await service.initialize();

      // Get the error handler that was registered
      const errorHandler = mockClient.on.mock.calls.find((call: any) => call[0] === 'error')?.[1];
      expect(errorHandler).toBeDefined();

      // Simulate an error
      const testError = new Error('Redis connection failed');
      errorHandler(testError);

      expect(consoleSpy).toHaveBeenCalledWith('Redis Client Error', 'Redis connection failed');

      consoleSpy.mockRestore();
    });

    it('should handle unknown Redis connection errors', async () => {
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {
        // Mock implementation to suppress console output
      });

      // Setup error handler
      await service.initialize();

      // Get the error handler that was registered
      const errorHandler = mockClient.on.mock.calls.find((call: any) => call[0] === 'error')?.[1];
      expect(errorHandler).toBeDefined();

      // Simulate a non-Error object
      const testError = 'string error';
      errorHandler(testError);

      expect(consoleSpy).toHaveBeenCalledWith('Unknown Redis Client Error', 'string error');

      consoleSpy.mockRestore();
    });
  });

  describe('get', () => {
    it('should retrieve value from Redis', async () => {
      const key = 'test-key';
      const value = 'test-value';
      mockClient.get.mockResolvedValue(value);

      const result = await service.get(key);

      expect(mockClient.get).toHaveBeenCalledWith(key);
      expect(result).toBe(value);
    });

    it('should return null when key does not exist', async () => {
      const key = 'non-existent-key';
      mockClient.get.mockResolvedValue(null);

      const result = await service.get(key);

      expect(result).toBeNull();
    });
  });

  describe('set', () => {
    it('should store value in Redis without options', async () => {
      const key = 'test-key';
      const value = 'test-value';

      await service.set(key, value);

      expect(mockClient.set).toHaveBeenCalledWith(key, value, undefined);
    });

    it('should store value in Redis with expiration', async () => {
      const key = 'test-key';
      const value = 'test-value';
      const options = { EX: 3600 };

      await service.set(key, value, options);

      expect(mockClient.set).toHaveBeenCalledWith(key, value, options);
    });
  });

  describe('del', () => {
    it('should delete key from Redis', async () => {
      const key = 'test-key';

      await service.del(key);

      expect(mockClient.del).toHaveBeenCalledWith(key);
    });
  });

  describe('disconnect', () => {
    it('should disconnect from Redis', async () => {
      await service.disconnect();

      expect(mockClient.disconnect).toHaveBeenCalledTimes(1);
    });
  });
});
