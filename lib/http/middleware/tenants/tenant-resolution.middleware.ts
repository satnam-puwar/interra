import { UnauthorizedError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { FastifyRequest } from 'fastify';

declare module 'fastify' {
  interface FastifyRequest {
    resolvedTenantId: UUID;
  }
}

export async function tenantResolutionMiddleware(request: FastifyRequest): Promise<void> {
  // Use existing principal from fastify-authn plugin
  const { principal } = request;
  if (principal === undefined) {
    throw new UnauthorizedError();
  }

  const requestedTenantId = request.headers['x-tenant-id'] as string;

  // Use header tenant if provided, otherwise use principal's tenant
  const resolvedTenantId = requestedTenantId ?? principal.tenantId.attributes.value;

  // Decorate request with resolved tenant ID
  request.resolvedTenantId = new UUID(resolvedTenantId);

  return Promise.resolve();
}
