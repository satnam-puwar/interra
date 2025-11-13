import type { EventLogServiceMediator } from '@src/bootstrap';
import { Type } from '@sinclair/typebox';
import type { FastifyPluginCallback } from 'fastify';
import { extractCtxFromRequest } from '@intterra/http';
import { SERVICE_NAME } from '@src/service-name';

const healthResponseSchema = Type.Object({
  status: Type.String(),
  service: Type.String(),
  version: Type.String(),
  timestamp: Type.String({ format: 'date-time' }),
});

export interface CheckHealthRouteOptions {
  mediator: EventLogServiceMediator;
}

export const checkHealthRoute: FastifyPluginCallback<CheckHealthRouteOptions> = (fastify, opts, done) => {
  const { mediator } = opts;

  fastify.route({
    url: '/',
    method: 'GET',
    schema: {
      summary: 'Health Check',
      description: 'Retrieves the health status of the service.',
      tags: ['Health'],
      response: {
        200: healthResponseSchema,
      },
    },
    config: { auth: { allowAnonymous: true } },
    handler: async (request, reply) => {
      // Create minimal context (health checks don't need full auth)
      const ctx = extractCtxFromRequest(request, SERVICE_NAME);
      
      const result = await mediator.execute('health.check', ctx, {});
      
      return reply.send(result);
    },
  });

  done();
};
