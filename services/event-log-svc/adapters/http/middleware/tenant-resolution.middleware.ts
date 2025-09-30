import type { FastifyRequest, FastifyReply } from 'fastify';
import type { AuthenticatedRequest } from './authorization.middleware';

export interface TenantAwareRequest extends AuthenticatedRequest {
  resolvedTenantId: string;
}

export async function tenantResolutionMiddleware(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  const authenticatedRequest = request as AuthenticatedRequest;
  const requestedTenantId = request.headers['x-tenant-id'] as string;

  // Use header tenant if provided, otherwise use principal's tenant
  const resolvedTenantId = requestedTenantId || authenticatedRequest.principal.tenantId;

  // Validate access to requested tenant (implement authorization logic)
  if (requestedTenantId && requestedTenantId !== authenticatedRequest.principal.tenantId) {
    // Check if user has cross-tenant access permissions
    const hasAccess = await checkCrossTenantAccess(
      authenticatedRequest.principal,
      requestedTenantId
    );

    if (!hasAccess) {
      reply.code(403).send({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Access denied to tenant resources' },
      });
      return;
    }
  }

  (request as TenantAwareRequest).resolvedTenantId = resolvedTenantId;
}

async function checkCrossTenantAccess(
  principal: any,
  requestedTenantId: string
): Promise<boolean> {
  // Implement cross-tenant access validation logic
  // This could check for admin roles, multi-tenant user permissions, etc.
  return false; // Default: only allow access to user's own tenant
}