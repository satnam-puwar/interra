import type { Principal } from '../../authz';
import { type EventContext, type Event, buildEvent } from '../../event-log';
import pino from 'pino';
import type { UUID } from '../value-objects';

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

export interface EventLoggingContext {
  events: {
    ctx: EventContext;
    add<T extends Record<string, unknown> = Record<string, unknown>>(
      eventType: string,
      details: T,
    ): void;
    recordedEvents: ReadonlyArray<Event<Record<string, unknown>>>;
  };
}

export type Ctx = LoggingContext & IdentityContext & ResolvedTenantContext & EventLoggingContext;

export function createEventLoggingContext(ctx: EventContext): EventLoggingContext {
  const recordedEvents: Event<Record<string, unknown>>[] = [];
  return {
    events: {
      ctx,
      add<T extends Record<string, unknown> = Record<string, unknown>>(
        eventType: string,
        details: T,
      ): void {
        // build the event
        const event = buildEvent<T>(ctx, {
          eventType: eventType,
          eventData: details,
        });
        // put it into the recorded events
        recordedEvents.push(event as Event<Record<string, unknown>>);
      },
      get recordedEvents(): ReadonlyArray<Event<Record<string, unknown>>> {
        return recordedEvents;
      },
    },
  };
}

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
