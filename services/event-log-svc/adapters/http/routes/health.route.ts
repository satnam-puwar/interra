import type { EventLogDatabase } from '@infrastructure/database/database';
import { Type } from '@sinclair/typebox';
import type { FastifyInstance, RouteOptions } from 'fastify';
import type { Kysely } from 'kysely';

export function healthRoutes(fastify: FastifyInstance, database?: Kysely<EventLogDatabase>): void {
  // Basic health check
  const healthCheck: RouteOptions = {
    url: '/health',
    method: 'GET',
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
    config: { auth: { allowAnonymous: true } },
    handler: () => {
      return {
        status: 'healthy',
        service: 'event-log-svc',
        version: '1.0.0',
        timestamp: new Date().toISOString(),
      };
    },
  };

  const readyRoute: RouteOptions = {
    url: '/health/ready',
    method: 'GET',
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
    config: { auth: { allowAnonymous: true } },
    handler: async (request, reply) => {
      let isReady = true;

      try {
        // Test database connection
        await database?.selectNoFrom(eb => eb.val(1).as('test')).executeTakeFirst();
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
  };

  const liveRoute: RouteOptions = {
    url: '/health/live',
    method: 'GET',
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
    config: { auth: { allowAnonymous: true } },
    handler: () => {
      return {
        status: 'alive',
        uptime_seconds: process.uptime(),
        timestamp: new Date().toISOString(),
      };
    },
  };

  fastify.route(healthCheck);
  fastify.route(readyRoute);
  fastify.route(liveRoute);
}
