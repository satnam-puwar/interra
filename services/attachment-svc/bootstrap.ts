import { Mediator, type Middleware } from '@intterra/shared-domain/mediator';
import {
  runtimeUseCases,
  type UseCaseKey,
  type UseCaseMap,
  type Ctx,
  type Deps,
} from './features/use-cases';

/** Optional example middleware (timing only). */
const timingMiddleware: Middleware<Ctx, UseCaseKey, UseCaseMap> = async (ctx, _req, next) => {
  const started = Date.now();
  const result = await next();
  const elapsedMs = Date.now() - started;
  const { logger } = ctx;

  logger.info('[mediator]', { elapsedMs });

  return result;
};

/** Concrete mediator type for this service. */
export type ServiceMediator = Mediator<Ctx, UseCaseKey, UseCaseMap>;

/** Build and return the mediator instance for this service. */
export function buildMediator(deps: Deps): ServiceMediator {
  const useCases = runtimeUseCases(deps);
  return new Mediator<Ctx, UseCaseKey, UseCaseMap>({
    useCases,
    middleware: [timingMiddleware],
  });
}

// (Optional) convenience re-exports
export type Execute = ServiceMediator['execute'];
