import { describe, it, expect, vi } from 'vitest';
import { makeGetReadyUseCase } from './get-ready.use-case';

describe('GetReadyUseCase', () => {
  it('returns ready=true when dbService.isHealthy returns true', async () => {
    const dbService = {
      isHealthy: async () => {
        await Promise.resolve();
        return true;
      },
    } as any;

    const useCase = makeGetReadyUseCase({ dbService });

    const ctx = { logger: { error: vi.fn() } } as any;

    const res = await useCase.handle(ctx, undefined);

    expect(res.ready).toBe(true);
    expect(res.checks).toEqual({ database: 'healthy' });
    expect((ctx.logger.error as any).mock.calls.length).toBe(0);
  });

  it('returns ready=false and logs error when dbService.isHealthy returns false', async () => {
    const dbService = {
      isHealthy: async () => {
        await Promise.resolve();
        return false;
      },
    } as any;

    const useCase = makeGetReadyUseCase({ dbService });

    const logger = { error: vi.fn() };
    const ctx = { logger } as any;

    const res = await useCase.handle(ctx, undefined);

    expect(res.ready).toBe(false);
    expect(res.checks).toEqual({ database: 'unhealthy' });
    expect(logger.error).toHaveBeenCalledWith('Database health check reported unhealthy');
  });

  it('returns ready=false and logs failure when dbService.isHealthy throws', async () => {
    const err = new Error('boom');
    const dbService = {
      isHealthy: async () => {
        await Promise.resolve();
        throw err;
      },
    } as any;

    const useCase = makeGetReadyUseCase({ dbService });

    const logger = { error: vi.fn() };
    const ctx = { logger } as any;

    const res = await useCase.handle(ctx, undefined);

    expect(res.ready).toBe(false);
    expect(res.checks).toEqual({ database: 'unhealthy' });
    expect(logger.error).toHaveBeenCalled();
    // ensure the error was passed to logger in second arg
    const [[firstArg, secondArg]] = (logger.error as any).mock.calls;
    expect(firstArg).toMatch(/Database health check failed/);
    expect(secondArg).toBeDefined();
    expect(secondArg.error).toBe(err);
  });
});
