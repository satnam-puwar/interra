import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DatabaseService } from './database.service.js';

// Create shared mock instances
const createMockPool = () => ({
  connect: vi.fn(),
  query: vi.fn(),
  end: vi.fn()
});

const createMockKysely = () => ({
  selectFrom: vi.fn().mockReturnThis(),
  select: vi.fn().mockReturnThis(),
  limit: vi.fn().mockReturnThis(),
  execute: vi.fn(),
  destroy: vi.fn()
});

let mockPool = createMockPool();
let mockKysely = createMockKysely();

// Mock pg module
vi.mock('pg', () => ({
  Pool: vi.fn(() => mockPool)
}));

// Mock Kysely
vi.mock('kysely', () => ({
  Kysely: vi.fn(() => mockKysely),
  PostgresDialect: vi.fn()
}));

describe('DatabaseService', () => {
  let service: DatabaseService;

  beforeEach(async () => {
    // Reset the mock instances
    mockPool = createMockPool();
    mockKysely = createMockKysely();
    
    // Get the mocked constructors and make them return our fresh mocks
    const { Pool } = await import('pg');
    const { Kysely, PostgresDialect } = await import('kysely');
    const mockPoolConstructor = vi.mocked(Pool);
    const mockKyselyConstructor = vi.mocked(Kysely);
    const mockPostgresDialect = vi.mocked(PostgresDialect);
    
    mockPoolConstructor.mockReturnValue(mockPool as any);
    mockKyselyConstructor.mockReturnValue(mockKysely as any);
    
    // Set up environment variable
    process.env.PG_CONNECTION_STRING = 'postgresql://test:test@localhost:5432/test';
    
    service = new DatabaseService();
  });

  describe('constructor', () => {
    it('should create instance successfully', () => {
      expect(service).toBeInstanceOf(DatabaseService);
    });

    it('should create Kysely instance with PostgresDialect', async () => {
      const { Kysely, PostgresDialect } = await import('kysely');
      const { Pool } = await import('pg');
      
      const mockPoolConstructor = vi.mocked(Pool);
      const mockKyselyConstructor = vi.mocked(Kysely);
      const mockPostgresDialect = vi.mocked(PostgresDialect);
      
      expect(mockPoolConstructor).toHaveBeenCalledWith({
        connectionString: 'postgresql://test:test@localhost:5432/test',
        max: 5,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 10000
      });
      expect(mockPostgresDialect).toHaveBeenCalled();
      expect(mockKyselyConstructor).toHaveBeenCalled();
    });

    it('should throw error when PG_CONNECTION_STRING is missing', () => {
      // Arrange
      delete process.env.PG_CONNECTION_STRING;

      // Act & Assert
      expect(() => new DatabaseService()).toThrow('PG_CONNECTION_STRING environment variable is required but not set or empty');
    });

    it('should throw error when PG_CONNECTION_STRING is empty', () => {
      // Arrange
      process.env.PG_CONNECTION_STRING = '';

      // Act & Assert
      expect(() => new DatabaseService()).toThrow('PG_CONNECTION_STRING environment variable is required but not set or empty');
    });

    it('should throw error when PG_CONNECTION_STRING is only whitespace', () => {
      // Arrange
      process.env.PG_CONNECTION_STRING = '   ';

      // Act & Assert
      expect(() => new DatabaseService()).toThrow('PG_CONNECTION_STRING environment variable is required but not set or empty');
    });
  });

  describe('healthCheck', () => {
    it('should execute query successfully', async () => {
      // Arrange
      mockKysely.execute.mockResolvedValue([]);

      // Act & Assert
      await expect(service.healthCheck()).resolves.toBeUndefined();
      expect(mockKysely.selectFrom).toHaveBeenCalledWith('core.incidents');
      expect(mockKysely.select).toHaveBeenCalledWith('id');
      expect(mockKysely.limit).toHaveBeenCalledWith(1);
      expect(mockKysely.execute).toHaveBeenCalled();
    });

    it('should throw error when query fails', async () => {
      // Arrange
      const error = new Error('Query failed');
      mockKysely.execute.mockRejectedValue(error);

      // Act & Assert
      await expect(service.healthCheck()).rejects.toThrow('Query failed');
    });

    it('should handle database connection issues', async () => {
      // Arrange
      mockKysely.execute.mockRejectedValue(new Error('Connection timeout'));

      // Act & Assert
      await expect(service.healthCheck()).rejects.toThrow('Connection timeout');
    });
  });

  describe('database operations', () => {
    it('should provide kysely instance for queries', () => {
      // The service should have the kysely instance available
      expect(service).toBeDefined();
    });
  });

  describe('close', () => {
    it('should close database connection successfully', async () => {
      // Arrange
      mockKysely.destroy.mockResolvedValue(undefined);

      // Act
      await service.close();

      // Assert
      expect(mockKysely.destroy).toHaveBeenCalled();
    });

    it('should handle close errors', async () => {
      // Arrange
      mockKysely.destroy.mockRejectedValue(new Error('Close failed'));

      // Act & Assert
      await expect(service.close()).rejects.toThrow('Close failed');
    });
  });
});