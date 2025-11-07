/**
 * Fastify integration helpers for extracting event context from requests.
 * These utilities make it easy to publish events from Fastify route handlers.
 */

import type { FastifyRequest } from 'fastify';
import type { EventContext } from '@intterra/event-log';
import { UUID } from '@intterra/shared-domain/value-objects';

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
 *   const context = extractEventContext(request, 'identity-svc');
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
export function extractEventContext(
  request: FastifyRequest & {
    principal?: { userId: UUID };
    resolvedTenantId?: UUID;
    session?: { id: string };
  },
  serviceName: string,
): EventContext {
  const correlationId = request.headers['x-correlation-id'] as string | undefined;
  const userAgent = request.headers['user-agent'];

  const context: EventContext = {
    userId: request.principal?.userId ?? SYSTEM_UUID,
    tenantId: request.resolvedTenantId ?? SYSTEM_UUID,
    service: serviceName,
    ipAddress: request.ip,
  };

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
