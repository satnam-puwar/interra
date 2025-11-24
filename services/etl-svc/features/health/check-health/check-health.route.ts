import type { FastifyPluginCallback } from 'fastify';
import type { ETLServiceMediator } from '@src/bootstrap';
import { healthResponseSchema } from './check-health.schema';

export interface CheckHealthRouteOptions {
  mediator: ETLServiceMediator;
}

export const checkHealthRoute: FastifyPluginCallback<CheckHealthRouteOptions> = (fastify, _opts, done) => {
  fastify.route({
    method: 'GET',
    url: '/',
    schema: {
      tags: ['Health'],
      summary: 'Health check',
      description: 'Returns the health status of the service',
      response: {
        200: healthResponseSchema,
      },
    },
    handler: async (_req, reply) => {
      // Health check doesn't need full context, just return status directly
      const result = { status: 'ok', service: 'etl-svc', timestamp: new Date().toISOString() };
      return reply.send(result);
    },
  });

  done();
};
