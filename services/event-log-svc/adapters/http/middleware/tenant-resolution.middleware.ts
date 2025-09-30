import type { FastifyRequest, FastifyReply } from 'fastify';
import type { Principal } from '@intterra/authz';

declare module 'fastify' {
  interface FastifyRequest {
    resolvedTenantId: string;
  }
}

export async function tenantResolutionMiddleware(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  // Use existing principal from fastify-authn plugin
  const principal = request.principal;
  if (!principal) {
    reply.code(401).send({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
    });
    return;
  }

  const requestedTenantId = request.headers['x-tenant-id'] as string;

  // Use header tenant if provided, otherwise use principal's tenant
  const resolvedTenantId = requestedTenantId ?? principal.tenantId;

  // Decorate request with resolved tenant ID
  request.resolvedTenantId = resolvedTenantId;
}

