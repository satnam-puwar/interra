// Feature-level route aggregator for event-types
import type { EventLogServiceMediator } from '@src/bootstrap';
import type { FastifyPluginCallback } from 'fastify';
import { getEventTypesRoute } from './get-event-types/get-event-types.route';

export interface EventTypeRoutesOptions {
  mediator: EventLogServiceMediator;
}

export const buildEventTypeRoutes: FastifyPluginCallback<EventTypeRoutesOptions> = (fastify, opts, done) => {
  const { mediator } = opts;
  
  // Register individual routes
  fastify.register(getEventTypesRoute, { mediator });
  
  done();
};
