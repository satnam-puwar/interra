import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { HttpRequest, InvocationContext } from '@azure/functions';

// Create mock service instances
const mockDatabaseService = {
  healthCheck: vi.fn()
};

const mockEventHubService = {
  healthCheck: vi.fn()
};

const mockRedisService = {
  healthCheck: vi.fn()
};

const mockCosmosService = {
  healthCheck: vi.fn()
};

// Mock the service classes
vi.mock('../services/database.service.js', () => ({
  DatabaseService: vi.fn(() => mockDatabaseService)
}));

vi.mock('../services/event-hub.service.js', () => ({
  EventHubService: vi.fn(() => mockEventHubService)
}));

vi.mock('../services/redis.service.js', () => ({
  RedisService: vi.fn(() => mockRedisService)
}));

vi.mock('../services/cosmos.service.js', () => ({
  CosmosService: vi.fn(() => mockCosmosService)
}));

// Mock Azure Functions app
let capturedHandler: any = null;
vi.mock('@azure/functions', () => ({
  app: {
    http: vi.fn((name, config) => {
      capturedHandler = config.handler;
    })
  }
}));

describe('HTTP Ingestion Function', () => {
  let mockRequest: HttpRequest;
  let mockContext: InvocationContext;

  beforeEach(async () => {
    vi.clearAllMocks();
    
    // Reset mock implementations
    mockDatabaseService.healthCheck.mockReset();
    mockEventHubService.healthCheck.mockReset();
    mockRedisService.healthCheck.mockReset();
    mockCosmosService.healthCheck.mockReset();
    
    // Import the module to trigger app.http registration
    await import('./http-ingestion.js');
    
    // Mock request and context
    mockRequest = {
      method: 'GET',
      url: 'http://localhost:7071/health',
      headers: {},
      query: {},
      params: {}
    } as HttpRequest;

    mockContext = {
      invocationId: 'test-invocation',
      functionName: 'health',
      log: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
      info: vi.fn(),
      debug: vi.fn(),
      trace: vi.fn()
    } as any;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Health Endpoint', () => {
    it('should return healthy status when all services are healthy', async () => {
      // Arrange
      mockDatabaseService.healthCheck.mockResolvedValue(undefined);
      mockEventHubService.healthCheck.mockResolvedValue(undefined);
      mockRedisService.healthCheck.mockResolvedValue(undefined);
      mockCosmosService.healthCheck.mockResolvedValue(undefined);

      // Act
      const result = await capturedHandler(mockRequest, mockContext);

      // Assert
      expect(result.status).toBe(200);
      expect(result.jsonBody.status).toBe('healthy');
      expect(result.jsonBody.dependencies.database.status).toBe('healthy');
      expect(result.jsonBody.dependencies.redis.status).toBe('healthy');
      expect(result.jsonBody.dependencies.cosmos.status).toBe('healthy');
      expect(result.jsonBody.dependencies.eventHub.status).toBe('healthy');
      expect(result.jsonBody.timestamp).toBeDefined();
    });

    it('should return unhealthy status when database fails', async () => {
      // Arrange
      mockDatabaseService.healthCheck.mockRejectedValue(new Error('Database connection failed'));
      mockEventHubService.healthCheck.mockResolvedValue(undefined);
      mockRedisService.healthCheck.mockResolvedValue(undefined);
      mockCosmosService.healthCheck.mockResolvedValue(undefined);

      // Act
      const result = await capturedHandler(mockRequest, mockContext);

      // Assert
      expect(result.status).toBe(503);
      expect(result.jsonBody.status).toBe('unhealthy');
      expect(result.jsonBody.dependencies.database.status).toBe('unhealthy');
      expect(result.jsonBody.dependencies.database.error).toBe('Database connection failed');
      expect(result.jsonBody.dependencies.redis.status).toBe('healthy');
      expect(result.jsonBody.dependencies.cosmos.status).toBe('healthy');
      expect(result.jsonBody.dependencies.eventHub.status).toBe('healthy');
    });

    it('should return unhealthy status when redis fails', async () => {
      // Arrange
      mockDatabaseService.healthCheck.mockResolvedValue(undefined);
      mockEventHubService.healthCheck.mockResolvedValue(undefined);
      mockRedisService.healthCheck.mockRejectedValue(new Error('Redis connection failed'));
      mockCosmosService.healthCheck.mockResolvedValue(undefined);

      // Act
      const result = await capturedHandler(mockRequest, mockContext);

      // Assert
      expect(result.status).toBe(503);
      expect(result.jsonBody.status).toBe('unhealthy');
      expect(result.jsonBody.dependencies.redis.status).toBe('unhealthy');
      expect(result.jsonBody.dependencies.redis.error).toBe('Redis connection failed');
    });

    it('should return unhealthy status when cosmos fails', async () => {
      // Arrange
      mockDatabaseService.healthCheck.mockResolvedValue(undefined);
      mockEventHubService.healthCheck.mockResolvedValue(undefined);
      mockRedisService.healthCheck.mockResolvedValue(undefined);
      mockCosmosService.healthCheck.mockRejectedValue(new Error('Cosmos connection failed'));

      // Act
      const result = await capturedHandler(mockRequest, mockContext);

      // Assert
      expect(result.status).toBe(503);
      expect(result.jsonBody.status).toBe('unhealthy');
      expect(result.jsonBody.dependencies.cosmos.status).toBe('unhealthy');
      expect(result.jsonBody.dependencies.cosmos.error).toBe('Cosmos connection failed');
    });

    it('should return unhealthy status when event hub fails', async () => {
      // Arrange
      mockDatabaseService.healthCheck.mockResolvedValue(undefined);
      mockEventHubService.healthCheck.mockRejectedValue(new Error('Event Hub connection failed'));
      mockRedisService.healthCheck.mockResolvedValue(undefined);
      mockCosmosService.healthCheck.mockResolvedValue(undefined);

      // Act
      const result = await capturedHandler(mockRequest, mockContext);

      // Assert
      expect(result.status).toBe(503);
      expect(result.jsonBody.status).toBe('unhealthy');
      expect(result.jsonBody.dependencies.eventHub.status).toBe('unhealthy');
      expect(result.jsonBody.dependencies.eventHub.error).toBe('Event Hub connection failed');
    });

    it('should return unhealthy status when multiple services fail', async () => {
      // Arrange
      mockDatabaseService.healthCheck.mockRejectedValue(new Error('Database error'));
      mockEventHubService.healthCheck.mockRejectedValue(new Error('Event Hub error'));
      mockRedisService.healthCheck.mockResolvedValue(undefined);
      mockCosmosService.healthCheck.mockResolvedValue(undefined);

      // Act
      const result = await capturedHandler(mockRequest, mockContext);

      // Assert
      expect(result.status).toBe(503);
      expect(result.jsonBody.status).toBe('unhealthy');
      expect(result.jsonBody.dependencies.database.status).toBe('unhealthy');
      expect(result.jsonBody.dependencies.eventHub.status).toBe('unhealthy');
      expect(result.jsonBody.dependencies.redis.status).toBe('healthy');
      expect(result.jsonBody.dependencies.cosmos.status).toBe('healthy');
    });

    it('should handle non-Error exceptions', async () => {
      // Arrange
      mockDatabaseService.healthCheck.mockRejectedValue('String error');
      mockEventHubService.healthCheck.mockResolvedValue(undefined);
      mockRedisService.healthCheck.mockResolvedValue(undefined);
      mockCosmosService.healthCheck.mockResolvedValue(undefined);

      // Act
      const result = await capturedHandler(mockRequest, mockContext);

      // Assert
      expect(result.status).toBe(503);
      expect(result.jsonBody.status).toBe('unhealthy');
      expect(result.jsonBody.dependencies.database.status).toBe('unhealthy');
      expect(result.jsonBody.dependencies.database.error).toBe('Unknown error');
    });

    it('should have correct response structure', async () => {
      // Arrange
      mockDatabaseService.healthCheck.mockResolvedValue(undefined);
      mockEventHubService.healthCheck.mockResolvedValue(undefined);
      mockRedisService.healthCheck.mockResolvedValue(undefined);
      mockCosmosService.healthCheck.mockResolvedValue(undefined);

      // Act
      const result = await capturedHandler(mockRequest, mockContext);

      // Assert
      expect(result.jsonBody).toHaveProperty('status');
      expect(result.jsonBody).toHaveProperty('timestamp');
      expect(result.jsonBody).toHaveProperty('dependencies');
      expect(result.jsonBody.dependencies).toHaveProperty('database');
      expect(result.jsonBody.dependencies).toHaveProperty('redis');
      expect(result.jsonBody.dependencies).toHaveProperty('cosmos');
      expect(result.jsonBody.dependencies).toHaveProperty('eventHub');
      
      // Check dependency structure
      const deps = result.jsonBody.dependencies;
      Object.values(deps).forEach((dep: any) => {
        expect(dep).toHaveProperty('status');
        expect(dep).toHaveProperty('error');
        expect(['healthy', 'unhealthy'].includes(dep.status)).toBe(true);
      });
    });
  });
});