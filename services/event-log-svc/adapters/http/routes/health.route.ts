import { Type } from '@sinclair/typebox';
import type { FastifyInstance } from 'fastify';

export async function healthRoutes(fastify: FastifyInstance): Promise<void> {
  // Basic health check
  fastify.get(
    '/health',
    {
      schema: {
        summary: 'Health Check',
        description: 'Retrieves the health status of the service.',
        tags: ['Health'],
        response: {
          200: Type.Object({
            status: Type.String(),
            service: Type.String(),
            version: Type.String(),
            timestamp: Type.String({ format: 'date-time' }),
          }),
        },
      },
      config: { allowAnonymous: true },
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
        summary: 'Readiness Check',
        description: 'Checks if the service is ready to handle requests.',
        tags: ['Health'],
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
      config: { allowAnonymous: true },
    },
    async (request, reply) => {
      let isReady = true;

      try {
        // Test database connection
        const db = fastify.diContainer.database;
        await db.selectNoFrom(eb => eb.val(1).as('test')).executeTakeFirst();
        request.log.info('✅ Database connection successful');
      } catch (error) {
        request.log.error('❌ Database connection failed:', error);
        isReady = false;
      }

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
        summary: 'Liveness Check',
        description: 'Checks if the service is alive.',
        tags: ['Health'],

        response: {
          200: Type.Object({
            status: Type.String(),
            uptime_seconds: Type.Number(),
            timestamp: Type.String({ format: 'date-time' }),
          }),
        },
      },
      config: { allowAnonymous: true },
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
