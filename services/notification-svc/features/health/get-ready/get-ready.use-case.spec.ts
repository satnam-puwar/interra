import type { IDatabaseService } from '@src/domain/interfaces/database-service.interface';
import { buildMockedContext, createMockDatabaseService } from '@src/tests/fixtures';
import type { MockedObject } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GetReadyUseCase } from './get-ready.use-case';
import { makeGetReadyUseCase } from './get-ready.use-case';

describe('GetReadyUseCase', () => {
  let useCase: GetReadyUseCase;
  let mockDbService: MockedObject<IDatabaseService>;

  beforeEach(() => {
    mockDbService = createMockDatabaseService();
    mockDbService.isHealthy = vi.fn().mockResolvedValue(true);

    useCase = makeGetReadyUseCase({
      dbService: mockDbService,
    });
  });

  describe('handle', () => {
    it('should return ready true when all checks pass', async () => {
      const ctx = buildMockedContext();
      const result = await useCase.handle(ctx, undefined);

      expect(result.ready).toBe(true);
      expect(result.checks).toEqual({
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
    });

    it('should return ready false when database check throws error', async () => {
      const ctx = buildMockedContext();
      mockDbService.isHealthy = vi.fn().mockRejectedValue(new Error('Database unavailable'));

      const result = await useCase.handle(ctx, undefined);

      expect(result.ready).toBe(false);
      expect(result.checks.database).toBe('unhealthy');
    });

    it('should log error when database check fails', async () => {
      const ctx = buildMockedContext();
      const loggerErrorSpy = vi.spyOn(ctx.logger, 'error');

      mockDbService.isHealthy = vi.fn().mockResolvedValue(false);

      await useCase.handle(ctx, undefined);

      expect(loggerErrorSpy).toHaveBeenCalledWith('Database health check reported unhealthy');
    });

    it('should log error when database check throws exception', async () => {
      const ctx = buildMockedContext();
      const loggerErrorSpy = vi.spyOn(ctx.logger, 'error');
      const error = new Error('Database unavailable');

      mockDbService.isHealthy = vi.fn().mockRejectedValue(error);

      await useCase.handle(ctx, undefined);

      expect(loggerErrorSpy).toHaveBeenCalledWith('Database health check failed', { error });
    });

    it('should have correct use case key', () => {
      expect(useCase.key).toBe('health.getReady');
    });
  });
});
