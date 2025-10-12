import { describe, it, expect, vi, beforeEach } from 'vitest';
import { RedisService } from './redis.service.js';

// Mock redis module with factory function that doesn't reference external variables
vi.mock('redis', () => {
  const mockClient = {
    connect: vi.fn(),
    quit: vi.fn(),
    ping: vi.fn(),
    on: vi.fn(),
    isOpen: false
  };
  
  return {
    createClient: vi.fn(() => mockClient)
  };
});

// Create shared mock client instance that will be returned by createClient
const createMockClient = () => ({
  connect: vi.fn(),
  quit: vi.fn(),
  ping: vi.fn(),
  on: vi.fn(),
  isOpen: false
});

let mockClient = createMockClient();

// Mock redis module
vi.mock('redis', () => ({
  createClient: vi.fn(() => mockClient)
}));

describe('RedisService', () => {
  let service: RedisService;

  beforeEach(async () => {
    // Reset the mock client
    mockClient = createMockClient();
    
    // Get the mocked createClient function and make it return our fresh mock
    const { createClient } = await import('redis');
    const mockCreateClient = vi.mocked(createClient);
    mockCreateClient.mockReturnValue(mockClient as unknown as ReturnType<typeof createClient>);
    
    // Set up environment
    process.env.REDIS_URL = 'redis://localhost:6379';
    
    service = new RedisService();
  });

  describe('constructor', () => {
    it('should create Redis client with default URL', async () => {
      const { createClient } = await import('redis');
      const mockCreateClient = vi.mocked(createClient);
      
      expect(mockCreateClient).toHaveBeenCalledWith({
        url: 'redis://localhost:6379',
        socket: {
          reconnectStrategy: expect.any(Function)
        }
      });
    });

    it('should create Redis client with custom URL from environment', async () => {
      process.env.REDIS_URL = 'redis://custom:6380';
      
      const { createClient } = await import('redis');
      const mockCreateClient = vi.mocked(createClient);
      mockCreateClient.mockClear();
      
      const newService = new RedisService();
      
      expect(mockCreateClient).toHaveBeenCalledWith({
        url: 'redis://custom:6380',
        socket: {
          reconnectStrategy: expect.any(Function)
        }
      });
    });

    it('should set up error and connect event handlers', () => {
      expect(mockClient.on).toHaveBeenCalledWith('error', expect.any(Function));
      expect(mockClient.on).toHaveBeenCalledWith('connect', expect.any(Function));
    });
  });

  describe('connect', () => {
    it('should connect when client is not open', async () => {
      // Arrange
      mockClient.isOpen = false;
      mockClient.connect.mockResolvedValue(undefined);

      // Act
      await service.connect();

      // Assert
      expect(mockClient.connect).toHaveBeenCalled();
    });

    it('should not connect when client is already open', async () => {
      // Arrange
      mockClient.isOpen = true;

      // Act
      await service.connect();

      // Assert
      expect(mockClient.connect).not.toHaveBeenCalled();
    });

    it('should throw error when connection fails', async () => {
      // Arrange
      mockClient.isOpen = false;
      mockClient.connect.mockRejectedValue(new Error('Connection failed'));

      // Act & Assert
      await expect(service.connect()).rejects.toThrow('Connection failed');
    });
  });

  describe('healthCheck', () => {
    it('should ping successfully', async () => {
      // Arrange
      mockClient.ping.mockResolvedValue('PONG');
      mockClient.isOpen = true;

      // Act & Assert
      await expect(service.healthCheck()).resolves.toBeUndefined();
      expect(mockClient.ping).toHaveBeenCalled();
      expect(mockClient.connect).not.toHaveBeenCalled(); // Should not connect when already open
    });

    it('should connect and ping when client is closed', async () => {
      // Arrange
      mockClient.isOpen = false;
      mockClient.connect.mockResolvedValue(undefined);
      mockClient.ping.mockResolvedValue('PONG');

      // Act & Assert
      await expect(service.healthCheck()).resolves.toBeUndefined();
      expect(mockClient.connect).toHaveBeenCalled(); // Should connect when closed
      expect(mockClient.ping).toHaveBeenCalled();
    });

    it('should throw error when ping fails', async () => {
      // Arrange
      mockClient.isOpen = true;
      mockClient.ping.mockRejectedValue(new Error('Ping failed'));

      // Act & Assert
      await expect(service.healthCheck()).rejects.toThrow('Ping failed');
    });

    it('should handle timeout errors', async () => {
      // Arrange
      mockClient.isOpen = true;
      mockClient.ping.mockRejectedValue(new Error('Timeout'));

      // Act & Assert
      await expect(service.healthCheck()).rejects.toThrow('Timeout');
    });
  });

  describe('close', () => {
    it('should close when client is open', async () => {
      // Arrange
      mockClient.isOpen = true;
      mockClient.quit.mockResolvedValue(undefined);

      // Act
      await service.close();

      // Assert
      expect(mockClient.quit).toHaveBeenCalled();
    });

    it('should not close when client is not open', async () => {
      // Arrange
      mockClient.isOpen = false;

      // Act
      await service.close();

      // Assert
      expect(mockClient.quit).not.toHaveBeenCalled();
    });

    it('should handle close errors', async () => {
      // Arrange
      mockClient.isOpen = true;
      mockClient.quit.mockRejectedValue(new Error('Close failed'));

      // Act & Assert
      await expect(service.close()).rejects.toThrow('Close failed');
    });
  });

  describe('reconnect strategy', () => {
    it('should have proper reconnect strategy', async () => {
      const { createClient } = await import('redis');
      const mockCreateClient = vi.mocked(createClient);
      
      // Get the reconnect strategy function from the mock call
      expect(mockCreateClient.mock.calls.length).toBeGreaterThan(0);
      const callArgs = mockCreateClient.mock.calls[0] as unknown[];
      expect(callArgs).toBeDefined();
      expect(callArgs.length).toBeGreaterThan(0);
      
      const config = callArgs[0] as {
        url: string;
        socket: {
          reconnectStrategy: (retries: number) => number;
        };
      };
      expect(config).toBeDefined();
      expect(config.socket).toBeDefined();
      expect(config.socket.reconnectStrategy).toBeTypeOf('function');
      
      const reconnectStrategy = config.socket.reconnectStrategy;
      
      // Test the reconnect strategy function
      expect(reconnectStrategy(1)).toBe(50);
      expect(reconnectStrategy(5)).toBe(250);
      expect(reconnectStrategy(10)).toBe(500); // 10 * 50 = 500
      expect(reconnectStrategy(20)).toBe(500); // 20 * 50 = 1000, but should cap at 500
    });
  });
});