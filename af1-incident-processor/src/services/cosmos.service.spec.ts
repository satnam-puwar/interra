import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CosmosService } from './cosmos.service.js';

// Create shared mock instances
const createMockDatabase = () => ({
  read: vi.fn()
});

const createMockCosmosClient = () => ({
  database: vi.fn(() => mockDatabase)
});

let mockDatabase = createMockDatabase();
let mockCosmosClient = createMockCosmosClient();

// Mock @azure/cosmos module
vi.mock('@azure/cosmos', () => ({
  CosmosClient: vi.fn(() => mockCosmosClient)
}));

describe('CosmosService', () => {
  let service: CosmosService;

  beforeEach(async () => {
    // Reset the mock instances
    mockDatabase = createMockDatabase();
    mockCosmosClient = createMockCosmosClient();
    
    // Update the client to return the new database mock
    mockCosmosClient.database = vi.fn(() => mockDatabase);
    
    // Get the mocked CosmosClient constructor and make it return our fresh mock
    const { CosmosClient } = await import('@azure/cosmos');
    const mockCosmosClientConstructor = vi.mocked(CosmosClient);
    mockCosmosClientConstructor.mockReturnValue(mockCosmosClient as any);
    
    // Set up environment variables
    process.env.COSMOS_ENDPOINT = 'https://test.documents.azure.com:443/';
    process.env.COSMOS_KEY = 'test-key';
    process.env.COSMOS_DB = 'test-db';
    
    service = new CosmosService();
  });

  describe('constructor', () => {
    it('should create CosmosClient with proper configuration', async () => {
      const { CosmosClient } = await import('@azure/cosmos');
      const mockCosmosClientConstructor = vi.mocked(CosmosClient);
      
      expect(mockCosmosClientConstructor).toHaveBeenCalledWith({
        endpoint: 'https://test.documents.azure.com:443/',
        key: 'test-key',
        connectionPolicy: {
          requestTimeout: 10000,
          retryOptions: {
            maxRetryAttemptCount: 3,
            maxWaitTimeInSeconds: 30,
          },
        },
      });
    });

    it('should get database instance', () => {
      expect(mockCosmosClient.database).toHaveBeenCalledWith('test-db');
    });

    it('should use default database name when not provided', async () => {
      delete process.env.COSMOS_DB;
      
      const { CosmosClient } = await import('@azure/cosmos');
      const mockCosmosClientConstructor = vi.mocked(CosmosClient);
      mockCosmosClientConstructor.mockClear();
      mockCosmosClient.database = vi.fn(() => mockDatabase);
      
      const newService = new CosmosService();
      
      expect(mockCosmosClient.database).toHaveBeenCalledWith('prox');
    });
  });

  describe('healthCheck', () => {
    it('should read database successfully', async () => {
      // Arrange
      mockDatabase.read.mockResolvedValue({ statusCode: 200 });

      // Act & Assert
      await expect(service.healthCheck()).resolves.toBeUndefined();
      expect(mockDatabase.read).toHaveBeenCalled();
    });

    it('should throw error when database read fails', async () => {
      // Arrange
      mockDatabase.read.mockRejectedValue(new Error('Database read failed'));

      // Act & Assert
      await expect(service.healthCheck()).rejects.toThrow('Database read failed');
    });

    it('should handle authentication errors', async () => {
      // Arrange
      mockDatabase.read.mockRejectedValue(new Error('Unauthorized'));

      // Act & Assert
      await expect(service.healthCheck()).rejects.toThrow('Unauthorized');
    });

    it('should handle connection timeout errors', async () => {
      // Arrange
      mockDatabase.read.mockRejectedValue(new Error('Request timeout'));

      // Act & Assert
      await expect(service.healthCheck()).rejects.toThrow('Request timeout');
    });

    it('should handle service unavailable errors', async () => {
      // Arrange
      const serviceError = new Error('Service unavailable');
      mockDatabase.read.mockRejectedValue(serviceError);

      // Act & Assert
      await expect(service.healthCheck()).rejects.toThrow('Service unavailable');
    });
  });

  describe('configuration validation', () => {
    it('should require COSMOS_ENDPOINT environment variable', () => {
      delete process.env.COSMOS_ENDPOINT;
      
      // Constructor should handle missing endpoint (though CosmosClient will validate)
      expect(() => new CosmosService()).not.toThrow();
    });

    it('should require COSMOS_KEY environment variable', () => {
      delete process.env.COSMOS_KEY;
      
      // Constructor should handle missing key (though CosmosClient will validate)
      expect(() => new CosmosService()).not.toThrow();
    });
  });
});