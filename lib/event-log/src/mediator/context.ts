import { buildEvent, type EventContext, type Event } from '../event';
import type { Ctx as CommonCtx } from '@intterra/mediator';

export interface EventLoggingContext {
  events: {
    ctx: EventContext;
    add<T extends Record<string, unknown> = Record<string, unknown>>(eventType: string, details: T): void;
    recordedEvents: ReadonlyArray<Event<Record<string, unknown>>>;
  };
}

export type Ctx = CommonCtx & EventLoggingContext;

export function createEventLoggingContext(ctx: EventContext): EventLoggingContext {
  const recordedEvents: Event<Record<string, unknown>>[] = [];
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
        recordedEvents.push(event as Event<Record<string, unknown>>);
      },
      get recordedEvents(): ReadonlyArray<Event<Record<string, unknown>>> {
        return recordedEvents;
      },
    },
  };
}
