import type { IDatabaseService } from '@domain/interfaces';
import { Type } from '@sinclair/typebox';
import type { FastifyInstance, RouteOptions } from 'fastify';
import type { IServiceBusConsumer } from '../../messaging/service-bus-consumer.interface';

export function healthRoutes(
  fastify: FastifyInstance,
  databaseService: IDatabaseService,
  serviceBusConsumer?: IServiceBusConsumer,
): void {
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
            serviceBus: Type.Optional(Type.String()),
          }),
          timestamp: Type.String({ format: 'date-time' }),
        }),
        503: Type.Object({
          status: Type.String(),
          checks: Type.Object({
            database: Type.String(),
            serviceBus: Type.Optional(Type.String()),
          }),
          timestamp: Type.String({ format: 'date-time' }),
        }),
      },
    },
    config: { auth: { allowAnonymous: true } },
    handler: async (request, reply) => {
      let isReady = true;
      let databaseStatus = 'healthy';
      let serviceBusStatus: string | undefined;

      // Test database connection
      try {
        const dbIsHealthy = await databaseService.isHealthy();
        if (dbIsHealthy) {
          request.log.info('✅ Database connection successful');
        } else {
          request.log.warn('⚠️ Database connection unhealthy');
          databaseStatus = 'unhealthy';
          isReady = false;
        }
      } catch (error) {
        request.log.error('❌ Database connection failed:', error);
        databaseStatus = 'unhealthy';
        isReady = false;
      }

      // Check Service Bus consumer health if it exists
      if (serviceBusConsumer != null) {
        const serviceBusHealth = serviceBusConsumer.healthCheck();
        serviceBusStatus = serviceBusHealth.healthy ? 'healthy' : 'unhealthy';

        // If Service Bus is configured, it has to be healthy for readiness
        if (!serviceBusHealth.healthy) {
          request.log.warn('⚠️ Service Bus consumer unhealthy:', serviceBusHealth.error);
          isReady = false;
        }
      }

      const status = isReady ? 'ready' : 'not ready';
      const statusCode = isReady ? 200 : 503;

      reply.code(statusCode);
      const response: Record<string, unknown> = {
        status,
        checks: {
          database: databaseStatus,
          serviceBus: serviceBusStatus,
        },
        timestamp: new Date().toISOString(),
      };

      if (serviceBusStatus != null) {
        (response.checks as Record<string, string>).serviceBus = serviceBusStatus;
      }

      return response;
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
          uptimeSeconds: Type.Number(),
          timestamp: Type.String({ format: 'date-time' }),
        }),
      },
    },
    config: { auth: { allowAnonymous: true } },
    handler: () => {
      return {
        status: 'alive',
        uptimeSeconds: process.uptime(),
        timestamp: new Date().toISOString(),
      };
    },
  };

  fastify.route(healthCheck);
  fastify.route(readyRoute);
  fastify.route(liveRoute);
}
