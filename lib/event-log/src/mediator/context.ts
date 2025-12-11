import { buildEvent, type EventContext, type EventLog } from '../event-log';
import type { Ctx as CommonCtx } from '@intterra/mediator';

export interface EventLoggingContext {
  events: {
    ctx: EventContext;
    add<T extends Record<string, unknown> = Record<string, unknown>>(eventType: string, details: T): void;
    recordedEvents: ReadonlyArray<EventLog<Record<string, unknown>>>;
  };
}

export type Ctx = CommonCtx & EventLoggingContext;

export function createEventLoggingContext(ctx: EventContext): EventLoggingContext {
  const recordedEvents: EventLog<Record<string, unknown>>[] = [];
  return {
    events: {
      ctx,
      add<T extends Record<string, unknown> = Record<string, unknown>>(eventType: string, details: T): void {
        // build the event
        const event = buildEvent<T>(ctx, {
          eventType: eventType,
          eventData: details,
        });
        // put it into the recorded events
        recordedEvents.push(event);
      },
      get recordedEvents(): ReadonlyArray<EventLog<Record<string, unknown>>> {
        return recordedEvents;
      },
    },
  };
}
