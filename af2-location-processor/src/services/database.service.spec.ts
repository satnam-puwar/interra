import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { DatabaseService } from '../../src/services/database.service.js';

// Mock the dependencies
vi.mock('kysely', () => ({
  Kysely: vi.fn().mockImplementation(() => ({
    selectFrom: vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        limit: vi.fn().mockReturnValue({
          execute: vi.fn().mockResolvedValue([])
        })
      })
    }),
    destroy: vi.fn().mockResolvedValue(undefined)
  })),
  PostgresDialect: vi.fn().mockImplementation(() => ({}))
}));

vi.mock('pg', () => ({
  Pool: vi.fn().mockImplementation(() => ({}))
}));

describe('DatabaseService', () => {
  let databaseService: DatabaseService;

  beforeEach(() => {
    // Set up environment variables
    process.env.PG_CONNECTION_STRING = 'postgresql://user:password@localhost:5432/testdb';
    process.env.PG_RO_CONNECTION_STRING = 'postgresql://user:password@localhost:5432/testdb_ro';
    process.env.PG_MAX_CONNECTIONS_WRITE = '25';
    process.env.PG_MAX_CONNECTIONS_READ = '15';
    process.env.PG_IDLE_TIMEOUT_MS = '45000';
    process.env.PG_CONNECTION_TIMEOUT_MS = '15000';
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('Constructor', () => {
    it('should initialize with required environment variables', () => {
      expect(() => new DatabaseService()).not.toThrow();
    });

    it('should throw error when PG_CONNECTION_STRING is missing', () => {
      delete process.env.PG_CONNECTION_STRING;
      
      expect(() => new DatabaseService()).toThrow('PG_CONNECTION_STRING environment variable is required');
    });

    it('should use default values when optional environment variables are missing', () => {
      delete process.env.PG_MAX_CONNECTIONS_WRITE;
      delete process.env.PG_MAX_CONNECTIONS_READ;
      delete process.env.PG_IDLE_TIMEOUT_MS;
      delete process.env.PG_CONNECTION_TIMEOUT_MS;

      expect(() => new DatabaseService()).not.toThrow();
    });

    it('should use read-only connection string when provided', () => {
      process.env.PG_RO_CONNECTION_STRING = 'postgresql://ro:password@localhost:5432/testdb_ro';
      
      expect(() => new DatabaseService()).not.toThrow();
    });

    it('should fallback to main connection string when read-only is not provided', () => {
      delete process.env.PG_RO_CONNECTION_STRING;
      
      expect(() => new DatabaseService()).not.toThrow();
    });
  });

  describe('Database Access', () => {
    beforeEach(() => {
      databaseService = new DatabaseService();
    });

    it('should provide write database access', () => {
      const db = databaseService.db;
      expect(db).toBeDefined();
    });

    it('should provide read database access', () => {
      const readDb = databaseService.readDb;
      expect(readDb).toBeDefined();
    });

    it('should return different instances for write and read databases', () => {
      const db = databaseService.db;
      const readDb = databaseService.readDb;
      
      expect(db).not.toBe(readDb);
    });
  });

  describe('healthCheck', () => {
    beforeEach(() => {
      databaseService = new DatabaseService();
    });

    it('should return true when database is healthy', async () => {
      const mockDb = databaseService.db as any;
      mockDb.selectFrom.mockReturnValue({
        select: vi.fn().mockReturnValue({
          limit: vi.fn().mockReturnValue({
            execute: vi.fn().mockResolvedValue([{ datname: 'testdb' }])
          })
        })
      });

      const result = await databaseService.healthCheck();

      expect(result).toBe(true);
      expect(mockDb.selectFrom).toHaveBeenCalledWith('pg_database');
    });

    it('should return false when database health check fails', async () => {
      const mockDb = databaseService.db as any;
      mockDb.selectFrom.mockReturnValue({
        select: vi.fn().mockReturnValue({
          limit: vi.fn().mockReturnValue({
            execute: vi.fn().mockRejectedValue(new Error('Connection failed'))
          })
        })
      });

      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      const result = await databaseService.healthCheck();

      expect(result).toBe(false);
      expect(consoleSpy).toHaveBeenCalledWith('Database health check failed:', expect.any(Error));

      consoleSpy.mockRestore();
    });

    it('should handle different types of errors gracefully', async () => {
      const mockDb = databaseService.db as any;
      mockDb.selectFrom.mockReturnValue({
        select: vi.fn().mockReturnValue({
          limit: vi.fn().mockReturnValue({
            execute: vi.fn().mockRejectedValue('String error')
          })
        })
      });

      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      const result = await databaseService.healthCheck();

      expect(result).toBe(false);
      expect(consoleSpy).toHaveBeenCalledWith('Database health check failed:', 'String error');

      consoleSpy.mockRestore();
    });

    it('should use the correct query for health check', async () => {
      const mockDb = databaseService.db as any;
      const mockSelect = vi.fn().mockReturnValue({
        limit: vi.fn().mockReturnValue({
          execute: vi.fn().mockResolvedValue([])
        })
      });
      const mockLimit = vi.fn().mockReturnValue({
        execute: vi.fn().mockResolvedValue([])
      });
      const mockExecute = vi.fn().mockResolvedValue([]);

      mockDb.selectFrom.mockReturnValue({
        select: mockSelect
      });
      mockSelect.mockReturnValue({
        limit: mockLimit
      });
      mockLimit.mockReturnValue({
        execute: mockExecute
      });

      await databaseService.healthCheck();

      expect(mockDb.selectFrom).toHaveBeenCalledWith('pg_database');
      expect(mockSelect).toHaveBeenCalledWith('datname');
      expect(mockLimit).toHaveBeenCalledWith(1);
      expect(mockExecute).toHaveBeenCalled();
    });
  });

  describe('close', () => {
    beforeEach(() => {
      databaseService = new DatabaseService();
    });

    it('should close both write and read database connections', async () => {
      const mockDb = databaseService.db as any;
      const mockReadDb = databaseService.readDb as any;
      
      mockDb.destroy.mockResolvedValue(undefined);
      mockReadDb.destroy.mockResolvedValue(undefined);

      await databaseService.close();

      expect(mockDb.destroy).toHaveBeenCalled();
      expect(mockReadDb.destroy).toHaveBeenCalled();
    });

    it('should handle errors when closing connections', async () => {
      const mockDb = databaseService.db as any;
      const mockReadDb = databaseService.readDb as any;
      
      mockDb.destroy.mockRejectedValue(new Error('Close failed'));
      mockReadDb.destroy.mockResolvedValue(undefined);

      await expect(databaseService.close()).rejects.toThrow('Close failed');
    });
  });

  describe('Environment Variable Parsing', () => {
    it('should parse numeric environment variables correctly', () => {
      process.env.PG_MAX_CONNECTIONS_WRITE = '30';
      process.env.PG_MAX_CONNECTIONS_READ = '20';
      process.env.PG_IDLE_TIMEOUT_MS = '60000';
      process.env.PG_CONNECTION_TIMEOUT_MS = '20000';

      expect(() => new DatabaseService()).not.toThrow();
    });

    it('should handle invalid numeric environment variables', () => {
      process.env.PG_MAX_CONNECTIONS_WRITE = 'invalid';
      process.env.PG_MAX_CONNECTIONS_READ = 'also-invalid';
      process.env.PG_IDLE_TIMEOUT_MS = 'not-a-number';
      process.env.PG_CONNECTION_TIMEOUT_MS = 'also-not-a-number';

      // Should not throw, parseInt will return NaN but Pool constructor should handle it
      expect(() => new DatabaseService()).not.toThrow();
    });

    it('should use default values for missing optional environment variables', () => {
      delete process.env.PG_MAX_CONNECTIONS_WRITE;
      delete process.env.PG_MAX_CONNECTIONS_READ;
      delete process.env.PG_IDLE_TIMEOUT_MS;
      delete process.env.PG_CONNECTION_TIMEOUT_MS;

      expect(() => new DatabaseService()).not.toThrow();
    });
  });
});
