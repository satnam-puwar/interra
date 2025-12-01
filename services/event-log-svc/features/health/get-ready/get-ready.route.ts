import { extractCtxFromRequest } from '@intterra/http';
import { Type } from '@sinclair/typebox';
import type { EventLogServiceMediator } from '@src/bootstrap';
import { SERVICE_NAME } from '@src/service-name';
import type { FastifyPluginCallbackTypebox } from '@fastify/type-provider-typebox';

// Define the readiness check response schema
const healthStatusSchema = Type.Union([Type.Literal('healthy'), Type.Literal('unhealthy')]);
const checkStatusSchema = Type.Object({
  database: healthStatusSchema,
  serviceBus: healthStatusSchema,
});

const readinessSchema = Type.Object({
  status: Type.Literal('ready'),
  checks: checkStatusSchema,
  timestamp: Type.String({ format: 'date-time' }),
});

// Define the not ready response schema
const notReadySchema = Type.Object({
  status: Type.Literal('not_ready'),
  checks: checkStatusSchema,
  timestamp: Type.String({ format: 'date-time' }),
});

export interface ReadyRouteOptions {
  mediator: EventLogServiceMediator;
}

export const readyRoute: FastifyPluginCallbackTypebox<ReadyRouteOptions> = (fastify, opts, done) => {
  const { mediator } = opts;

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
    async (req, reply) => {
      const ctx = extractCtxFromRequest(req, SERVICE_NAME);
      const result = await mediator.execute('health.getReady', ctx);

      const { ready, checks } = result;

      if (ready === false) {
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
