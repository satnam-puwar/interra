import type { NotificationDatabase } from '@infrastructure/database/database';
import type { Kysely } from 'kysely';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PgDatabaseService } from './pg-database-service';

describe('PgDatabaseService', () => {
  let service: PgDatabaseService;
  let mockDb: Kysely<NotificationDatabase>;

  beforeEach(() => {
    mockDb = {
      selectFrom: vi.fn().mockReturnThis(),
      selectAll: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      execute: vi.fn(),
      destroy: vi.fn(),
    } as unknown as Kysely<NotificationDatabase>;

    service = new PgDatabaseService(mockDb);
  });

  describe('isHealthy', () => {
    it('should return true when database query succeeds', async () => {
      vi.mocked(mockDb.execute).mockResolvedValue([]);

      const result = await service.isHealthy();

      expect(result).toBe(true);
      expect(mockDb.selectFrom).toHaveBeenCalledWith('notification.notification_feed');
      expect(mockDb.selectAll).toHaveBeenCalled();
      expect(mockDb.limit).toHaveBeenCalledWith(1);
      expect(mockDb.execute).toHaveBeenCalled();
    });

    it('should return false when database query fails', async () => {
      vi.mocked(mockDb.execute).mockRejectedValue(new Error('Connection failed'));

      const result = await service.isHealthy();

      expect(result).toBe(false);
    });

    it('should return false when database query throws unexpected error', async () => {
      vi.mocked(mockDb.execute).mockRejectedValue(new Error('Unexpected error'));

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
