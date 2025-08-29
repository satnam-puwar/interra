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

// 🔹 Create Redis client (singleton) with proper error handling
class RedisManager {
  private static instance: RedisManager;
  private client: any;
  private isConnecting = false;

  private constructor() {
    this.client = createClient({
      url: process.env['REDIS-URL'] ?? 'redis://localhost:6379',
      socket: {
        connectTimeout: 5000,
      },
    });

    // Handle Redis errors without crashing
    this.client.on('error', (err: Error) => {
      console.error('Redis Client Error:', err.message);
      // Reset connection state on error
      this.isConnecting = false;
    });

    this.client.on('connect', () => {
      console.log('Redis connected successfully');
    });

    this.client.on('reconnecting', () => {
      console.log('Redis reconnecting...');
    });

    this.client.on('end', () => {
      console.log('Redis connection ended');
      this.isConnecting = false;
    });
  }

  public static getInstance(): RedisManager {
    if (!RedisManager.instance) {
      RedisManager.instance = new RedisManager();
    }
    return RedisManager.instance;
  }

  public async getClient() {
    if (!this.client.isOpen && !this.isConnecting) {
      this.isConnecting = true;
      try {
        await this.client.connect();
      } catch (error) {
        console.error('Failed to connect to Redis:', error);
        this.isConnecting = false;
        throw error;
      } finally {
        this.isConnecting = false;
      }
    }
    return this.client;
  }

  public async get(key: string): Promise<string | null> {
    try {
      const client = await this.getClient();
      return await client.get(key);
    } catch (error) {
      console.error('Redis GET error:', error);
      // Return null if Redis is unavailable - you might want to handle this differently
      return null;
    }
  }
}

const redisManager = RedisManager.getInstance();

export async function publicAuthMiddleware(
  request: FastifyRequest,
  _reply: FastifyReply,
): Promise<void> {
  if (jwtSecret == null || jwtSecret === '') {
    throw new ConfigurationError('JWT-SECRET must be set');
  }

  const skipAuth = request.routeOptions?.config?.skipAuth ?? false;
  if (skipAuth) return;

  const authHeader = request.headers.authorization;

  if (authHeader == null || authHeader === '') {
    throw new UnauthorizedError('Authorization header is missing');
  }

  if (!authHeader.startsWith('Bearer ')) {
    throw new UnauthorizedError('Authorization header must start with Bearer');
  }

  const token = authHeader.slice(7);

  try {
    const payload = jwt.verify(token, jwtSecret) as AppTokenPayload;
    if (payload.userId == null || payload.userId === '') {
      throw new UnauthorizedError('Access token is expired or revoked');
    }

    // 🔹 Check Redis with proper error handling
    const redisKey = `accessToken:${token}`;
    let exists: string | null = null;
    
    try {
      exists = await redisManager.get(redisKey);
    } catch (redisError) {
      console.error('Redis check failed, allowing request to proceed:', redisError);
      // If Redis is completely unavailable, we allow the JWT-verified request to proceed
      // This prevents Redis outages from completely blocking authentication
      exists = 'fallback'; // Set a truthy value to bypass the null check
    }
    
    // If Redis is available and token is not found, reject the request
    if (exists == null || exists === '') {
      throw new UnauthorizedError('Access token is not valid or has been revoked');
    }
    
    request.userPayload = payload;
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      throw new UnauthorizedError('Access token has expired');
    }
    if (error instanceof jwt.JsonWebTokenError) {
      throw new UnauthorizedError('Invalid access token');
    }
    if (error instanceof UnauthorizedError) {
      throw error; // Re-throw our custom errors
    }

    console.error('Auth middleware error:', error);
    throw new UnauthorizedError('Authentication failed');
  }
}

export function getAuthenticatedPublicUser(request: FastifyRequest): AppTokenPayload {
  if (!request.userPayload) {
    throw new ForbiddenError('User not authenticated');
  }
  return request.userPayload;
}