import type { AttachmentDatabase } from '@infrastructure/database/database';
import type { Kysely } from 'kysely';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PgDatabaseService } from './pg-database-service';

describe('PgDatabaseService', () => {
  let service: PgDatabaseService;
  let mockDb: {
    selectFrom: ReturnType<typeof vi.fn>;
    selectAll: ReturnType<typeof vi.fn>;
    limit: ReturnType<typeof vi.fn>;
    execute: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    // Mock Kysely database with method chaining
    mockDb = {
      selectFrom: vi.fn().mockReturnThis(),
      selectAll: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      execute: vi.fn(),
      destroy: vi.fn(),
    };

    service = new PgDatabaseService(mockDb as unknown as Kysely<AttachmentDatabase>);
  });

  describe('isHealthy', () => {
    it('returns true when database query succeeds', async () => {
      mockDb.execute.mockResolvedValue([]);

      const result = await service.isHealthy();

      expect(result).toBe(true);
      expect(mockDb.selectFrom).toHaveBeenCalledWith('attachment.attachments');
      expect(mockDb.selectAll).toHaveBeenCalled();
      expect(mockDb.limit).toHaveBeenCalledWith(1);
      expect(mockDb.execute).toHaveBeenCalled();
    });

    it('returns false when database query fails with error', async () => {
      mockDb.execute.mockRejectedValue(new Error('Connection failed'));

      const result = await service.isHealthy();

      expect(result).toBe(false);
      expect(mockDb.selectFrom).toHaveBeenCalledWith('attachment.attachments');
      expect(mockDb.selectAll).toHaveBeenCalled();
      expect(mockDb.limit).toHaveBeenCalledWith(1);
      expect(mockDb.execute).toHaveBeenCalled();
    });

    it('returns false when database query fails with network error', async () => {
      mockDb.execute.mockRejectedValue(new Error('ECONNREFUSED'));

      const result = await service.isHealthy();

      expect(result).toBe(false);
    });

    it('returns false when database query times out', async () => {
      mockDb.execute.mockRejectedValue(new Error('Query timeout'));

      const result = await service.isHealthy();

      expect(result).toBe(false);
    });

    it('performs complete query chain correctly', async () => {
      const selectFromSpy = vi.fn().mockReturnThis();
      const selectAllSpy = vi.fn().mockReturnThis();
      const limitSpy = vi.fn().mockReturnThis();
      const executeSpy = vi.fn().mockResolvedValue([]);

      const customMockDb = {
        selectFrom: selectFromSpy,
        selectAll: selectAllSpy,
        limit: limitSpy,
        execute: executeSpy,
      };

      service = new PgDatabaseService(customMockDb as unknown as Kysely<AttachmentDatabase>);

      await service.isHealthy();

      expect(selectFromSpy).toHaveBeenCalledWith('attachment.attachments');
      expect(selectAllSpy).toHaveBeenCalledTimes(1);
      expect(limitSpy).toHaveBeenCalledWith(1);
      expect(executeSpy).toHaveBeenCalledTimes(1);
    });

    it('does not throw when database query fails', async () => {
      mockDb.execute.mockRejectedValue(new Error('Database error'));

      await expect(service.isHealthy()).resolves.not.toThrow();
    });
  });

  describe('close', () => {
    it('calls destroy on the database connection', async () => {
      mockDb.destroy.mockResolvedValue(undefined);

      await service.close();

      expect(mockDb.destroy).toHaveBeenCalledTimes(1);
    });

    it('does not throw when database destroy succeeds', async () => {
      mockDb.destroy.mockResolvedValue(undefined);

      await expect(service.close()).resolves.not.toThrow();
    });

    it('does not throw when database destroy fails', async () => {
      mockDb.destroy.mockRejectedValue(new Error('Failed to close connection'));

      await expect(service.close()).resolves.not.toThrow();
    });

    it('handles network errors gracefully during close', async () => {
      mockDb.destroy.mockRejectedValue(new Error('ECONNRESET'));

      await service.close();

      expect(mockDb.destroy).toHaveBeenCalledTimes(1);
    });

    it('handles timeout errors gracefully during close', async () => {
      mockDb.destroy.mockRejectedValue(new Error('Connection timeout'));

      await service.close();

      expect(mockDb.destroy).toHaveBeenCalledTimes(1);
    });
  });
});
