import type { IStorageClient } from '@domain/interfaces';
import type { IDatabaseService } from '@src/domain/interfaces/database-service.interface';
import { buildMockedContext, createMockDatabaseService, createMockStorageClient } from '@src/tests/fixtures';
import type { MockedObject } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GetReadyUseCase } from './get-ready.use-case';
import { makeGetReadyUseCase } from './get-ready.use-case';

describe('GetReadyUseCase', () => {
  let useCase: GetReadyUseCase;
  let mockDbService: MockedObject<IDatabaseService>;
  let storageClient: MockedObject<IStorageClient>;

  beforeEach(() => {
    storageClient = createMockStorageClient();
    mockDbService = createMockDatabaseService();

    mockDbService.isHealthy = vi.fn().mockResolvedValue(true);
    storageClient.isHealthy = vi.fn().mockResolvedValue(true);

    useCase = makeGetReadyUseCase({
      dbService: mockDbService,
      storageClient,
    });
  });

  describe('handle', () => {
    it('should return ready true when all checks pass', async () => {
      const ctx = buildMockedContext();
      const result = await useCase.handle(ctx, undefined);

      expect(result.ready).toBe(true);
      expect(result.checks).toEqual({
        storage: 'healthy',
        database: 'healthy',
      });
      expect(mockDbService.isHealthy).toHaveBeenCalledWith();
    });

    it('should return ready false when database check fails', async () => {
      const ctx = buildMockedContext();

      // Mock database query to throw error
      mockDbService.isHealthy = vi.fn().mockResolvedValue(false);

      const result = await useCase.handle(ctx, undefined);

      expect(result.ready).toBe(false);
      expect(result.checks.database).toBe('unhealthy');
      expect(result.checks.storage).toBe('healthy');
    });

    it('should return ready false when storage check fails', async () => {
      const ctx = buildMockedContext();
      storageClient.isHealthy = vi.fn().mockResolvedValue(false);

      const result = await useCase.handle(ctx, undefined);

      expect(result.ready).toBe(false);
      expect(result.checks.database).toBe('healthy');
      expect(result.checks.storage).toBe('unhealthy');
      expect(storageClient.isHealthy).toHaveBeenCalled();
    });

    it('should return ready false when storage check throws error', async () => {
      const ctx = buildMockedContext();
      storageClient.isHealthy = vi.fn().mockRejectedValue(new Error('Storage unavailable'));

      const result = await useCase.handle(ctx, undefined);

      expect(result.ready).toBe(false);
      expect(result.checks.database).toBe('healthy');
      expect(result.checks.storage).toBe('unhealthy');
    });

    it('should return ready false when both database and storage checks fail', async () => {
      const ctx = buildMockedContext();

      // Mock database query to throw error
      mockDbService.isHealthy = vi.fn().mockResolvedValue(false);
      storageClient.isHealthy = vi.fn().mockResolvedValue(false);

      const result = await useCase.handle(ctx, undefined);

      expect(result.ready).toBe(false);
      expect(result.checks.database).toBe('unhealthy');
      expect(result.checks.storage).toBe('unhealthy');
    });

    it('should have correct use case key', () => {
      expect(useCase.key).toBe('health.getReady');
    });
  });
});
