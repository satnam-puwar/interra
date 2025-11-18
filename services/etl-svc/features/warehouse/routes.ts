import type { FastifyPluginCallback } from 'fastify';
import type { ETLServiceMediator } from '@src/bootstrap';
import { listIncidentsRoute } from './list-incidents/list-incidents.route';
import { markIncidentsSyncedRoute } from './mark-incidents-synced/mark-incidents-synced.route';

export interface WarehouseRoutesOptions {
  mediator: ETLServiceMediator;
}

export const buildWarehouseRoutes: FastifyPluginCallback<WarehouseRoutesOptions> = (fastify, opts, done) => {
  const { mediator } = opts;

  fastify.register(listIncidentsRoute, { mediator, prefix: '/incidents' });
  fastify.register(markIncidentsSyncedRoute, { mediator, prefix: '/incidents' });

  done();
};
