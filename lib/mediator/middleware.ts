// core/Middleware.ts
import type { KeyedUseCase, ReqOf, ResOf } from './use-case';

/**
 * Generic (polymorphic) middleware. For any Key in K, if the request is ReqOf<M[Key]>,
 * then `next()` resolves to ResOf<M[Key]> and the middleware must resolve to the same.
 */
export type Middleware<
  TContext,
  K extends string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  M extends { [P in K]: KeyedUseCase<TContext, P, any, any> },
> = <Key extends K>(
  ctx: TContext,
  key: Key,
  req: ReqOf<M[Key]>,
  next: () => Promise<ResOf<M[Key]>>,
) => Promise<ResOf<M[Key]>>;
