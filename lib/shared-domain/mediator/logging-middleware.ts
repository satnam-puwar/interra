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
 *   middleware: [createLoggingMiddleware('my-use-case')],
 * });
 * ```
 */
export function createLoggingMiddleware<
  K extends string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  M extends { [P in K]: KeyedUseCase<Ctx, P, any, any> },
>(useCaseKey?: string): Middleware<Ctx, K, M> {
  return async (ctx, _req, next) => {
    const started = Date.now();
    const key = useCaseKey ?? 'use-case';
    const { principal, logger } = ctx;

    const userId =
      principal.authenticated == true ? principal.userId.attributes.value : 'anonymous';
    const tenantId =
      principal.authenticated == true ? principal.tenantId.attributes.value : 'unknown-tenant';

    logger.info('[mediator] Starting', { key, userId, tenantId });

    try {
      const result = await next();
      const elapsedMs = Date.now() - started;

      logger.info('[mediator] Completed', {
        key,
        userId,
        tenantId,
        elapsedMs,
        success: true,
      });

      return result;
    } catch (error) {
      const elapsedMs = Date.now() - started;

      logger.error('[mediator] Failed', {
        key,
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
  K extends string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  M extends { [P in K]: KeyedUseCase<Ctx, P, any, any> },
>(
  opts: { slowRequestThresholdMs: number } = { slowRequestThresholdMs: 400 },
): Middleware<Ctx, K, M> {
  return async (ctx, _req, next) => {
    const started = Date.now();
    const result = await next();
    const elapsedMs = Date.now() - started;
    const { principal, logger } = ctx;

    const userId =
      principal.authenticated == true ? principal.userId.attributes.value : 'anonymous';
    const tenantId =
      principal.authenticated == true ? principal.tenantId.attributes.value : 'unknown-tenant';

    const { slowRequestThresholdMs } = opts;

    if (elapsedMs > slowRequestThresholdMs) {
      logger.warn('[mediator] Slow request detected', {
        userId,
        tenantId,
        elapsedMs,
        threshold: slowRequestThresholdMs,
      });
    } else {
      logger.info('[mediator] Timing', { userId, tenantId, elapsedMs });
    }

    return result;
  };
}
