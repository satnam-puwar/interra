/**
 * Fastify integration helpers for extracting event context from requests.
 * These utilities make it easy to publish events from Fastify route handlers.
 */

import type { Ctx, EventContext as EventPublishContext } from '@intterra/event-log';
import { createEventLoggingContext } from '@intterra/event-log';
import { type IdentityContext, type LoggingContext } from '@intterra/mediator';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { FastifyRequest } from 'fastify';

// System UUID constant for system-generated events
// Using a well-known UUID (all zeros) for system operations
const SYSTEM_UUID = new UUID('00000000-0000-0000-0000-000000000000');

/**
 * Extract event context from a Fastify request.
 * Assumes the request has been augmented with authentication middleware
 * that adds `principal` and `resolvedTenantId` properties.
 *
 * @param request - Fastify request object
 * @param serviceName - Name of the service (e.g., 'identity-svc', 'incident-svc')
 * @returns EventContext object ready to use with buildEvent()
 *
 * @example
 * ```typescript
 * fastify.post('/login', async (request, reply) => {
 *   const context = extractEventPublishContext(request, 'identity-svc');
 *
 *   // ... perform login logic ...
 *
 *   const event = buildEvent(context, {
 *     eventType: 'user.login',
 *     eventData: { method: 'password', successful: true },
 *   });
 *
 *   await publisher.publish(event);
 * });
 * ```
 */
export function extractEventPublishContext(
  request: FastifyRequest & {
    principal?: { userId: UUID };
    resolvedTenantId?: UUID;
    session?: { id: string };
  },
  serviceName: string,
): EventPublishContext {
  const context: EventPublishContext = {
    userId: request.principal?.userId ?? SYSTEM_UUID,
    tenantId: request.resolvedTenantId ?? SYSTEM_UUID,
    service: serviceName,
    ipAddress: request.ip,
  };

  const correlationId = request.headers['x-correlation-id'] as string | undefined;
  const userAgent = request.headers['user-agent'];

  if (correlationId !== undefined) {
    context.correlationId = correlationId;
  }
  if (request.session?.id !== undefined) {
    context.sessionId = request.session.id;
  }
  if (userAgent !== undefined) {
    context.userAgent = userAgent;
  }

  return context;
}

/**
 * Extracts a Ctx from a Fastify request.
 *
 * This function creates a context object suitable for use with the mediator pattern,
 * combining the principal from the fastify-authz plugin and the Pino logger from Fastify.
 *
 * Requirements:
 * - The fastify-authz plugin must be registered to populate `request.principal`
 * - Fastify must have Pino logger enabled (default in Fastify)
 *
 * Usage:
 * ```typescript
 * fastify.get('/users/:id', async (request, reply) => {
 *   const ctx = extractCtxFromRequest(request, SERVICE_NAME);
 *   const user = await fastify.mediator.execute('user.get', ctx, { id: request.params.id });
 *   return user;
 * });
 * ```
 *
 * @param request - The Fastify request object
 * @returns A Ctx object containing principal, logger, and optional settings
 */
export function extractCtxFromRequest(
  request: FastifyRequest & {
    session?: { id: string };
  },
  serviceName: string,
): Ctx {
  const { principal } = request;

  const identityContext: IdentityContext = {
    principal: principal,
  };

  const loggingContext: LoggingContext = {
    logger: {
      warn: (message: string, ...args: unknown[]) => request.log.warn({ args }, message),
      info: (message: string, ...args: unknown[]) => request.log.info({ args }, message),
      error: (message: string, ...args: unknown[]) => request.log.error({ args }, message),
      trace: (message: string, ...args: unknown[]) => request.log.trace({ args }, message),
    },
  };

  const resolvedTenantContext = {
    resolvedTenantId: request.resolvedTenantId,
  };

  const eventPublishContext = extractEventPublishContext(request, serviceName);
  const eventsContext = createEventLoggingContext(eventPublishContext);

  return {
    ...identityContext,
    ...loggingContext,
    ...resolvedTenantContext,
    ...eventsContext,
  };
}
