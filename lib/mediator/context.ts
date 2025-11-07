import type { Principal } from '@intterra/authz';
import pino from 'pino';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface IdentityContext {
  principal: Principal;
}

export interface ResolvedTenantContext {
  resolvedTenantId: UUID;
}

export interface LoggingContext {
  logger: {
    warn: (message: string, ...args: unknown[]) => void;
    info: (message: string, ...args: unknown[]) => void;
    error: (message: string, ...args: unknown[]) => void;
    trace: (message: string, ...args: unknown[]) => void;
  };
}

export type Ctx = LoggingContext & IdentityContext & ResolvedTenantContext;

export function createConsoleLoggingContext(): LoggingContext {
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
