// core/define-use-case.ts
import type { KeyedUseCase, Handler } from './use-case';

/**
 * Defines a use case by associating a unique key with a handler function.
 *
 * @template TContext - The context type passed to the handler.
 * @template D - The dependencies type required to build the handler.
 * @template K - The string key type identifying the use case.
 * @template TReq - The request type handled by the use case (defaults to void).
 * @template TRes - The response type returned by the use case (defaults to void).
 *
 * @param key - A unique string key identifying the use case.
 * @param build - A function that takes dependencies and returns a handler function.
 * @returns A function that, given dependencies, returns a keyed use case object containing the key and handler.
 */
export function defineUseCase<TContext, D, K extends string, TReq = void, TRes = void>(
  key: K,
  build: (deps: D) => Handler<TContext, TReq, TRes>,
) {
  return (deps: D): KeyedUseCase<TContext, K, TReq, TRes> => ({
    key,
    handle: build(deps),
  });
}
