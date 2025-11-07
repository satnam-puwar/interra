import type { CadServiceMediator } from '@src/bootstrap';
import type { FastifyPluginCallback } from 'fastify';
import { livenessRoute } from './get-liveness/get-liveness.route';

export interface HealthRoutesOptions {
  mediator: CadServiceMediator;
}

export const healthRoutes: FastifyPluginCallback<HealthRoutesOptions> = (fastify, options, done) => {
  // Register routes
  fastify.register(livenessRoute);
  done();
};
