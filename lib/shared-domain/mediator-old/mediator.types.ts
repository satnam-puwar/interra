import type { Principal } from '../../authz';
import pino from 'pino';

/**
 * Represents a use case with a unique key and a handler function.
 *
 * @template TContext - The type of the context passed to the handler.
 * @template TRequest - The type of the request parameter for the handler.
 * @template TResponse - The type of the response returned by the handler. Defaults to void.
 *
 * @property key - A unique string identifier for the use case.
 * @property handle - A function that processes the request within the given context and returns a response, either synchronously or asynchronously.
 */
export type UseCase<TContext, TRequest, TResponse = void> = {
  key: string;
  handle: (ctx: TContext, req: TRequest) => Promise<TResponse> | TResponse;
};

/**
 * Represents a middleware function for processing requests and responses in a mediator pattern.
 *
 * @template TContext - The type of the context object passed to the middleware.
 * @template TReq - The type of the request object.
 * @template TRes - The type of the response object.
 * @param ctx - The context for the current middleware execution.
 * @param req - The request to be processed by the middleware.
 * @param next - A function that invokes the next middleware in the chain and returns a promise of the response.
 * @returns A promise that resolves to the response after processing.
 */
export type Middleware<TContext> = <TReq, TRes>(
  ctx: TContext,
  req: TReq,
  next: () => Promise<TRes>,
) => Promise<TRes>;

/**
 * Represents a registry mapping string keys to asynchronous handler functions.
 * Each handler receives a context of type `TContext` and a request of unknown type,
 * returning a Promise that resolves to an unknown result.
 *
 * @template TContext - The type of the context passed to each handler function.
 */
export type Registry<TContext> = Map<string, (ctx: TContext, req: unknown) => Promise<unknown>>;

// TODO move these later
export interface IdentityContext {
  principal: Principal;
}

export interface LoggingContext {
  logger: {
    warn: (message: string, ...args: unknown[]) => void;
    info: (message: string, ...args: unknown[]) => void;
    error: (message: string, ...args: unknown[]) => void;
    trace: (message: string, ...args: unknown[]) => void;
  };
}

export type SettingsContext = {
  settings?: Record<string, unknown>;
};
export type Ctx = LoggingContext & IdentityContext & SettingsContext;

export function createLoggingContext(): LoggingContext {
  return {
    logger: {
      warn: (message: string, ...args: unknown[]) => console.warn(message, ...args),
      info: (message: string, ...args: unknown[]) => console.info(message, ...args),
      error: (message: string, ...args: unknown[]) => console.error(message, ...args),
      trace: (message: string, ...args: unknown[]) => console.trace(message, ...args),
    },
  };
}

export function createPinoLoggingContext(): LoggingContext {
  const logger = pino();
  return {
    logger: {
      warn: (message: string, ...args: unknown[]) => logger.warn({ args }, message),
      info: (message: string, ...args: unknown[]) => logger.info({ args }, message),
      error: (message: string, ...args: unknown[]) => logger.error({ args }, message),
      trace: (message: string, ...args: unknown[]) => logger.trace({ args }, message),
    },
  };
}
