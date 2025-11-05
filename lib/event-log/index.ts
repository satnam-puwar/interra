// Configuration
export {
  type EventLogClientConfig,
  type EventLogClientEnvironmentVariables,
  type ServiceBusConfiguration,
  type RetryConfiguration,
  type BatchConfiguration,
  loadEventLogClientConfig,
  getEventLogClientConfig,
  resetEventLogClientConfig,
} from './src/config';

// Event types
export {
  type Event,
  type EventContext,
  type EventDetails,
  EventBuilder,
  createEvent,
  buildEvent,
} from './src/event';

// Publisher interface and implementations
export { type IEventLogPublisher, type PublishResult } from './src/publisher.interface';
export {
  ServiceBusEventLogPublisher,
  type ServiceBusPublisherConfig,
} from './src/service-bus-publisher';
export { MockEventLogPublisher } from './src/mock-publisher';

// Factory
export { createEventLogPublisher } from './src/factory';

// Fastify integration
export { extractEventContext } from './src/fastify/fastify-helpers';
export { default as fastifyEventsPlugin } from './src/fastify/fastify-events';
export type {
  FastifyEventsPluginOptions,
  RouteEventConfig,
  EventStageConfig,
  EventDataCallback,
  EventStage,
} from './src/fastify/fastify-events.types';

// Utils
export { publishLogEvent as logEvent } from './src/utils/publish-event';
