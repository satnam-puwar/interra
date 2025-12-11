import type { IMessagePublisher } from '@intterra/message-bus';
import { buildEvent, type EventContext } from '../event-log';
import pino from 'pino';

/**
 * Options for publishing an event to the event log.
 *
 * @template TData - The shape of the event data, must be an object.
 * @property publisher - The event log publisher instance responsible for publishing the event.
 * @property ctx - The context in which the event is published.
 * @property eventType - The type or name of the event being published.
 * @property eventData - The data payload associated with the event.
 */
export interface PublisherOptions<TData extends Record<string, unknown>> {
  publisher: IMessagePublisher;
  ctx: EventContext;
  eventType: string;
  eventData: TData;
}

/**
 * Publishes a log event using the provided publisher.
 *
 * This function acts as a shim to allow older, non use-case based service methods
 * to publish events to the event log system.
 *
 *
 * @template TData - The type of the event data.
 * @param opts - Options for publishing the event, including context, event type, event data, and publisher.
 * @returns A promise that resolves when the event has been published.
 * @deprecated once all services have migrated to use-cases, this function will be removed.
 */
export async function publishLogEvent<TData extends Record<string, unknown>>(
  opts: PublisherOptions<TData>,
): Promise<void> {
  const { ctx, eventType, eventData, publisher } = opts;
  const logger = pino();

  const event = buildEvent<TData>(ctx, {
    eventType,
    eventData,
  });

  try {
    const result = await publisher.publish(event);

    if (result.success === false) {
      logger.error('Failed to log event', { eventType, error: result.error });
    }
  } catch (error) {
    logger.error('Failed to log event', { eventType, error });
  }
}
