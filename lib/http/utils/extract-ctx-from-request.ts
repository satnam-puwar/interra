import { createEventLoggingContext } from '@intterra/event-log';
import { type IdentityContext, type LoggingContext } from '@intterra/mediator';
import type { Ctx, EventContext } from '@intterra/event-log';
import type { FastifyRequest } from 'fastify';

declare module 'fastify' {
  interface FastifyRequest {
    eventPublishContext: EventContext;
  }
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
 *   const ctx = extractCtxFromRequest(request);
 *   const user = await fastify.mediator.execute('user.get', ctx, { id: request.params.id });
 *   return user;
 * });
 * ```
 *
 * @param request - The Fastify request object
 * @returns A Ctx object containing principal, logger, and optional settings
 */
export function extractCtxFromRequest(request: FastifyRequest): Ctx {
  const identityContext: IdentityContext = {
    principal: request.principal,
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

  const { eventPublishContext } = request;

  const eventLoggingContext = createEventLoggingContext(eventPublishContext);

  return {
    ...identityContext,
    ...loggingContext,
    ...resolvedTenantContext,
    ...eventLoggingContext,
  };
}
