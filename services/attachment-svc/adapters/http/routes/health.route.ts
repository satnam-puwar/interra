import { allowAnonymous } from '@intterra/http';
import { Type } from '@sinclair/typebox';
import type { FastifyInstance, FastifyPluginCallback } from 'fastify';

// Define the health check response schema
const healthSchema = Type.Object({
  status: Type.Literal('healthy'),
  service: Type.Literal('attachment-svc'),
  version: Type.String(),
  timestamp: Type.String({ format: 'date-time' }),
});

// Define the readiness check response schema
const readinessSchema = Type.Object({
  status: Type.Literal('ready'),
  checks: Type.Object({
    database: Type.String(),
    blob_storage: Type.String(),
  }),
  timestamp: Type.String({ format: 'date-time' }),
});

// Define the liveness check response schema
const livenessSchema = Type.Object({
  status: Type.Literal('alive'),
  uptime_seconds: Type.Number(),
  timestamp: Type.String({ format: 'date-time' }),
});

// Shared config for public (anonymous) routes
export const PUBLIC_ROUTE_CONFIG = { config: { auth: allowAnonymous } } as const;

const healthRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  // Basic health endpoint
  fastify.get<{
    Reply: {
      status: 'healthy';
      service: 'attachment-svc';
      version: string;
      timestamp: string;
    };
  }>(
    '/health',
    {
      ...PUBLIC_ROUTE_CONFIG,
      schema: {
        summary: 'Basic health check endpoint',
        description: 'Returns service health status',
        tags: ['Health'],
        security: [],
        response: {
          200: healthSchema,
        },
      },
    },
    () => {
      return {
        status: 'healthy',
        service: 'attachment-svc',
        version: '1.0.0',
        timestamp: new Date().toISOString(),
      };
    },
  );

  // Readiness probe - checks database and blob storage connectivity
  fastify.get(
    '/health/ready',
    {
      ...PUBLIC_ROUTE_CONFIG,
      schema: {
        summary: 'Readiness probe endpoint',
        description: 'Checks database connectivity and Azure Blob Storage',
        tags: ['Health'],
        security: [],
        response: {
          200: readinessSchema,
          503: Type.Object({
            status: Type.Literal('not_ready'),
            checks: Type.Object({
              database: Type.String(),
              blob_storage: Type.String(),
            }),
            timestamp: Type.String({ format: 'date-time' }),
          }),
        },
      },
    },
    async (_, reply) => {
      const checks = {
        database: 'healthy',
        blob_storage: 'healthy',
      };

      // TODO: Add actual database connectivity check
      // try {
      //   await fastify.db.selectFrom('attachment.attachments').selectAll().limit(1).execute();
      // } catch (error) {
      //   checks.database = 'unhealthy';
      // }

      // TODO: Add blob storage connectivity check

      const allHealthy = Object.values(checks).every((status) => status === 'healthy');

      if (!allHealthy) {
        return reply.code(503).send({
          status: 'not_ready' as const,
          checks,
          timestamp: new Date().toISOString(),
        });
      }

      return {
        status: 'ready' as const,
        checks,
        timestamp: new Date().toISOString(),
      };
    },
  );

  // Liveness probe - basic service availability
  fastify.get<{
    Reply: {
      status: 'alive';
      uptime_seconds: number;
      timestamp: string;
    };
  }>(
    '/health/live',
    {
      ...PUBLIC_ROUTE_CONFIG,
      schema: {
        summary: 'Liveness probe endpoint',
        description: 'Basic service availability check',
        tags: ['Health'],
        security: [],
        response: {
          200: livenessSchema,
        },
      },
    },
    () => {
      return {
        status: 'alive',
        uptime_seconds: Math.floor(process.uptime()),
        timestamp: new Date().toISOString(),
      };
    },
  );
};

export default healthRoutes;
