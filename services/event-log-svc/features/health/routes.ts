// Feature-level route aggregator for health
import type { EventLogServiceMediator } from '@src/bootstrap';
import type { FastifyPluginCallback } from 'fastify';
import { checkHealthRoute } from './check-health/check-health.route';
import { checkLivenessRoute } from './check-liveness/check-liveness.route';
import { checkReadinessRoute } from './check-readiness/check-readiness.route';

export interface HealthRoutesOptions {
  mediator: EventLogServiceMediator;
}

export const buildHealthRoutes: FastifyPluginCallback<HealthRoutesOptions> = (fastify, opts, done) => {
  const { mediator } = opts;
  
  // Register individual routes
  fastify.register(checkHealthRoute, { mediator });
  fastify.register(checkLivenessRoute, { mediator });
  fastify.register(checkReadinessRoute, { mediator });
  
  done();
};
