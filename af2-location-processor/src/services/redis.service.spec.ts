import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { RedisService } from '../../src/services/redis.service.js';

// Mock the Redis client
vi.mock('redis', () => ({
  createClient: vi.fn().mockImplementation(() => ({
    isOpen: false,
    connect: vi.fn().mockResolvedValue(undefined),
    ping: vi.fn().mockResolvedValue('PONG'),
    geoAdd: vi.fn().mockResolvedValue(1),
    geoSearch: vi.fn().mockResolvedValue(['member1', 'member2']),
    geoSearchWith: vi.fn().mockResolvedValue([
      { member: 'member1', distance: 100 },
      { member: 'member2', distance: 200 }
    ]),
    hSet: vi.fn().mockResolvedValue(1),
    hGet: vi.fn().mockResolvedValue('value'),
    hGetAll: vi.fn().mockResolvedValue({ field1: 'value1', field2: 'value2' }),
    hDel: vi.fn().mockResolvedValue(1),
    multi: vi.fn().mockReturnValue({
      incr: vi.fn().mockReturnThis(),
      expire: vi.fn().mockReturnThis(),
      exec: vi.fn().mockResolvedValue([1, 1])
    }),
    quit: vi.fn().mockResolvedValue('OK'),
    on: vi.fn()
  })),
  GeoReplyWith: {
    DISTANCE: 'DISTANCE'
  }
}));

describe('RedisService', () => {
  let redisService: RedisService;
  let mockClient: any;

  beforeEach(() => {
    // Set up environment variables
    process.env.REDIS_URL = 'redis://localhost:6379';
    process.env.REDIS_RECONNECT_MULTIPLIER = '100';
    process.env.REDIS_RECONNECT_MAX_DELAY_MS = '1000';

    redisService = new RedisService();
    mockClient = (redisService as any)._client;
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('Constructor', () => {
    it('should initialize with default Redis URL', () => {
      expect(redisService).toBeDefined();
      expect((redisService as any)._client).toBeDefined();
    });

    it('should use custom Redis URL from environment', () => {
      process.env.REDIS_URL = 'redis://custom-host:6380';
      
      const service = new RedisService();
      expect((service as any)._client).toBeDefined();
    });

    it('should use default Redis URL when not provided', () => {
      delete process.env.REDIS_URL;
      
      const service = new RedisService();
      expect((service as any)._client).toBeDefined();
    });

    it('should set up event listeners', () => {
      expect(mockClient.on).toHaveBeenCalledWith('error', expect.any(Function));
      expect(mockClient.on).toHaveBeenCalledWith('connect', expect.any(Function));
    });
  });

  describe('client getter', () => {
    it('should return the Redis client', () => {
      const client = redisService.client;
      expect(client).toBe(mockClient);
    });
  });

  describe('connect', () => {
    it('should connect when client is not open', async () => {
      mockClient.isOpen = false;
      mockClient.connect.mockResolvedValue(undefined);

      await redisService.connect();

      expect(mockClient.connect).toHaveBeenCalled();
    });

    it('should not connect when client is already open', async () => {
      mockClient.isOpen = true;

      await redisService.connect();

      expect(mockClient.connect).not.toHaveBeenCalled();
    });
  });

  describe('healthCheck', () => {
    it('should perform ping successfully', async () => {
      mockClient.ping.mockResolvedValue('PONG');

      await redisService.healthCheck();

      expect(mockClient.ping).toHaveBeenCalled();
    });

    it('should throw error when ping fails', async () => {
      const error = new Error('Ping failed');
      mockClient.ping.mockRejectedValue(error);

      await expect(redisService.healthCheck()).rejects.toThrow('Ping failed');
    });
  });

  describe('geoAdd', () => {
    it('should add geo location successfully', async () => {
      mockClient.geoAdd.mockResolvedValue(1);

      const result = await redisService.geoAdd('key', -74.0060, 40.7128, 'member1');

      expect(result).toBe(1);
      expect(mockClient.geoAdd).toHaveBeenCalledWith('key', {
        longitude: -74.0060,
        latitude: 40.7128,
        member: 'member1'
      });
    });

    it('should handle different coordinate values', async () => {
      mockClient.geoAdd.mockResolvedValue(1);

      await redisService.geoAdd('key', 18.4241, -33.9249, 'member2');

      expect(mockClient.geoAdd).toHaveBeenCalledWith('key', {
        longitude: 18.4241,
        latitude: -33.9249,
        member: 'member2'
      });
    });
  });

  describe('geoSearch', () => {
    it('should search geo locations successfully', async () => {
      const mockResults = ['member1', 'member2'];
      mockClient.geoSearch.mockResolvedValue(mockResults);

      const result = await redisService.geoSearch('key', -74.0060, 40.7128, 1000, 'm');

      expect(result).toEqual(mockResults);
      expect(mockClient.geoSearch).toHaveBeenCalledWith('key', {
        longitude: -74.0060,
        latitude: 40.7128
      }, {
        radius: 1000,
        unit: 'm'
      });
    });

    it('should handle different units', async () => {
      const mockResults = ['member1'];
      mockClient.geoSearch.mockResolvedValue(mockResults);

      await redisService.geoSearch('key', -74.0060, 40.7128, 1, 'km');

      expect(mockClient.geoSearch).toHaveBeenCalledWith('key', {
        longitude: -74.0060,
        latitude: 40.7128
      }, {
        radius: 1,
        unit: 'km'
      });
    });

    it('should handle different units (mi, ft)', async () => {
      const mockResults = ['member1'];
      mockClient.geoSearch.mockResolvedValue(mockResults);

      await redisService.geoSearch('key', -74.0060, 40.7128, 1, 'mi');
      await redisService.geoSearch('key', -74.0060, 40.7128, 1000, 'ft');

      expect(mockClient.geoSearch).toHaveBeenCalledWith('key', {
        longitude: -74.0060,
        latitude: 40.7128
      }, {
        radius: 1,
        unit: 'mi'
      });
    });
  });

  describe('geoSearchWithDistance', () => {
    it('should search geo locations with distance successfully', async () => {
      const mockResults = [
        { member: 'member1', distance: 100 },
        { member: 'member2', distance: 200 }
      ];
      mockClient.geoSearchWith.mockResolvedValue(mockResults);

      const result = await redisService.geoSearchWithDistance('key', -74.0060, 40.7128, 1000, 'm');

      expect(result).toEqual(mockResults);
      expect(mockClient.geoSearchWith).toHaveBeenCalledWith('key', {
        longitude: -74.0060,
        latitude: 40.7128
      }, {
        radius: 1000,
        unit: 'm'
      }, ['DISTANCE']);
    });

    it('should filter results with undefined distance', async () => {
      const mockResults = [
        { member: 'member1', distance: 100 },
        { member: 'member2', distance: undefined },
        { member: 'member3', distance: 200 }
      ];
      mockClient.geoSearchWith.mockResolvedValue(mockResults);

      const result = await redisService.geoSearchWithDistance('key', -74.0060, 40.7128, 1000, 'm');

      expect(result).toEqual([
        { member: 'member1', distance: 100 },
        { member: 'member3', distance: 200 }
      ]);
    });

    it('should handle different units', async () => {
      const mockResults = [{ member: 'member1', distance: 1 }];
      mockClient.geoSearchWith.mockResolvedValue(mockResults);

      await redisService.geoSearchWithDistance('key', -74.0060, 40.7128, 1, 'km');

      expect(mockClient.geoSearchWith).toHaveBeenCalledWith('key', {
        longitude: -74.0060,
        latitude: 40.7128
      }, {
        radius: 1,
        unit: 'km'
      }, ['DISTANCE']);
    });
  });

  describe('hSet', () => {
    it('should set hash field successfully', async () => {
      mockClient.hSet.mockResolvedValue(1);

      const result = await redisService.hSet('key', 'field', 'value');

      expect(result).toBe(1);
      expect(mockClient.hSet).toHaveBeenCalledWith('key', 'field', 'value');
    });

    it('should handle different field and value types', async () => {
      mockClient.hSet.mockResolvedValue(1);

      await redisService.hSet('key', 'field1', 'value1');
      await redisService.hSet('key', 'field2', 'value2');

      expect(mockClient.hSet).toHaveBeenCalledWith('key', 'field1', 'value1');
      expect(mockClient.hSet).toHaveBeenCalledWith('key', 'field2', 'value2');
    });
  });

  describe('hGet', () => {
    it('should get hash field successfully', async () => {
      mockClient.hGet.mockResolvedValue('value');

      const result = await redisService.hGet('key', 'field');

      expect(result).toBe('value');
      expect(mockClient.hGet).toHaveBeenCalledWith('key', 'field');
    });

    it('should return undefined when field does not exist', async () => {
      mockClient.hGet.mockResolvedValue(undefined);

      const result = await redisService.hGet('key', 'nonexistent');

      expect(result).toBeUndefined();
    });
  });

  describe('hGetAll', () => {
    it('should get all hash fields successfully', async () => {
      const mockResult = { field1: 'value1', field2: 'value2' };
      mockClient.hGetAll.mockResolvedValue(mockResult);

      const result = await redisService.hGetAll('key');

      expect(result).toEqual(mockResult);
      expect(mockClient.hGetAll).toHaveBeenCalledWith('key');
    });

    it('should return empty object when hash is empty', async () => {
      mockClient.hGetAll.mockResolvedValue({});

      const result = await redisService.hGetAll('key');

      expect(result).toEqual({});
    });
  });

  describe('hDel', () => {
    it('should delete hash field successfully', async () => {
      mockClient.hDel.mockResolvedValue(1);

      const result = await redisService.hDel('key', 'field');

      expect(result).toBe(1);
      expect(mockClient.hDel).toHaveBeenCalledWith('key', 'field');
    });

    it('should return 0 when field does not exist', async () => {
      mockClient.hDel.mockResolvedValue(0);

      const result = await redisService.hDel('key', 'nonexistent');

      expect(result).toBe(0);
    });
  });

  describe('incrementWithTtl', () => {
    it('should increment counter and set TTL successfully', async () => {
      const mockPipeline = {
        incr: vi.fn().mockReturnThis(),
        expire: vi.fn().mockReturnThis(),
        exec: vi.fn().mockResolvedValue([1, 1])
      };
      mockClient.multi.mockReturnValue(mockPipeline);

      const result = await redisService.incrementWithTtl('key', 3600);

      expect(result).toBe(1);
      expect(mockClient.multi).toHaveBeenCalled();
      expect(mockPipeline.incr).toHaveBeenCalledWith('key');
      expect(mockPipeline.expire).toHaveBeenCalledWith('key', 3600);
      expect(mockPipeline.exec).toHaveBeenCalled();
    });

    it('should handle pipeline exec failure', async () => {
      const mockPipeline = {
        incr: vi.fn().mockReturnThis(),
        expire: vi.fn().mockReturnThis(),
        exec: vi.fn().mockResolvedValue(null)
      };
      mockClient.multi.mockReturnValue(mockPipeline);

      const result = await redisService.incrementWithTtl('key', 3600);

      expect(result).toBe(0);
    });

    it('should handle different TTL values', async () => {
      const mockPipeline = {
        incr: vi.fn().mockReturnThis(),
        expire: vi.fn().mockReturnThis(),
        exec: vi.fn().mockResolvedValue([1, 1])
      };
      mockClient.multi.mockReturnValue(mockPipeline);

      await redisService.incrementWithTtl('key', 60);
      await redisService.incrementWithTtl('key', 86400);

      expect(mockPipeline.expire).toHaveBeenCalledWith('key', 60);
      expect(mockPipeline.expire).toHaveBeenCalledWith('key', 86400);
    });
  });

  describe('close', () => {
    it('should close connection when client is open', async () => {
      mockClient.isOpen = true;
      mockClient.quit.mockResolvedValue('OK');

      await redisService.close();

      expect(mockClient.quit).toHaveBeenCalled();
    });

    it('should not close connection when client is already closed', async () => {
      mockClient.isOpen = false;

      await redisService.close();

      expect(mockClient.quit).not.toHaveBeenCalled();
    });

    it('should handle quit failure', async () => {
      mockClient.isOpen = true;
      mockClient.quit.mockRejectedValue(new Error('Quit failed'));

      await expect(redisService.close()).rejects.toThrow('Quit failed');
    });
  });

  describe('Environment Variable Handling', () => {
    it('should use custom reconnect multiplier', () => {
      process.env.REDIS_RECONNECT_MULTIPLIER = '200';
      
      const service = new RedisService();
      expect((service as any)._client).toBeDefined();
    });

    it('should use custom max delay', () => {
      process.env.REDIS_RECONNECT_MAX_DELAY_MS = '2000';
      
      const service = new RedisService();
      expect((service as any)._client).toBeDefined();
    });

    it('should use default values when environment variables are missing', () => {
      delete process.env.REDIS_RECONNECT_MULTIPLIER;
      delete process.env.REDIS_RECONNECT_MAX_DELAY_MS;
      
      const service = new RedisService();
      expect((service as any)._client).toBeDefined();
    });
  });

  describe('Event Handlers', () => {
    it('should handle error events', () => {
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      
      // Get the error handler that was registered
      const errorHandler = mockClient.on.mock.calls.find((call: any) => call[0] === 'error')[1];
      
      const error = new Error('Redis error');
      errorHandler(error);
      
      expect(consoleSpy).toHaveBeenCalledWith('Redis Client Error', error);
      
      consoleSpy.mockRestore();
    });

    it('should handle connect events', () => {
      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      
      // Get the connect handler that was registered
      const connectHandler = mockClient.on.mock.calls.find((call: any) => call[0] === 'connect')[1];
      
      connectHandler();
      
      expect(consoleSpy).toHaveBeenCalledWith('Redis Client Connected');
      
      consoleSpy.mockRestore();
    });
  });
});
