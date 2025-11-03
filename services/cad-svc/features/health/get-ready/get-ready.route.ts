import { Type } from '@sinclair/typebox';
import type { StatioAndUnitDatabase } from '@src/infrastructure/database/database';
import type { FastifyPluginCallback } from 'fastify';
import type { Kysely } from 'kysely';

// Define the readiness check response schema
const readinessSchema = Type.Object({
  status: Type.Literal('ready'),
  checks: Type.Object({
    database: Type.String(),
  }),
  timestamp: Type.String({ format: 'date-time' }),
});

// Define the not ready response schema
const notReadySchema = Type.Object({
  status: Type.Literal('not_ready'),
  checks: Type.Object({
    database: Type.String(),
  }),
  timestamp: Type.String({ format: 'date-time' }),
});

export interface ReadyRouteOptions {
  db: Kysely<StatioAndUnitDatabase>;
}

export const readyRoute: FastifyPluginCallback<ReadyRouteOptions> = (fastify, opts, done) => {
  const { db } = opts;

  fastify.get(
    '/ready',
    {
      schema: {
        summary: 'Readiness probe endpoint',
        description: 'Checks database connectivity',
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
      };

      try {
        await db.selectFrom('core.stations').selectAll().limit(1).execute();
      } catch {
        checks.database = 'unhealthy';
      }

      if (checks.database === 'unhealthy') {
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
