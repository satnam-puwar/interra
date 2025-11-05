import { describe, expect, it, vi } from 'vitest';
import { type EventContext } from '../../event-log';
import { UUID } from '../value-objects';
import { createEventLoggingContext, type Ctx } from './context';
import { createLoggingMiddleware, createTimingMiddleware } from './logging-middleware';
import { Mediator } from './mediator';
import type { KeyedUseCase } from './use-case';

describe('Logging Middleware', () => {
  const userId = new UUID();
  const tenantId = new UUID();
  const createMockCtx = (): Ctx => {
    const eventCtx: EventContext = {
      service: 'attachment-svc',
      userId: userId,
      tenantId: tenantId,
      occurredAt: new Date().toISOString(),
    };

    return {
      principal: {
        authenticated: true,
        userId: userId,
        tenantId: tenantId,
      },
      logger: {
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
        trace: vi.fn(),
      },
      resolvedTenantId: tenantId,
      ...createEventLoggingContext(eventCtx),
    };
  };

  const testUseCaseKey = 'test.execute' as const;
  type TestUseCaseKey = typeof testUseCaseKey;

  type TestRequest = { value: number };
  type TestResponse = { result: number };

  class TestUseCase implements KeyedUseCase<Ctx, TestUseCaseKey, TestRequest, TestResponse> {
    readonly key = testUseCaseKey;

    // eslint-disable-next-line @typescript-eslint/class-methods-use-this
    handle(_ctx: Ctx, req: TestRequest): TestResponse {
      return { result: req.value * 2 };
    }
  }

  type TestUseCaseMap = {
    [testUseCaseKey]: KeyedUseCase<Ctx, TestUseCaseKey, TestRequest, TestResponse>;
  };

  it('should log start and completion of use case execution', async () => {
    const ctx = createMockCtx();
    const useCase = new TestUseCase();

    const mediator = new Mediator<Ctx, TestUseCaseKey, TestUseCaseMap>({
      useCases: [useCase],
      middleware: [createLoggingMiddleware()],
    });

    const result = await mediator.execute(testUseCaseKey, ctx, { value: 5 });

    expect(result.result).toBe(10);
    expect(ctx.logger.info).toHaveBeenCalledWith(
      '[mediator] Starting',
      expect.objectContaining({
        key: 'test.execute',
        userId: expect.any(String),
        tenantId: expect.any(String),
      }),
    );
    expect(ctx.logger.info).toHaveBeenCalledWith(
      '[mediator] Completed',
      expect.objectContaining({
        key: 'test.execute',
        success: true,
        elapsedMs: expect.any(Number),
        userId: expect.any(String),
        tenantId: expect.any(String),
      }),
    );
  });

  it('should log errors when use case fails', async () => {
    const ctx = createMockCtx();

    class FailingUseCase implements KeyedUseCase<Ctx, TestUseCaseKey, TestRequest, TestResponse> {
      readonly key = testUseCaseKey;

      // eslint-disable-next-line @typescript-eslint/class-methods-use-this
      handle(_ctx: Ctx, _req: TestRequest): TestResponse {
        throw new Error('Test failure');
      }
    }

    const useCase = new FailingUseCase();

    const mediator = new Mediator<Ctx, TestUseCaseKey, TestUseCaseMap>({
      useCases: [useCase],
      middleware: [createLoggingMiddleware()],
    });

    await expect(mediator.execute(testUseCaseKey, ctx, { value: 5 })).rejects.toThrow(
      'Test failure',
    );

    expect(ctx.logger.error).toHaveBeenCalledWith(
      '[mediator] Failed',
      expect.objectContaining({
        key: 'test.execute',
        success: false,
        error: 'Test failure',
        elapsedMs: expect.any(Number),
        userId: expect.any(String),
        tenantId: expect.any(String),
      }),
    );
  });

  it('should only log timing with timing middleware', async () => {
    const ctx = createMockCtx();
    const useCase = new TestUseCase();

    const mediator = new Mediator<Ctx, TestUseCaseKey, TestUseCaseMap>({
      useCases: [useCase],
      middleware: [createTimingMiddleware()],
    });

    const result = await mediator.execute(testUseCaseKey, ctx, { value: 5 });

    expect(result.result).toBe(10);
    expect(ctx.logger.info).toHaveBeenCalledWith(
      '[mediator] Timing',
      expect.objectContaining({
        elapsedMs: expect.any(Number),
      }),
    );
    // Should not log start/completion messages
    expect(ctx.logger.info).toHaveBeenCalledTimes(1);
    expect(ctx.logger.warn).not.toHaveBeenCalled();
  });

  it('should warn when request exceeds slow threshold', async () => {
    const ctx = createMockCtx();

    class SlowUseCase implements KeyedUseCase<Ctx, TestUseCaseKey, TestRequest, TestResponse> {
      readonly key = testUseCaseKey;

      // eslint-disable-next-line @typescript-eslint/class-methods-use-this
      async handle(_ctx: Ctx, req: TestRequest): Promise<TestResponse> {
        // Simulate slow operation
        await new Promise(resolve => setTimeout(resolve, 100));
        return { result: req.value * 2 };
      }
    }

    const useCase = new SlowUseCase();

    const mediator = new Mediator<Ctx, TestUseCaseKey, TestUseCaseMap>({
      useCases: [useCase],
      middleware: [createTimingMiddleware({ slowRequestThresholdMs: 50 })],
    });

    const result = await mediator.execute(testUseCaseKey, ctx, { value: 5 });

    expect(result.result).toBe(10);
    expect(ctx.logger.warn).toHaveBeenCalledWith(
      '[mediator] Slow request detected',
      expect.objectContaining({
        elapsedMs: expect.any(Number),
        threshold: 50,
      }),
    );
    expect(ctx.logger.info).not.toHaveBeenCalled();
  });

  it('should use default threshold of 400ms', async () => {
    const ctx = createMockCtx();

    class FastUseCase implements KeyedUseCase<Ctx, TestUseCaseKey, TestRequest, TestResponse> {
      readonly key = testUseCaseKey;

      // eslint-disable-next-line @typescript-eslint/class-methods-use-this
      async handle(_ctx: Ctx, req: TestRequest): Promise<TestResponse> {
        // Fast operation (less than 400ms)
        await new Promise(resolve => setTimeout(resolve, 10));
        return { result: req.value * 2 };
      }
    }

    const useCase = new FastUseCase();

    const mediator = new Mediator<Ctx, TestUseCaseKey, TestUseCaseMap>({
      useCases: [useCase],
      middleware: [createTimingMiddleware()],
    });

    const result = await mediator.execute(testUseCaseKey, ctx, { value: 5 });

    expect(result.result).toBe(10);
    expect(ctx.logger.info).toHaveBeenCalledWith(
      '[mediator] Timing',
      expect.objectContaining({
        elapsedMs: expect.any(Number),
      }),
    );
    expect(ctx.logger.warn).not.toHaveBeenCalled();
  });
});
