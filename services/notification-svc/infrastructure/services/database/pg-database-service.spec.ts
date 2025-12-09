import type { NotificationDatabase } from '@infrastructure/database/database';
import { type Kysely } from 'kysely';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PgDatabaseService } from './pg-database-service';

// Mock the kysely module to intercept sql template tag
vi.mock('kysely', async () => {
  const actual = await vi.importActual('kysely');
  return {
    ...actual,
    sql: vi.fn(),
  };
});

describe('PgDatabaseService', () => {
  let service: PgDatabaseService;
  let mockDb: Kysely<NotificationDatabase>;
  let mockExecute: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    const { sql } = await import('kysely');

    mockExecute = vi.fn();

    // Mock sql template tag to return an object with execute method
    vi.mocked(sql).mockReturnValue({
      execute: mockExecute,
    } as any);

    mockDb = {
      destroy: vi.fn(),
    } as unknown as Kysely<NotificationDatabase>;

    service = new PgDatabaseService(mockDb);
  });

  describe('isHealthy', () => {
    it('should return true when database query succeeds', async () => {
      mockExecute.mockResolvedValue([{ schema_name: 'notification' }]);

      const result = await service.isHealthy();

      expect(result).toBe(true);
      expect(mockExecute).toHaveBeenCalledWith(mockDb);
    });

    it('should return false when database query fails', async () => {
      mockExecute.mockRejectedValue(new Error('Connection failed'));

      const result = await service.isHealthy();

      expect(result).toBe(false);
    });

    it('should return false when database query throws unexpected error', async () => {
      mockExecute.mockRejectedValue(new Error('Unexpected error'));

      const result = await service.isHealthy();

      expect(result).toBe(false);
    });
  });

  describe('close', () => {
    it('should close database connection successfully', async () => {
      vi.mocked(mockDb.destroy).mockResolvedValue(undefined);

      await expect(service.close()).resolves.toBeUndefined();
      expect(mockDb.destroy).toHaveBeenCalled();
    });

    it('should handle error when closing database connection fails', async () => {
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {
        // Mock implementation
      });
      const error = new Error('Failed to destroy connection');
      vi.mocked(mockDb.destroy).mockRejectedValue(error);

      await expect(service.close()).resolves.toBeUndefined();
      expect(consoleErrorSpy).toHaveBeenCalledWith('Failed to close database connection:', error);

      consoleErrorSpy.mockRestore();
    });

    it('should not throw error even if destroy fails', async () => {
      vi.mocked(mockDb.destroy).mockRejectedValue(new Error('Connection error'));
      vi.spyOn(console, 'error').mockImplementation(() => {
        // Mock implementation
      });

      await expect(service.close()).resolves.toBeUndefined();
    });
  });
});
