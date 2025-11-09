import type { Ctx } from './context';
import type { Middleware } from './middleware';
import type { KeyedUseCase } from './use-case';

/**
 * Logging middleware that logs use case execution details.
 * Logs the start and end of each use case execution with timing information.
 *
 * @example
 * ```typescript
 * const mediator = new Mediator({
 *   useCases: [myUseCase],
 *   middleware: [createLoggingMiddleware()],
 * });
 * ```
 */
export function createLoggingMiddleware<
  C extends Ctx,
  K extends string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  M extends { [P in K]: KeyedUseCase<C, P, any, any> },
>(): Middleware<C, K, M> {
  return async (ctx, key, _req, next) => {
    const started = Date.now();
    const { principal, logger } = ctx;
    const useCase = key;

    const userId = principal.authenticated == true ? principal.userId.attributes.value : 'anonymous';
    const tenantId = principal.authenticated == true ? principal.tenantId.attributes.value : 'unknown-tenant';

    logger.info('[mediator] Starting', { useCase, userId, tenantId });

    try {
      const result = await next();
      const elapsedMs = Date.now() - started;

      logger.info('[mediator] Completed', {
        useCase,
        userId,
        tenantId,
        elapsedMs,
        success: true,
      });

      return result;
    } catch (error) {
      const elapsedMs = Date.now() - started;

      logger.error('[mediator] Failed', {
        useCase,
        userId,
        tenantId,
        elapsedMs,
        success: false,
        error: error instanceof Error ? error.message : String(error),
      });

      throw error;
    }
  };
}

/**
 * Timing-only middleware (lighter weight than full logging).
 * Only logs execution time, not start/end events.
 * Optionally warns when requests exceed a threshold.
 *
 * @param opts - Configuration options
 * @param opts.slowRequestThresholdMs - Threshold in milliseconds for slow request warning (default: 400)
 *
 * @example
 * ```typescript
 * const mediator = new Mediator({
 *   useCases: [myUseCase],
 *   middleware: [createTimingMiddleware()],
 * });
 *
 * // With custom threshold
 * const mediator = new Mediator({
 *   useCases: [myUseCase],
 *   middleware: [createTimingMiddleware({ slowRequestThresholdMs: 1000 })],
 * });
 * ```
 */
export function createTimingMiddleware<
  C extends Ctx,
  K extends string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  M extends { [P in K]: KeyedUseCase<C, P, any, any> },
>(opts: { slowRequestThresholdMs: number } = { slowRequestThresholdMs: 400 }): Middleware<C, K, M> {
  return async (ctx, key, _req, next) => {
    const useCase = key;
    const started = Date.now();
    const result = await next();
    const elapsedMs = Date.now() - started;
    const { principal, logger } = ctx;

    const userId = principal.authenticated == true ? principal.userId.attributes.value : 'anonymous';
    const tenantId = principal.authenticated == true ? principal.tenantId.attributes.value : 'unknown-tenant';

    const { slowRequestThresholdMs } = opts;

    if (elapsedMs > slowRequestThresholdMs) {
      logger.warn('[mediator] Slow request detected', {
        useCase,
        userId,
        tenantId,
        elapsedMs,
        threshold: slowRequestThresholdMs,
      });
    } else {
      logger.info('[mediator] Timing', { userId, tenantId, elapsedMs, useCase });
    }

    return result;
  };
}
