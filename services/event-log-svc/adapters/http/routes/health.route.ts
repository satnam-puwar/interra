import { Type } from '@sinclair/typebox';
import type { FastifyInstance } from 'fastify';

export async function healthRoutes(fastify: FastifyInstance): Promise<void> {
  // Basic health check
  fastify.get(
    '/health',
    {
      schema: {
        response: {
          200: Type.Object({
            status: Type.String(),
            service: Type.String(),
            version: Type.String(),
            timestamp: Type.String({ format: 'date-time' }),
          }),
        },
      },
    },
    () => {
      return {
        status: 'healthy',
        service: 'event-log-svc',
        version: '1.0.0',
        timestamp: new Date().toISOString(),
      };
    },
  );

  // Readiness probe
  fastify.get(
    '/health/ready',
    {
      schema: {
        response: {
          200: Type.Object({
            status: Type.String(),
            checks: Type.Object({
              database: Type.String(),
            }),
            timestamp: Type.String({ format: 'date-time' }),
          }),
          503: Type.Object({
            status: Type.String(),
            checks: Type.Object({
              database: Type.String(),
            }),
            timestamp: Type.String({ format: 'date-time' }),
          }),
        },
      },
    },
    async (_request, reply) => {
      // TODO: Add actual database connectivity check
      const isReady = true;
      const status = isReady ? 'ready' : 'not ready';
      const statusCode = isReady ? 200 : 503;

      reply.code(statusCode);
      return {
        status,
        checks: {
          database: isReady ? 'healthy' : 'unhealthy',
        },
        timestamp: new Date().toISOString(),
      };
    },
  );

  // Liveness probe
  fastify.get(
    '/health/live',
    {
      schema: {
        response: {
          200: Type.Object({
            status: Type.String(),
            uptime_seconds: Type.Number(),
            timestamp: Type.String({ format: 'date-time' }),
          }),
        },
      },
    },
    () => {
      return {
        status: 'alive',
        uptime_seconds: process.uptime(),
        timestamp: new Date().toISOString(),
      };
    },
  );

  return Promise.resolve();
}
