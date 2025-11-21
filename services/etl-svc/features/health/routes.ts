import type { FastifyPluginCallback } from 'fastify';
import type { ETLServiceMediator } from '@src/bootstrap';
import { checkHealthRoute } from './check-health/check-health.route';

export interface HealthRoutesOptions {
  mediator: ETLServiceMediator;
}

export const healthRoutes: FastifyPluginCallback<HealthRoutesOptions> = (fastify, opts, done) => {
  const { mediator } = opts;
  fastify.register(checkHealthRoute, { mediator });
  done();
};
