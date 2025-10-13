import { FastifyPluginAsync } from 'fastify';
import { Type } from '@sinclair/typebox';

const HealthResponseSchema = Type.Object({
  status: Type.Union([Type.Literal('healthy'), Type.Literal('unhealthy')]),
  timestamp: Type.String({ format: 'date-time' }),
  dependencies: Type.Object({
    database: Type.Object({
      status: Type.Union([Type.Literal('healthy'), Type.Literal('unhealthy')]),
      error: Type.Union([Type.String(), Type.Null()]),
    }),
    redis: Type.Object({
      status: Type.Union([Type.Literal('healthy'), Type.Literal('unhealthy')]),
      error: Type.Union([Type.String(), Type.Null()]),
    }),
    cosmos: Type.Object({
      status: Type.Union([Type.Literal('healthy'), Type.Literal('unhealthy')]),
      error: Type.Union([Type.String(), Type.Null()]),
    }),
    eventHub: Type.Object({
      status: Type.Union([Type.Literal('healthy'), Type.Literal('unhealthy')]),
      error: Type.Union([Type.String(), Type.Null()]),
    }),
  }),
});

const healthRoutes: FastifyPluginAsync = async (fastify) => {
  // GET /health
  fastify.get('/', {
    schema: {
      description: 'Health check endpoint',
      tags: ['Health'],
      response: {
        200: HealthResponseSchema,
        503: HealthResponseSchema,
      },
    },
    handler: async (request, reply) => {
      const diContainer = (request as any).diContainer;
      const { databaseService, redisService, cosmosService, eventHubService } = diContainer;

      const healthStatus = {
        status: 'healthy' as 'healthy' | 'unhealthy',
        timestamp: new Date().toISOString(),
        dependencies: {
          database: { status: 'unknown' as 'healthy' | 'unhealthy', error: null as string | null },
          redis: { status: 'unknown' as 'healthy' | 'unhealthy', error: null as string | null },
          cosmos: { status: 'unknown' as 'healthy' | 'unhealthy', error: null as string | null },
          eventHub: { status: 'unknown' as 'healthy' | 'unhealthy', error: null as string | null },
        },
      };

      // Check database connectivity
      try {
        await databaseService.healthCheck();
        healthStatus.dependencies.database.status = 'healthy';
      } catch (error) {
        healthStatus.dependencies.database.status = 'unhealthy';
        healthStatus.dependencies.database.error = error instanceof Error ? error.message : 'Unknown error';
        healthStatus.status = 'unhealthy';
      }

      // Check Redis connectivity
      try {
        await redisService.healthCheck();
        healthStatus.dependencies.redis.status = 'healthy';
      } catch (error) {
        healthStatus.dependencies.redis.status = 'unhealthy';
        healthStatus.dependencies.redis.error = error instanceof Error ? error.message : 'Unknown error';
        healthStatus.status = 'unhealthy';
      }

      // Check Cosmos DB connectivity
      try {
        await cosmosService.healthCheck();
        healthStatus.dependencies.cosmos.status = 'healthy';
      } catch (error) {
        healthStatus.dependencies.cosmos.status = 'unhealthy';
        healthStatus.dependencies.cosmos.error = error instanceof Error ? error.message : 'Unknown error';
        healthStatus.status = 'unhealthy';
      }

      // Check Event Hub connectivity
      try {
        await eventHubService.healthCheck();
        healthStatus.dependencies.eventHub.status = 'healthy';
      } catch (error) {
        healthStatus.dependencies.eventHub.status = 'unhealthy';
        healthStatus.dependencies.eventHub.error = error instanceof Error ? error.message : 'Unknown error';
        healthStatus.status = 'unhealthy';
      }

      const statusCode = healthStatus.status === 'healthy' ? 200 : 503;
      return reply.status(statusCode).send(healthStatus);
    },
  });
};

export default healthRoutes;
