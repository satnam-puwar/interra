import { Type } from '@sinclair/typebox';
import type { IStorageClient } from '@src/domain/interfaces';
import type { AttachmentDatabase } from '@src/infrastructure/database/database';
import type { FastifyPluginCallback } from 'fastify';
import type { Kysely } from 'kysely';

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

export interface ReadyRouteOptions {
  db: Kysely<AttachmentDatabase>;
  storageClient: IStorageClient;
}

export const readyRoute: FastifyPluginCallback<ReadyRouteOptions> = (fastify, opts, done) => {
  const { db, storageClient } = opts;

  fastify.get(
    '/ready',
    {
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
      config: {
        auth: {
          allowAnonymous: true,
        },
      },
    },
    async (_, reply) => {
      const checks = {
        database: 'healthy',
        blob_storage: 'healthy',
      };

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

  done();
};
