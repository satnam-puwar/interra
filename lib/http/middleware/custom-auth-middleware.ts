import type { FastifyRequest, FastifyReply } from 'fastify';
import jwt from 'jsonwebtoken';
import { ConfigurationError, ForbiddenError, UnauthorizedError } from '@intterra/errors';
import type { AppTokenPayload } from './auth-middleware';

declare module 'fastify' {
  interface FastifyRequest {
    userPayload?: AppTokenPayload;
  }
  interface FastifyRouteConfig {
    skipAuth?: boolean;
  }
  interface FastifyContextConfig {
    skipAuth?: boolean;
  }
}

function getJwtSecret(): string {
  // Keep hyphenated name per project convention; optionally add underscore fallback if desired
  const secret = process.env['JWT-SECRET'];
  if (secret == null) throw new ConfigurationError('JWT-SECRET must be set');
  return secret;
}

export async function otpAuthMiddleware(
  request: FastifyRequest,
  _reply: FastifyReply,
): Promise<void> {
  // Route-level opt-out and CORS preflight must be honored first
  const skipAuth = request.routeOptions?.config?.skipAuth ?? false;
  if (skipAuth || request.method === 'OPTIONS') return;

  // Validate configuration only when auth is required for this request
  if (getJwtSecret() == null) {
    throw new ConfigurationError('JWT-SECRET must be set');
  }

  const authHeader = request.headers.authorization;

  if (authHeader == null) {
    throw new UnauthorizedError('Authorization header is missing');
  }

  if (!authHeader.startsWith('Bearer ')) {
    throw new UnauthorizedError('Authorization header must start with Bearer');
  }

  const token = authHeader.slice(7);

  try {
    const payload = jwt.verify(token, getJwtSecret()) as AppTokenPayload;
    if (!payload.userId || payload.email == null) {
      throw new UnauthorizedError('Invalid token payload');
    }

    request.userPayload = payload;
    await Promise.resolve();
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      throw new UnauthorizedError('Access token has expired');
    }
    if (error instanceof jwt.JsonWebTokenError) {
      throw new UnauthorizedError('Invalid access token');
    }

    console.error('OTP JWT verification error:', error);
    throw new UnauthorizedError('Authentication failed');
  }
}

export function getAuthenticatedOtpUser(request: FastifyRequest): AppTokenPayload {
  if (!request.userPayload) {
    throw new ForbiddenError('User not authenticated');
  }
  return request.userPayload;
}
