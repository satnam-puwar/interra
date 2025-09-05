import type { TokenPayload } from '@domain/interfaces';
import { CacheError, UnauthorizedError } from '@intterra/errors';
import type { FastifyRequest } from 'fastify';

export async function validateToken(
  request: FastifyRequest,
  token: string,
  rawPayload: unknown,
): Promise<boolean> {
  const { userService } = request.diContainer;

  const payload = rawPayload as Partial<TokenPayload> | undefined;

  if (payload === undefined || payload === null) {
    throw new UnauthorizedError('Invalid token payload');
  }

  // reject completely missing or blank tokens
  if (!token || token.trim() === '') {
    throw new UnauthorizedError('Missing access token');
  }

  // verify the payload has a valid userId
  if (payload.userId == null) {
    throw new UnauthorizedError('Invalid token payload missing userId');
  }

  // light UUID sanity check (no external deps)
  const uuidLike = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuidLike.test(payload.userId)) {
    throw new UnauthorizedError('Invalid token payload userId format');
  }

  // verify the token is still active
  try {
    if (!(await userService.isTokenStillActive(token))) {
      throw new UnauthorizedError('Access token is not valid or has been revoked');
    }
  } catch (err) {
    if (err instanceof CacheError) {
      // Allow JWT-verified request to proceed during cache outage
      request.log?.warn?.({ err }, 'isTokenStillActive skipped due to cache outage');
    } else {
      // Fail closed on any other error (incl. UnauthorizedError)
      throw err;
    }
  }

  return true;
}
