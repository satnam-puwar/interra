// Feature-level route aggregator for health
import type { EventLogServiceMediator } from '@src/bootstrap';
import type { FastifyPluginCallback } from 'fastify';
import { livenessRoute } from './get-liveness/get-liveness.route';
import { readyRoute } from './get-ready/get-ready.route';

export interface HealthRoutesOptions {
  mediator: EventLogServiceMediator;
}

export const buildHealthRoutes: FastifyPluginCallback<HealthRoutesOptions> = (fastify, opts, done) => {
  const { mediator } = opts;

  // Register individual routes
  fastify.register(livenessRoute, { mediator });
  fastify.register(readyRoute, { mediator });

  done();
};
