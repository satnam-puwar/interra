import type { KeyedUseCase, Middleware } from '@intterra/mediator';
import type { Ctx } from './context';
import type { IEventLogPublisher } from '../publisher.interface';

export interface EventPublisherMiddlewareOptions {
  /**
   * Event log publisher instance for publishing events
   */
  publisher: IEventLogPublisher;

  /**
   * Whether to log errors when event publishing fails
   * @default true
   */
  logPublishErrors?: boolean;

  /**
   * Whether to throw errors when event publishing fails
   * If false, errors will be logged but the request will continue
   * @default false
   */
  throwOnPublishError?: boolean;
}

/**
 * Creates a middleware that publishes domain events recorded during the execution of a use case.
 *
 * This middleware intercepts the execution of a use case, and after the use case completes,
 * it publishes any recorded events using the provided `IEventLogPublisher`. If no events are recorded,
 * it logs that there are no events to publish. If publishing fails, it logs the error but does not
 * interrupt the main use case flow. If the use case itself fails, event publishing is skipped and the error is logged.
 *
 * @typeParam K - The key type representing the use case identifier.
 * @typeParam M - The mapping of use case keys to their corresponding `KeyedUseCase` implementations.
 * @param eventLogPublisher - The event log publisher responsible for publishing events in batch.
 * @returns A middleware function that handles event publishing after use case execution.
 */
export function createEventPublisherMiddleware<
  K extends string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  M extends { [P in K]: KeyedUseCase<Ctx, P, any, any> },
>(opts: EventPublisherMiddlewareOptions): Middleware<Ctx, K, M> {
  return async (ctx, key, _req, next) => {
    const { publisher, logPublishErrors, throwOnPublishError } = opts;
    const { principal, logger, events } = ctx;
    const useCase = key;

    const userId = principal.authenticated == true ? principal.userId.attributes.value : 'anonymous';
    const tenantId = principal.authenticated == true ? principal.tenantId.attributes.value : 'unknown-tenant';

    try {
      const result = await next();

      try {
        // after the use case has executed publish the recorded events
        const { recordedEvents } = events;
        if (recordedEvents.length === 0) {
          logger.trace('no events to publish', {
            useCase,
            userId,
            tenantId,
            success: true,
          });
          return result;
        }

        // publish the events in batch
        await publisher.publishBatch(recordedEvents);
      } catch (error) {
        if (logPublishErrors ?? true) {
          logger.error('failed to publish events', {
            useCase,
            userId,
            tenantId,
            success: false,
            error: error instanceof Error ? error.message : String(error),
          });
        }

        if (throwOnPublishError ?? true) {
          throw error;
        }
      }
      return result;
    } catch (error) {
      logger.error('event publish skipped due to error before use case completed', {
        useCase,
        userId,
        tenantId,
        success: false,
        error: error instanceof Error ? error.message : String(error),
      });

      throw error;
    }
  };
}
