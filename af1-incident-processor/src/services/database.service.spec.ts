import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DatabaseService } from './database.service';

// Create shared mock instances
const createMockPool = () => ({
  connect: vi.fn(),
  query: vi.fn(),
  end: vi.fn()
});

const createMockKysely = () => ({
  selectFrom: vi.fn().mockReturnThis(),
  selectNoFrom: vi.fn().mockReturnThis(),
  select: vi.fn().mockReturnThis(),
  selectAll: vi.fn().mockReturnThis(),
  insertInto: vi.fn().mockReturnThis(),
  values: vi.fn().mockReturnThis(),
  updateTable: vi.fn().mockReturnThis(),
  set: vi.fn().mockReturnThis(),
  deleteFrom: vi.fn().mockReturnThis(),
  where: vi.fn().mockReturnThis(),
  innerJoin: vi.fn().mockReturnThis(),
  leftJoin: vi.fn().mockReturnThis(),
  rightJoin: vi.fn().mockReturnThis(),
  fullJoin: vi.fn().mockReturnThis(),
  orderBy: vi.fn().mockReturnThis(),
  groupBy: vi.fn().mockReturnThis(),
  having: vi.fn().mockReturnThis(),
  limit: vi.fn().mockReturnThis(),
  offset: vi.fn().mockReturnThis(),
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
      expect(mockKysely.selectNoFrom).toHaveBeenCalledWith(expect.any(Function));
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
    it('should provide access to Kysely instance via db getter', () => {
      // Act
      const dbInstance = service.db;

      // Assert
      expect(dbInstance).toBeDefined();
      expect(dbInstance).toBe(mockKysely);
    });

    it('should return the same Kysely instance on multiple calls', () => {
      // Act
      const firstCall = service.db;
      const secondCall = service.db;

      // Assert
      expect(firstCall).toBe(secondCall);
      expect(firstCall).toBe(mockKysely);
    });

    it('should allow database queries through the db getter', async () => {
      // Arrange
      const mockQueryResult = [{ incident_id: 'test-123' }];
      mockKysely.execute.mockResolvedValue(mockQueryResult);

      // Act
      const result = await service.db
        .selectFrom('incidents')
        .selectAll()
        .execute();

      // Assert
      expect(result).toBe(mockQueryResult);
      expect(mockKysely.selectFrom).toHaveBeenCalledWith('incidents');
      expect(mockKysely.selectAll).toHaveBeenCalled();
      expect(mockKysely.execute).toHaveBeenCalled();
    });

    it('should allow insert operations through the db getter', async () => {
      // Arrange
      const mockInsertResult = [{ incident_id: 'new-123' }];
      mockKysely.execute.mockResolvedValue(mockInsertResult);

      // Act
      const result = await service.db
        .insertInto('incidents')
        .values({
          incidentId: 'new-123',
          tenantId: 'tenant-456',
          name: 'Test Incident',
          location: 'POINT(-74.006 40.7128)',
          radiusMeters: 1000,
          status: 'active',
          incidentCreationTimestamp: new Date(),
          createdAt: new Date(),
          updatedAt: new Date()
        })
        .execute();

      // Assert
      expect(result).toBe(mockInsertResult);
      expect(mockKysely.insertInto).toHaveBeenCalledWith('incidents');
      expect(mockKysely.values).toHaveBeenCalled();
      expect(mockKysely.execute).toHaveBeenCalled();
    });

    it('should allow update operations through the db getter', async () => {
      // Arrange
      const mockUpdateResult = [{ incident_id: 'update-123' }];
      mockKysely.execute.mockResolvedValue(mockUpdateResult);

      // Act
      const result = await service.db
        .updateTable('incidents')
        .set({ status: 'resolved' })
        .where('incidentId', '=', 'update-123')
        .execute();

      // Assert
      expect(result).toBe(mockUpdateResult);
      expect(mockKysely.updateTable).toHaveBeenCalledWith('incidents');
      expect(mockKysely.set).toHaveBeenCalledWith({ status: 'resolved' });
      expect(mockKysely.where).toHaveBeenCalledWith('incidentId', '=', 'update-123');
      expect(mockKysely.execute).toHaveBeenCalled();
    });

    it('should allow delete operations through the db getter', async () => {
      // Arrange
      const mockDeleteResult = [{ incident_id: 'delete-123' }];
      mockKysely.execute.mockResolvedValue(mockDeleteResult);

      // Act
      const result = await service.db
        .deleteFrom('incidents')
        .where('incidentId', '=', 'delete-123')
        .execute();

      // Assert
      expect(result).toBe(mockDeleteResult);
      expect(mockKysely.deleteFrom).toHaveBeenCalledWith('incidents');
      expect(mockKysely.where).toHaveBeenCalledWith('incidentId', '=', 'delete-123');
      expect(mockKysely.execute).toHaveBeenCalled();
    });

    it('should allow joins and complex queries through the db getter', async () => {
      // Arrange
      const mockJoinResult = [{ incident_id: 'join-123', loi_id: 'loi-456' }];
      mockKysely.execute.mockResolvedValue(mockJoinResult);

      // Act
      const result = await service.db
        .selectFrom('incidents')
        .innerJoin('reverse_geofence_index', 'incidents.incidentId', 'reverse_geofence_index.incidentId')
        .selectAll()
        .execute();

      // Assert
      expect(result).toBe(mockJoinResult);
      expect(mockKysely.selectFrom).toHaveBeenCalledWith('incidents');
      expect(mockKysely.innerJoin).toHaveBeenCalledWith(
        'reverse_geofence_index', 
        'incidents.incidentId', 
        'reverse_geofence_index.incidentId'
      );
      expect(mockKysely.selectAll).toHaveBeenCalled();
      expect(mockKysely.execute).toHaveBeenCalled();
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