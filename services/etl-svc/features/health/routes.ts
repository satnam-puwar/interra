import type { FastifyPluginCallback } from 'fastify';
import { checkHealthRoute } from './check-health/check-health.route';

export const healthRoutes: FastifyPluginCallback = (fastify, _opts, done) => {
  fastify.register(checkHealthRoute);
  done();
};
