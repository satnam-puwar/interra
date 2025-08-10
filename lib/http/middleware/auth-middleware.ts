import type { FastifyRequest, FastifyReply } from 'fastify';
import jwt from 'jsonwebtoken';
import { ConfigurationError, ForbiddenError, UnauthorizedError } from '@intterra/errors';

// ✅ Extend Fastify types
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

export interface AppTokenPayload {
  sessionId: string;
  userId: string;
  email?: string;
  externalAuthUserId: string;
  iat: number;
  tenantId: string;
}

// const jwtSecret = process.env.JWT_SECRET;

const jwtSecret = process.env.JWT_SECRET ?? 'f2a6f8b9e1c4d7e0a3b5c7d9e2f4a6b8c0d2e4f6a8b0c2d4e6f8a0b1c3d5e7f9a1b3c5d7e9f1a3b5c7d9e1f3a5b7c9d1e3f5a7b9c1d3e5f7a9b1c3d3e5f7a9b';





export async function globalAuthMiddleware(
  request: FastifyRequest,
  _reply: FastifyReply
): Promise<void> {
  if (jwtSecret === undefined || jwtSecret === '') throw new ConfigurationError('JWT_SECRET must be set');
  // ✅ Handle nullable boolean explicitly for strict-boolean-expressions
  const skipAuth = request.routeOptions?.config?.skipAuth ?? false;
  if (skipAuth) {
    return;
  }

  const authHeader = request.headers.authorization;

  if (authHeader == null) {
    throw new UnauthorizedError('Authorization header is missing');
  }

  if (!authHeader.startsWith('Bearer ')) {
    throw new UnauthorizedError('Authorization header must start with Bearer');
  }

  const token = authHeader.slice(7); // Remove 'Bearer ' prefix

  try {
    // Forcing type safety because we check for undefined above
    const payload = jwt.verify(token, jwtSecret!) as AppTokenPayload;

    if (!payload.sessionId || !payload.externalAuthUserId || payload.userId === undefined) {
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

    console.error('JWT verification error:', error);
    throw new UnauthorizedError('Authentication failed');
  }
}

export function getAuthenticatedUser(request: FastifyRequest): AppTokenPayload {
  if (!request.userPayload) {
    throw new ForbiddenError('User not authenticated');
  }
  return request.userPayload;
}
