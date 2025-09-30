import type { FastifyRequest, FastifyReply } from 'fastify';
import type { Principal } from '@intterra/authz';

export interface TenantAwareRequest extends FastifyRequest {
  resolvedTenantId: string;
  principal: Principal;
}

export async function tenantResolutionMiddleware(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  // Get user payload from fastify-authn plugin
  const userPayload = request.userPayload;
  if (!userPayload) {
    reply.code(401).send({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
    });
    return;
  }

  // Create principal from user payload
  const principal: Principal = {
    authenticated: true,
    userId: userPayload.userId.attributes.value,
    tenantId: userPayload.tenantId.attributes.value,
  };

  const requestedTenantId = request.headers['x-tenant-id'] as string;

  // Use header tenant if provided, otherwise use principal's tenant
  const resolvedTenantId = requestedTenantId || principal.tenantId;

  // Validate access to requested tenant (implement authorization logic)
  if (requestedTenantId && requestedTenantId !== principal.tenantId) {
    // Check if user has cross-tenant access permissions
    const hasAccess = await checkCrossTenantAccess(principal, requestedTenantId);

    if (!hasAccess) {
      reply.code(403).send({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Access denied to tenant resources' },
      });
      return;
    }
  }

  // Add properties to request
  (request as TenantAwareRequest).resolvedTenantId = resolvedTenantId;
  (request as TenantAwareRequest).principal = principal;
}

async function checkCrossTenantAccess(
  principal: Principal,
  requestedTenantId: string
): Promise<boolean> {
  // Implement cross-tenant access validation logic
  // This could check for admin roles, multi-tenant user permissions, etc.
  return false; // Default: only allow access to user's own tenant
}