// Feature-level route aggregator for events
import type { EventLogServiceMediator } from '@src/bootstrap';
import type { FastifyPluginCallback } from 'fastify';
import { getAggregateRoute } from './get-aggregate/get-aggregate.route';
import { getEventRoute } from './get-event/get-event.route';
import { searchEventsRoute } from './search-events/search-events.route';

export interface EventRoutesOptions {
  mediator: EventLogServiceMediator;
}

export const buildEventRoutes: FastifyPluginCallback<EventRoutesOptions> = (fastify, opts, done) => {
  const { mediator } = opts;
  
  // Register individual routes
  fastify.register(getAggregateRoute, { mediator });
  fastify.register(getEventRoute, { mediator });
  fastify.register(searchEventsRoute, { mediator });
  
  done();
};
