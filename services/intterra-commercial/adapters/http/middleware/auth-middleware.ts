import type { FastifyRequest, FastifyReply } from 'fastify';
import jwt from 'jsonwebtoken';
import type { AppTokenPayload } from '@domain/interfaces';

export function createAuthMiddleware() {
  const jwtSecret = process.env.JWT_SECRET ?? 'f2a6f8b9e1c4d7e0a3b5c7d9e2f4a6b8c0d2e4f6a8b0c2d4e6f8a0b1c3d5e7f9a1b3c5d7e9f1a3b5c7d9e1f3a5b7c9d1e3f5a7b9c1d3e5f7a9b1c3d3e5f7a9b';

  // Add explicit return type for the async authenticate function
  return async function authenticate(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    try {
      // 1. Extract Authorization header
      const authHeader = request.headers.authorization;

      console.log("authHeader==>", authHeader);

      // Explicitly check for null/undefined to satisfy strict-boolean-expressions
      if (authHeader == null) { // Using == null checks for both null and undefined
        return reply.code(401).send({
          error: 'Authorization header is required',
          statusCode: 401
        });
      }

      // 2. Check if header starts with 'Bearer '
      if (!authHeader.startsWith('Bearer ')) {
        return reply.code(401).send({
          error: 'Authorization header must start with Bearer',
          statusCode: 401
        });
      }

      // 3. Extract token from header
      const token = authHeader.substring(7); // Remove 'Bearer ' prefix
      console.log("token==>", token);

      if (!token) { // This check is fine as token is a string after substring
        return reply.code(401).send({
          error: 'Access token is required',
          statusCode: 401
        });
      }

      // 4. Verify and decode JWT token
      let payload: AppTokenPayload;
      try {
        console.log("jwtSecret==>", jwtSecret);
        payload = jwt.verify(token, jwtSecret) as AppTokenPayload;
        console.log("payload==>", payload);
      } catch (error) {
        // Handle different JWT errors
        if (error instanceof jwt.TokenExpiredError) {
          return reply.code(401).send({
            error: 'Access token has expired',
            statusCode: 401
          });
        } else if (error instanceof jwt.JsonWebTokenError) {
          console.log("err-----", error);
          return reply.code(401).send({
            error: 'Invalid access token',
            statusCode: 401
          });
        } else {
          return reply.code(401).send({
            error: 'Token verification failed',
            statusCode: 401
          });
        }
      }

      // 5. Basic payload validation
      if (!payload.sessionId || !payload.fusionAuthUserId) {
        return reply.code(401).send({
          error: 'Invalid token payload',
          statusCode: 401
        });
      }

      // 6. Add decoded payload to request for use in route handlers
      // The 'user' property is added to the FastifyRequest object for subsequent handlers.
      // This is a common pattern in Fastify to pass authenticated user data.
      (request as any).user = payload;

      // Token is valid, continue to next handler
    } catch (error) {
      console.error('Authentication middleware error:', error);
      return reply.code(500).send({
        error: 'Internal server error',
        statusCode: 500
      });
    }
  };
}

export function getAuthenticatedUser(request: FastifyRequest): AppTokenPayload {
  const {user} = (request as any);
  // Explicitly check for null/undefined to satisfy strict-boolean-expressions
  if (user == null) {
    throw new Error('User not authenticated. Make sure auth middleware is applied.');
  }
  return user as AppTokenPayload;
}
