import type { CadDatabase } from '@infrastructure/database/database';
import { sql, type Kysely } from 'kysely';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PgDatabaseService } from './pg-database-service';

// Mock the kysely sql template tag
vi.mock('kysely', async () => {
  const actual = await vi.importActual('kysely');
  return {
    ...actual,
    sql: vi.fn(),
  };
});

describe('PgDatabaseService', () => {
  let service: PgDatabaseService;
  let mockDb: Kysely<CadDatabase>;
  let mockExecute: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();

    mockExecute = vi.fn().mockResolvedValue(undefined);

    // Mock sql template tag to return an object with execute method
    vi.mocked(sql).mockReturnValue({
      execute: mockExecute,
    } as any);

    mockDb = {
      destroy: vi.fn(),
    } as unknown as Kysely<CadDatabase>;

    service = new PgDatabaseService(mockDb);
  });

  describe('isHealthy', () => {
    it('returns true when database query succeeds', async () => {
      mockExecute.mockResolvedValue([]);

      const result = await service.isHealthy();

      expect(result).toBe(true);
      expect(sql).toHaveBeenCalledWith(['SELECT 1']);
      expect(mockExecute).toHaveBeenCalledWith(mockDb);
    });

    it('returns false when database query fails with error', async () => {
      mockExecute.mockRejectedValue(new Error('Connection failed'));

      const result = await service.isHealthy();

      expect(result).toBe(false);
      expect(sql).toHaveBeenCalledWith(['SELECT 1']);
      expect(mockExecute).toHaveBeenCalledWith(mockDb);
    });

    it('returns false when database query fails with network error', async () => {
      mockExecute.mockRejectedValue(new Error('ECONNREFUSED'));

      const result = await service.isHealthy();

      expect(result).toBe(false);
    });

    it('returns false when database query times out', async () => {
      mockExecute.mockRejectedValue(new Error('Query timeout'));

      const result = await service.isHealthy();

      expect(result).toBe(false);
    });

    it('performs SQL query correctly', async () => {
      mockExecute.mockResolvedValue([]);

      await service.isHealthy();

      expect(sql).toHaveBeenCalledWith(['SELECT 1']);
      expect(mockExecute).toHaveBeenCalledTimes(1);
      expect(mockExecute).toHaveBeenCalledWith(mockDb);
    });

    it('does not throw when database query fails', async () => {
      mockExecute.mockRejectedValue(new Error('Database error'));

      await expect(service.isHealthy()).resolves.not.toThrow();
    });
  });

  describe('close', () => {
    it('calls destroy on the database connection', async () => {
      vi.mocked(mockDb.destroy).mockResolvedValue(undefined);

      await service.close();

      expect(mockDb.destroy).toHaveBeenCalledTimes(1);
    });

    it('does not throw when database destroy succeeds', async () => {
      vi.mocked(mockDb.destroy).mockResolvedValue(undefined);

      await expect(service.close()).resolves.not.toThrow();
    });

    it('does not throw when database destroy fails', async () => {
      vi.mocked(mockDb.destroy).mockRejectedValue(new Error('Failed to close connection'));

      await expect(service.close()).resolves.not.toThrow();
    });

    it('handles network errors gracefully during close', async () => {
      vi.mocked(mockDb.destroy).mockRejectedValue(new Error('ECONNRESET'));

      await service.close();

      expect(mockDb.destroy).toHaveBeenCalledTimes(1);
    });

    it('handles timeout errors gracefully during close', async () => {
      vi.mocked(mockDb.destroy).mockRejectedValue(new Error('Connection timeout'));

      await service.close();

      expect(mockDb.destroy).toHaveBeenCalledTimes(1);
    });
  });
});
