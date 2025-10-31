import type { Middleware, UseCase } from './mediator.types';

/**
 * Mediator pattern implementation for managing use cases and middleware.
 *
 * @template TContext - The type of context passed to use cases and middleware.
 */
export class Mediator<TContext> {
  private readonly middleware: Middleware<TContext>[] = [];
  private readonly registry: Map<string, (ctx: TContext, req: unknown) => Promise<unknown>> =
    new Map();

  /**
   * Registers a use case handler with the mediator.
   *
   * @template TReq - The type of the request object for the use case.
   * @template TRes - The type of the response object for the use case.
   * @param uc - The use case to register.
   * @returns The mediator instance for chaining.
   */
  register<TReq, TRes = void>(uc: UseCase<TContext, TReq, TRes>): Mediator<TContext> {
    this.registry.set(uc.key, async (ctx, req) => uc.handle(ctx, req as TReq));
    return this;
  }

  /**
   * Adds a middleware to the mediator.
   *
   * @param mw - The middleware function to add.
   * @returns The mediator instance for chaining.
   */
  use(mw: Middleware<TContext>): Mediator<TContext> {
    this.middleware.push(mw);
    return this;
  }

  /**
   * Executes a registered use case, passing through all middleware.
   *
   * @template TReq - The type of the request object.
   * @template TRes - The type of the response object.
   * @param key - The key identifying the use case to execute.
   * @param ctx - The context object to pass to middleware and the use case.
   * @param req - The request object to pass to the use case.
   * @returns A promise resolving to the use case response.
   * @throws If no use case is registered for the given key.
   */
  async execute<TReq = void, TRes = void>(key: string, ctx: TContext, req?: TReq): Promise<TRes> {
    const handler = this.registry.get(key);
    if (!handler) throw new Error(`No use case registered for '${key}'`);

    // Compose middleware (last is the handler)
    let idx = -1;
    const dispatch = async (): Promise<TRes> => {
      idx++;
      if (idx < this.middleware.length) {
        const mw = this.middleware[idx];
        return mw<TReq, TRes>(ctx, req as TReq, dispatch);
      }
      return handler(ctx, req as unknown) as Promise<TRes>;
    };

    return await dispatch();
  }
}
