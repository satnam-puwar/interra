import type { FastifyRequest, FastifyReply } from 'fastify';
import type { Principal } from '@intterra/authz';

export interface AuthenticatedRequest extends FastifyRequest {
  principal: Principal;
}

export async function authorizationMiddleware(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  try {
    const token = extractTokenFromHeader(request.headers.authorization);
    
    // For now, we'll create a mock principal based on the token
    // In a real implementation, this would validate the JWT and extract claims
    (request as AuthenticatedRequest).principal = {
      authenticated: true,
      userId: 'mock-user-id',
      tenantId: 'mock-tenant-id',
    };
  } catch (error) {
    reply.code(401).send({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Invalid or missing token' },
    });
  }
}

function extractTokenFromHeader(authHeader?: string): string {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new Error('Missing Authorization header');
  }
  return authHeader.substring(7);
}