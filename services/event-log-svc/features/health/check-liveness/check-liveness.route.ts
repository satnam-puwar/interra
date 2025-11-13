import type { EventLogServiceMediator } from '@src/bootstrap';
import { Type } from '@sinclair/typebox';
import type { FastifyPluginCallback } from 'fastify';
import { extractCtxFromRequest } from '@intterra/http';
import { SERVICE_NAME } from '@src/service-name';

const livenessResponseSchema = Type.Object({
  status: Type.String(),
  uptimeSeconds: Type.Number(),
  timestamp: Type.String({ format: 'date-time' }),
});

export interface CheckLivenessRouteOptions {
  mediator: EventLogServiceMediator;
}

export const checkLivenessRoute: FastifyPluginCallback<CheckLivenessRouteOptions> = (fastify, opts, done) => {
  const { mediator } = opts;

  fastify.route({
    url: '/live',
    method: 'GET',
    schema: {
      summary: 'Liveness Check',
      description: 'Checks if the service is alive.',
      tags: ['Health'],
      response: {
        200: livenessResponseSchema,
      },
    },
    config: { auth: { allowAnonymous: true } },
    handler: async (request, reply) => {
      const ctx = extractCtxFromRequest(request, SERVICE_NAME);
      
      const result = await mediator.execute('health.check-liveness', ctx, {});
      
      return reply.send(result);
    },
  });

  done();
};
