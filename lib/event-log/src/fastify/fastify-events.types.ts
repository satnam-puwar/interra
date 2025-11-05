import type { FastifyRequest, FastifyReply } from 'fastify';
import type { IEventLogPublisher } from '../publisher.interface';

/**
 * Event stage types for documenting when events should be published
 */
export type EventStage = 'attempt' | 'success' | 'failure';

/**
 * Callback function for building event data dynamically
 */
export type EventDataCallback<T extends Record<string, unknown> = Record<string, unknown>> = (
  request: FastifyRequest,
  reply?: FastifyReply,
  error?: Error,
) => T | undefined | Promise<T | undefined>;

/**
 * Event configuration for a specific stage
 * Supports both static event data and dynamic callbacks
 */
export interface EventStageConfig<T extends Record<string, unknown> = Record<string, unknown>> {
  /**
   * Event type identifier (e.g., 'user.login', 'incident.created')
   */
  eventType: string;

  /**
   * Event data - can be a static value or a callback function that receives the request context
   * @param request - Fastify request object (when used as callback)
   * @param reply - Fastify reply object (available for success/failure stages, when used as callback)
   * @param error - Error object (only available for failure stage, when used as callback)
   */
  eventData?: T | EventDataCallback<T>;
}

/**
 * Route-level event configuration
 */
export interface RouteEventConfig {
  /**
   * Event configuration for when the route handler is attempted (onRequest)
   */
  attempt?: EventStageConfig;

  /**
   * Event configuration for when the route handler succeeds (onResponse)
   */
  success?: EventStageConfig;

  /**
   * Event configuration for when the route handler fails (onError)
   */
  failure?: EventStageConfig;

  /**
   * Whether to disable event publishing for this route
   * @default false
   */
  disabled?: boolean;
}

/**
 * Options for configuring the Fastify event publishing plugin
 */
export interface FastifyEventsPluginOptions {
  /**
   * Event log publisher instance for publishing events
   */
  publisher: IEventLogPublisher;

  /**
   * Service name to use for all events (e.g., 'identity-svc', 'incident-svc')
   */
  serviceName: string;

  /**
   * Whether to log errors when event publishing fails
   * @default true
   */
  logPublishErrors?: boolean;

  /**
   * Whether to throw errors when event publishing fails
   * If false, errors will be logged but the request will continue
   * @default false
   */
  throwOnPublishError?: boolean;
}

// Extend Fastify types to include event configuration
declare module 'fastify' {
  interface FastifyContextConfig {
    /**
     * Event publishing configuration for this route
     */
    events?: RouteEventConfig;
  }
}
