import {
  Mediator,
  createLoggingMiddleware,
  createTimingMiddleware,
} from '@intterra/shared-domain/mediator';
import {
  runtimeUseCases,
  type UseCaseKey,
  type UseCaseMap,
  type Ctx,
  type Deps,
} from './features/use-cases';

/** Concrete mediator type for this service. */
export type AttachmentServiceMediator = Mediator<Ctx, UseCaseKey, UseCaseMap>;

/** Build and return the mediator instance for this service. */
export function buildMediator(deps: Deps): AttachmentServiceMediator {
  const useCases = runtimeUseCases(deps);
  return new Mediator<Ctx, UseCaseKey, UseCaseMap>({
    useCases,
    middleware: [createLoggingMiddleware(), createTimingMiddleware()],
  });
}

// (Optional) convenience re-exports
export type Execute = AttachmentServiceMediator['execute'];
