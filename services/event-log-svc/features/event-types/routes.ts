// Feature-level route aggregator for event-types
import type { EventLogServiceMediator } from '@src/bootstrap';
import type { FastifyPluginCallback } from 'fastify';
import { createEventTypeRoute } from './create-event-type/create-event-type.route';
import { deactivateEventTypeRoute } from './deactivate-event-type/deactivate-event-type.route';
import { getEventTypesRoute } from './get-event-types/get-event-types.route';
import { updateEventTypeRoute } from './update-event-type/update-event-type.route';

export interface EventTypeRoutesOptions {
  mediator: EventLogServiceMediator;
}

export const buildEventTypeRoutes: FastifyPluginCallback<EventTypeRoutesOptions> = (fastify, opts, done) => {
  const { mediator } = opts;
  
  // Register individual routes
  fastify.register(createEventTypeRoute, { mediator });
  fastify.register(deactivateEventTypeRoute, { mediator });
  fastify.register(getEventTypesRoute, { mediator });
  fastify.register(updateEventTypeRoute, { mediator });
  
  done();
};
