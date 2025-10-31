import type { Principal } from '../../authz';
import pino from 'pino';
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

export type OptelContext = {
  traceId: string;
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
