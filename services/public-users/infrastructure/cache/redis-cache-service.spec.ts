import { describe, it, expect, beforeEach, vi } from 'vitest';
import { RedisCacheService } from './redis-cache-service';

// Mock Redis client
const mockRedisClient = {
  connect: vi.fn().mockResolvedValue(undefined),
  quit: vi.fn().mockResolvedValue(undefined),
  get: vi.fn(),
  set: vi.fn().mockResolvedValue('OK'),
  del: vi.fn().mockResolvedValue(1),
  getDel: vi.fn(),
  ping: vi.fn().mockResolvedValue('PONG'),
  on: vi.fn().mockReturnValue(undefined),
  isOpen: false,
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

    // Reset client state
    mockRedisClient.isOpen = false;
    mockRedisClient.connect.mockResolvedValue(undefined);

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
    it('should connect to Redis when not already connected', async () => {
      mockClient.isOpen = false;

      await service.initialize();

      expect(mockClient.connect).toHaveBeenCalledTimes(1);
    });

    it('should not connect again if already connected', async () => {
      mockClient.isOpen = true;

      await service.initialize();

      expect(mockClient.connect).not.toHaveBeenCalled();
    });

    it('should handle connection failures with retries', async () => {
      mockClient.isOpen = false;
      mockClient.connect
        .mockRejectedValueOnce(new Error('Connection failed'))
        .mockRejectedValueOnce(new Error('Connection failed'))
        .mockResolvedValueOnce(undefined);

      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {
        // Mock implementation to suppress console output
      });
      const consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => {
        // Mock implementation to suppress console output
      });

      await service.initialize();

      expect(mockClient.connect).toHaveBeenCalledTimes(3);
      expect(consoleSpy).toHaveBeenCalledWith(
        'Redis connection attempt 1 failed:',
        expect.any(Error),
      );
      expect(consoleSpy).toHaveBeenCalledWith(
        'Redis connection attempt 2 failed:',
        expect.any(Error),
      );
      expect(consoleLogSpy).toHaveBeenCalledWith('Redis Cache Service connected on attempt', 3);

      consoleSpy.mockRestore();
      consoleLogSpy.mockRestore();
    });

    it('should throw error after max retries exceeded', async () => {
      mockClient.isOpen = false;
      mockClient.connect.mockRejectedValue(new Error('Connection failed'));

      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {
        // Mock implementation to suppress console output
      });

      await expect(service.initialize()).rejects.toThrow(
        'Failed to connect to Redis after 3 attempts',
      );
      expect(mockClient.connect).toHaveBeenCalledTimes(3);

      consoleSpy.mockRestore();
    });

    it('should handle Redis error events', () => {
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {
        // Mock implementation to suppress console output
      });

      // Create service to trigger event handler setup
      new RedisCacheService();

      // Get the error handler that was registered
      const errorHandler = mockClient.on.mock.calls.find((call: any) => call[0] === 'error')?.[1];
      expect(errorHandler).toBeDefined();

      // Simulate an error
      const testError = new Error('Redis connection failed');
      errorHandler(testError);

      expect(consoleSpy).toHaveBeenCalledWith(
        'Redis Cache Service Error:',
        'Redis connection failed',
      );

      consoleSpy.mockRestore();
    });
  });

  describe('get', () => {
    it('should retrieve value from Redis', async () => {
      const key = 'test-key';
      const value = 'test-value';
      mockClient.isOpen = true;
      mockClient.get.mockResolvedValue(value);

      const result = await service.get(key);

      expect(mockClient.get).toHaveBeenCalledWith(key);
      expect(result).toBe(value);
    });

    it('should return null when key does not exist', async () => {
      const key = 'non-existent-key';
      mockClient.isOpen = true;
      mockClient.get.mockResolvedValue(null);

      const result = await service.get(key);

      expect(result).toBeNull();
    });

    it('should ensure connection before getting value', async () => {
      const key = 'test-key';
      mockClient.isOpen = false;
      mockClient.get.mockResolvedValue('value');

      await service.get(key);

      expect(mockClient.connect).toHaveBeenCalledTimes(1);
      expect(mockClient.get).toHaveBeenCalledWith(key);
    });

    it('should throw error when Redis operation fails', async () => {
      const key = 'test-key';
      mockClient.isOpen = true;
      mockClient.get.mockRejectedValue(new Error('Redis GET failed'));

      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {
        // Mock implementation to suppress console output
      });

      await expect(service.get(key)).rejects.toThrow('Failed to get key test-key from Redis');
      expect(consoleSpy).toHaveBeenCalledWith('Redis GET error:', expect.any(Error));

      consoleSpy.mockRestore();
    });
  });

  describe('set', () => {
    it('should store value in Redis without options', async () => {
      const key = 'test-key';
      const value = 'test-value';
      mockClient.isOpen = true;

      await service.set(key, value);

      expect(mockClient.set).toHaveBeenCalledWith(key, value, undefined);
    });

    it('should store value in Redis with expiration', async () => {
      const key = 'test-key';
      const value = 'test-value';
      const options = { EX: 3600 };
      mockClient.isOpen = true;

      await service.set(key, value, options);

      expect(mockClient.set).toHaveBeenCalledWith(key, value, options);
    });

    it('should ensure connection before setting value', async () => {
      const key = 'test-key';
      const value = 'test-value';
      mockClient.isOpen = false;

      await service.set(key, value);

      expect(mockClient.connect).toHaveBeenCalledTimes(1);
      expect(mockClient.set).toHaveBeenCalledWith(key, value, undefined);
    });

    it('should throw error when Redis SET operation fails', async () => {
      const key = 'test-key';
      const value = 'test-value';
      mockClient.isOpen = true;
      mockClient.set.mockRejectedValue(new Error('Redis SET failed'));

      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {
        // Mock implementation to suppress console output
      });

      await expect(service.set(key, value)).rejects.toThrow('Failed to set key test-key in Redis');
      expect(consoleSpy).toHaveBeenCalledWith('Redis SET error:', expect.any(Error));

      consoleSpy.mockRestore();
    });
  });

  describe('del', () => {
    it('should delete key from Redis', async () => {
      const key = 'test-key';
      mockClient.isOpen = true;

      await service.del(key);

      expect(mockClient.del).toHaveBeenCalledWith(key);
    });

    it('should ensure connection before deleting key', async () => {
      const key = 'test-key';
      mockClient.isOpen = false;

      await service.del(key);

      expect(mockClient.connect).toHaveBeenCalledTimes(1);
      expect(mockClient.del).toHaveBeenCalledWith(key);
    });

    it('should throw error when Redis DEL operation fails', async () => {
      const key = 'test-key';
      mockClient.isOpen = true;
      mockClient.del.mockRejectedValue(new Error('Redis DEL failed'));

      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {
        // Mock implementation to suppress console output
      });

      await expect(service.del(key)).rejects.toThrow('Failed to delete key test-key from Redis');
      expect(consoleSpy).toHaveBeenCalledWith('Redis DEL error:', expect.any(Error));

      consoleSpy.mockRestore();
    });
  });

  describe('getdel', () => {
    it('should atomically get and delete value from Redis', async () => {
      const key = 'test-key';
      const value = 'test-value';
      mockClient.isOpen = true;
      mockClient.get.mockResolvedValue(value);
      mockClient.del.mockResolvedValue(1);

      const result = await service.getdel(key);

      expect(mockClient.get).toHaveBeenCalledWith(key);
      expect(mockClient.del).toHaveBeenCalledWith(key);
      expect(result).toBe(value);
    });

    it('should return null when key does not exist', async () => {
      const key = 'non-existent-key';
      mockClient.isOpen = true;
      mockClient.get.mockResolvedValue(null);

      const result = await service.getdel(key);

      expect(mockClient.get).toHaveBeenCalledWith(key);
      expect(mockClient.del).not.toHaveBeenCalled(); // Should not delete if key doesn't exist
      expect(result).toBeNull();
    });

    it('should ensure connection before getdel operation', async () => {
      const key = 'test-key';
      mockClient.isOpen = false;
      mockClient.get.mockResolvedValue('value');
      mockClient.del.mockResolvedValue(1);

      await service.getdel(key);

      expect(mockClient.connect).toHaveBeenCalledTimes(1);
      expect(mockClient.get).toHaveBeenCalledWith(key);
      expect(mockClient.del).toHaveBeenCalledWith(key);
    });

    it('should throw error when Redis GETDEL operation fails', async () => {
      const key = 'test-key';
      mockClient.isOpen = true;
      mockClient.get.mockRejectedValue(new Error('Redis GET failed'));

      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {
        // Mock implementation to suppress console output
      });

      await expect(service.getdel(key)).rejects.toThrow(
        'Failed to get and delete key test-key from Redis',
      );
      expect(consoleSpy).toHaveBeenCalledWith('Redis GETDEL error:', expect.any(Error));

      consoleSpy.mockRestore();
    });
  });

  describe('disconnect', () => {
    it('should disconnect from Redis when connected', async () => {
      mockClient.isOpen = true;

      await service.disconnect();

      expect(mockClient.quit).toHaveBeenCalledTimes(1);
    });

    it('should not attempt disconnect when not connected', async () => {
      mockClient.isOpen = false;

      await service.disconnect();

      expect(mockClient.quit).not.toHaveBeenCalled();
    });

    it('should handle disconnect errors gracefully', async () => {
      mockClient.isOpen = true;
      mockClient.quit.mockRejectedValue(new Error('Disconnect failed'));

      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {
        // Mock implementation to suppress console output
      });

      await service.disconnect(); // Should not throw

      expect(consoleSpy).toHaveBeenCalledWith('Redis disconnect error:', expect.any(Error));
      consoleSpy.mockRestore();
    });
  });

  describe('isHealthy', () => {
    it('should return true when Redis is healthy', async () => {
      mockClient.isOpen = true;
      mockClient.ping.mockResolvedValue('PONG');

      const result = await service.isHealthy();

      expect(result).toBe(true);
      expect(mockClient.ping).toHaveBeenCalledTimes(1);
    });

    it('should return false when Redis ping fails', async () => {
      mockClient.isOpen = true;
      mockClient.ping.mockRejectedValue(new Error('Ping failed'));

      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {
        // Mock implementation to suppress console output
      });

      const result = await service.isHealthy();

      expect(result).toBe(false);
      expect(consoleSpy).toHaveBeenCalledWith('Redis health check failed:', expect.any(Error));

      consoleSpy.mockRestore();
    });

    it('should ensure connection before health check', async () => {
      mockClient.isOpen = false;
      mockClient.ping.mockResolvedValue('PONG');

      const result = await service.isHealthy();

      expect(mockClient.connect).toHaveBeenCalledTimes(1);
      expect(result).toBe(true);
    });
  });
});
