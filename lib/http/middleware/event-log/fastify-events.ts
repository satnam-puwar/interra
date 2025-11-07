import { ConfigurationError } from '@intterra/errors';
import type { EventContext, EventDetails } from '@intterra/event-log';
import { buildEvent } from '@intterra/event-log';
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import fp from 'fastify-plugin';
import type { EventStageConfig, FastifyEventsPluginOptions, RouteEventConfig } from './fastify-events.types';
import { extractEventContext } from './fastify-helpers';

declare module 'fastify' {
  interface FastifyRequest {
    eventPublishContext: EventContext;
  }
}

/**
 * Resolves event details from configuration
 */
async function resolveEventDetails<T extends Record<string, unknown>>(
  config: EventStageConfig<T>,
  request: FastifyRequest,
  reply?: FastifyReply,
  error?: Error,
): Promise<EventDetails<T>> {
  const details: EventDetails<T> = {
    eventType: config.eventType,
  };

  // Exit early if eventData is undefined
  if (config.eventData === undefined) {
    return details;
  }

  // Check if eventData is a function (callback) or a static value
  if (typeof config.eventData === 'function') {
    // Dynamic callback - invoke it to get the data
    const result = await config.eventData(request, reply, error);
    if (result !== undefined) {
      details.eventData = result;
    }
  } else {
    // Static value
    details.eventData = config.eventData;
  }

  return details;
}

/**
 * Publishes an event for a specific stage
 */
async function publishStageEvent(
  publisher: FastifyEventsPluginOptions['publisher'],
  config: EventStageConfig,
  context: EventContext,
  request: FastifyRequest,
  reply?: FastifyReply,
  error?: Error,
  logPublishErrors?: boolean,
  throwOnPublishError?: boolean,
): Promise<void> {
  try {
    // Resolve event details
    const details = await resolveEventDetails(config, request, reply, error);

    // Build and publish event
    const event = buildEvent(context, details);
    await publisher.publish(event);
  } catch (err) {
    const publishError = err instanceof Error ? err : new Error(String(err));

    if (logPublishErrors !== false) {
      request.log.error(
        {
          error: publishError,
          url: request.url,
          method: request.method,
        },
        'Failed to publish event',
      );
    }

    if (throwOnPublishError === true) {
      throw publishError;
    }
  }
}

/**
 * Fastify plugin for automatic event publishing based on route configuration
 *
 * This plugin allows routes to declare events that should be published at different
 * stages of request processing: attempt (onRequest), success (onResponse), or
 * failure (onError).
 *
 * The plugin decorates the FastifyRequest with `eventPublishContext` in the preHandler
 * hook, making it available in all route handlers for manual event publishing. The context
 * is extracted after authentication and tenant resolution middleware have run.
 *
 * @example
 * ```typescript
 * // Register the plugin
 * await fastify.register(fastifyEventsPlugin, {
 *   publisher: eventLogPublisher,
 *   serviceName: 'identity-svc',
 * });
 *
 * // Configure events on a route with static data
 * fastify.post('/users', {
 *   config: {
 *     events: {
 *       attempt: {
 *         eventType: 'user.create.attempt',
 *       },
 *       success: {
 *         eventType: 'user.create.success',
 *         eventData: { status: 'created' },
 *       },
 *     },
 *   },
 * }, handler);
 *
 * // Configure events with dynamic data using callbacks
 * fastify.post('/users', {
 *   config: {
 *     events: {
 *       attempt: {
 *         eventType: 'user.create.attempt',
 *       },
 *       success: {
 *         eventType: 'user.create.success',
 *         eventData: async (request, reply) => ({
 *           userId: reply.userId,
 *           status: 'created',
 *         }),
 *       },
 *       failure: {
 *         eventType: 'user.create.failure',
 *         eventData: async (request, reply, error) => ({
 *           error: error?.message,
 *         }),
 *       },
 *     },
 *   },
 * }, handler);
 *
 * // Access event context in handler for manual publishing
 * // The eventPublishContext is always available after preHandler
 * fastify.post('/users', async (request, reply) => {
 *   const user = await createUser(request.body);
 *
 *   // Use request.eventPublishContext for manual event publishing
 *   await eventLogPublisher.publish(
 *     buildEvent(request.eventPublishContext, {
 *       eventType: 'user.profile.created',
 *       eventData: { userId: user.id },
 *     })
 *   );
 *
 *   return reply.send({ user });
 * });
 * ```
 */
const fastifyEventsPlugin: FastifyPluginAsync<FastifyEventsPluginOptions> = async (fastify, options) => {
  // Validate required options
  if (typeof options.publisher === 'undefined') {
    throw new ConfigurationError('FastifyEventsPlugin requires a publisher instance');
  }

  if (!options.serviceName) {
    throw new ConfigurationError('FastifyEventsPlugin requires a serviceName');
  }

  // Extract and decorate request with event context in preHandler
  // This ensures it's available after authentication/tenant resolution middleware
  // and before route handlers execute
  fastify.addHook('preHandler', async (request, _reply) => {
    request.eventPublishContext = extractEventContext(request, options.serviceName);
  });

  // Hook for "attempt" stage - fires before route handler
  fastify.addHook('onRequest', async (request, reply) => {
    const eventConfig: RouteEventConfig | undefined = request.routeOptions.config.events;

    // Skip if no config or disabled
    if (!eventConfig || eventConfig.disabled === true || !eventConfig.attempt) {
      return;
    }

    // Publish attempt event if configured
    // Note: context will be extracted in preHandler, so for attempt events
    // we need to extract it here since preHandler hasn't run yet
    const context = extractEventContext(request, options.serviceName);
    await publishStageEvent(
      options.publisher,
      eventConfig.attempt,
      context,
      request,
      reply,
      undefined,
      options.logPublishErrors,
      options.throwOnPublishError,
    );
  });

  // Hook for "success" stage - fires after successful response
  fastify.addHook('onResponse', async (request, reply) => {
    const eventConfig: RouteEventConfig | undefined = request.routeOptions.config.events;

    // Skip if no config or disabled or no success config or non-successful response
    if (!eventConfig || eventConfig.disabled === true || !eventConfig.success || reply.statusCode >= 400) {
      return;
    }

    // Only publish success if the response was successful (2xx status or 3xx status)
    if (reply.statusCode >= 200 && reply.statusCode < 400) {
      const context = request.eventPublishContext;
      await publishStageEvent(
        options.publisher,
        eventConfig.success,
        context,
        request,
        reply,
        undefined,
        options.logPublishErrors,
        options.throwOnPublishError,
      );
    }
  });

  // Hook for "failure" stage - fires when an error occurs
  fastify.addHook('onError', async (request, reply, error) => {
    const eventConfig: RouteEventConfig | undefined = request.routeOptions.config.events;

    // Skip if no config, disabled, or no failure
    if (!eventConfig || eventConfig.disabled === true || !eventConfig.failure) {
      return;
    }

    // Publish failure event if configured
    const context = request.eventPublishContext;
    await publishStageEvent(
      options.publisher,
      eventConfig.failure,
      context,
      request,
      reply,
      error,
      options.logPublishErrors,
      options.throwOnPublishError,
    );
  });

  // Return a resolved promise to satisfy async requirement
  return await Promise.resolve();
};

/**
 * Export the plugin wrapped with fastify-plugin
 * This ensures the plugin doesn't create an encapsulation context
 */
export default fp(fastifyEventsPlugin, {
  fastify: '5.x',
  name: '@intterra/fastify-events',
});
