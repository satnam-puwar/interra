import { allowAnonymous } from '@intterra/http';
import { Type } from '@sinclair/typebox';
import type { IStorageClient } from '@src/domain/interfaces';
import type { AttachmentDatabase } from '@src/infrastructure/database/database';
import type { FastifyInstance } from 'fastify';
import type { Kysely } from 'kysely';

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

// Define the not ready response schema
const notReadySchema = Type.Object({
  status: Type.Literal('not_ready'),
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

export function healthRoutes(
  fastify: FastifyInstance,
  db: Kysely<AttachmentDatabase>,
  storageClient: IStorageClient,
): void {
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
          503: notReadySchema,
        },
      },
    },
    async (_, reply) => {
      const checks = {
        database: 'healthy',
        blob_storage: 'healthy',
      };

      // database connectivity check
      try {
        await db.selectFrom('attachment.attachments').selectAll().limit(1).execute();
      } catch {
        checks.database = 'unhealthy';
      }

      try {
        const isHealthy = await storageClient.isHealthy();
        if (isHealthy === false) {
          checks.blob_storage = 'unhealthy';
        }
      } catch {
        checks.blob_storage = 'unhealthy';
      }

      const allHealthy = Object.values(checks).every(status => status === 'healthy');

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
}
