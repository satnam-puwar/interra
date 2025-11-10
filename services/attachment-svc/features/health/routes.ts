import type { AttachmentServiceMediator } from '@src/bootstrap';
import type { FastifyPluginCallback } from 'fastify';
import { livenessRoute } from './get-liveness/get-liveness.route';
import { readyRoute } from './get-ready/get-ready.route';

export interface HealthRoutesOptions {
  mediator: AttachmentServiceMediator;
}

export const healthRoutes: FastifyPluginCallback<HealthRoutesOptions> = (fastify, options, done) => {
  // Register routes
  fastify.register(livenessRoute);
  fastify.register(readyRoute, { mediator: options.mediator });
  done();
};
