import type { EventLogServiceMediator } from '@src/bootstrap';
import { Type } from '@sinclair/typebox';
import type { FastifyPluginCallback } from 'fastify';
import { extractCtxFromRequest } from '@intterra/http';
import { SERVICE_NAME } from '@src/service-name';

const readinessResponseSchema = Type.Object({
  status: Type.String(),
  checks: Type.Object({
    database: Type.String(),
    serviceBus: Type.Optional(Type.String()),
  }),
  timestamp: Type.String({ format: 'date-time' }),
});

export interface CheckReadinessRouteOptions {
  mediator: EventLogServiceMediator;
}

export const checkReadinessRoute: FastifyPluginCallback<CheckReadinessRouteOptions> = (fastify, opts, done) => {
  const { mediator } = opts;

  fastify.route({
    url: '/ready',
    method: 'GET',
    schema: {
      summary: 'Readiness Check',
      description: 'Checks if the service is ready to handle requests.',
      tags: ['Health'],
      response: {
        200: readinessResponseSchema,
        503: readinessResponseSchema,
      },
    },
    config: { auth: { allowAnonymous: true } },
    handler: async (request, reply) => {
      const ctx = extractCtxFromRequest(request, SERVICE_NAME);
      
      const result = await mediator.execute('health.check-readiness', ctx, {});
      
      // Remove statusCode from response (used only for reply)
      const { statusCode, ...response } = result;
      
      return reply.code(statusCode).send(response);
    },
  });

  done();
};
