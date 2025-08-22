import * as dotenv from 'dotenv';
dotenv.config();

import type { FastifyRequest, FastifyReply } from 'fastify';
import jwt from 'jsonwebtoken';
import { ConfigurationError, ForbiddenError, UnauthorizedError } from '@intterra/errors';
import { createClient } from 'redis';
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

const jwtSecret = process.env['JWT-SECRET'];

// 🔹 Create Redis client (singleton)
const redisClient = createClient({
  url: process.env.REDIS_URL ?? 'redis://localhost:6379',
});

redisClient.on('error', err => console.error('Redis Client Error', err));
redisClient.on('connect', () => console.log('Redis Client Connected'));
redisClient.connect().catch((err: unknown) => {
  console.error('Failed to connect to Redis:', err);
  process.exit(1);
});

export async function otpAuthMiddleware(
  request: FastifyRequest,
  _reply: FastifyReply,
): Promise<void> {
  if (jwtSecret == null) {
    throw new ConfigurationError('JWT-SECRET must be set');
  }

  const skipAuth = request.routeOptions?.config?.skipAuth ?? false;
  if (skipAuth) return;

  const authHeader = request.headers.authorization;

  if (authHeader == null) {
    throw new UnauthorizedError('Authorization header is missing');
  }

  if (!authHeader.startsWith('Bearer ')) {
    throw new UnauthorizedError('Authorization header must start with Bearer');
  }

  const token = authHeader.slice(7);

  try {
    const payload = jwt.verify(token, jwtSecret) as AppTokenPayload;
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
