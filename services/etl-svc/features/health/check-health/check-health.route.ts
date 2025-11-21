import type { FastifyPluginCallback } from 'fastify';
import { SERVICE_NAME } from '@src/service-name';
import { healthResponseSchema } from './check-health.schema';

export const checkHealthRoute: FastifyPluginCallback = (fastify, _opts, done) => {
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
      const result = {
        status: 'ok',
        service: SERVICE_NAME,
        timestamp: new Date().toISOString(),
      };
      return reply.send(result);
    },
  });

  done();
};
