export type Handler<TContext, TRequest, TResponse> = (
  ctx: TContext,
  req: TRequest,
) => Promise<TResponse> | TResponse;

export interface UseCase<TContext, TRequest = void, TResponse = void> {
  key: string;
  handle: Handler<TContext, TRequest, TResponse>;
}

export type KeyedUseCase<TContext, Key extends string, TRequest = void, TResponse = void> = UseCase<
  TContext,
  TRequest,
  TResponse
> & { key: Key };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ReqOf<T> = T extends UseCase<any, infer R, any> ? R : never;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ResOf<T> = T extends UseCase<any, any, infer R> ? Awaited<R> : never;
