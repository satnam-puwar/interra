import { CacheError, UnauthorizedError } from '@intterra/errors';
import type { AppTokenPayloadDTO } from '@intterra/http';
import type { FastifyRequest } from 'fastify';

export async function validateToken(
  request: FastifyRequest,
  token: string,
  payload: AppTokenPayloadDTO,
): Promise<boolean> {
  const { userService } = request.diContainer;

  // reject completely missing or blank tokens
  if (!token || token.trim() === '') {
    throw new UnauthorizedError('Missing access token');
  }

  // verify the token is still active
  try {
    if (!(await userService.isTokenStillActive(token))) {
      throw new UnauthorizedError('Access token is not valid or has been revoked');
    }
  } catch (err) {
    if (err instanceof CacheError) {
      // If Redis is completely unavailable, we allow the JWT-verified request to proceed
      // This prevents Redis outages from completely blocking authentication
    }
    if (err instanceof UnauthorizedError) {
      throw err; // Re-throw our custom errors
    }
  }

  // verify the payload has a valid userId
  if (!payload.userId) {
    throw new UnauthorizedError('Invalid token payload missing userId');
  }

  // verify tenantId presence (multi-tenant guard)
  if (!payload.tenantId) {
    throw new UnauthorizedError('Invalid token payload missing tenantId');
  }

  // verify the payload has a valid userId
  if (!payload.userId) {
    throw new UnauthorizedError('Invalid token payload missing userId');
  }

  // verify tenantId presence (multi-tenant guard)
  if (!payload.tenantId) {
    throw new UnauthorizedError('Invalid token payload missing tenantId');
  }

  // light UUID sanity check (no external deps)
  const uuidLike = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuidLike.test(payload.userId)) {
    throw new UnauthorizedError('Invalid token payload userId format');
  }

  return true;
}
