// auth-middleware.ts
import type { FastifyRequest, FastifyReply } from 'fastify';
import jwt from 'jsonwebtoken';
// import type { AppTokenPayload } from '@domain/interfaces';
import { CommonError } from '@intterra/errors';
import type { UUID } from 'lib/shared-domain/value-objects';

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
  username: string;
  userId?: UUID;
  email?: string;
  externalAuthUserId: string;
  isSystemApplicationUser: boolean;
  iat: number;
}

const jwtSecret =
  process.env.JWT_SECRET ??
  'f2a6f8b9e1c4d7e0a3b5c7d9e2f4a6b8c0d2e4f6a8b0c2d4e6f8a0b1c3d5e7f9a1b3c5d7e9f1a3b5c7d9e1f3a5b7c9d1e3f5a7b9c1d3e5f7a9b1c3d3e5f7a9b';

export async function globalAuthMiddleware(
  request: FastifyRequest,
  _reply: FastifyReply
): Promise<void> {
  // ✅ Handle nullable boolean explicitly for strict-boolean-expressions
  const skipAuth = request.routeOptions?.config?.skipAuth ?? false;
  if (skipAuth) {
    return;
  }

  const authHeader = request.headers.authorization;

  if (authHeader == null) {
    throw new CommonError('Authorization header is missing', 401);
  }

  if (!authHeader.startsWith('Bearer ')) {
    throw new CommonError('Authorization header must start with Bearer', 401);
  }

  const token = authHeader.slice(7); // Remove 'Bearer ' prefix

  try {
    const payload = jwt.verify(token, jwtSecret) as AppTokenPayload;

    if (!payload.sessionId || !payload.externalAuthUserId || !payload.username) {
      throw new CommonError('Invalid token payload', 401);
    }

    request.userPayload = payload;
    await Promise.resolve();
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      throw new CommonError('Access token has expired', 401);
    }
    if (error instanceof jwt.JsonWebTokenError) {
      throw new CommonError('Invalid access token', 401);
    }

    console.error('JWT verification error:', error);
    throw new CommonError('Authentication failed', 401);
  }
}

export function getAuthenticatedUser(request: FastifyRequest): AppTokenPayload {
  if (!request.userPayload) {
    throw new CommonError('User not authenticated', 403);
  }
  return request.userPayload;
}
