import type { FastifyPluginCallback } from 'fastify';
import type { ETLServiceMediator } from '@src/bootstrap';
import { listEntitiesRoute } from './list-entities/list-entities.route';
import { markEntitiesSyncedRoute } from './mark-entities-synced/mark-entities-synced.route';

export interface WarehouseRoutesOptions {
  mediator: ETLServiceMediator;
}

export const buildWarehouseRoutes: FastifyPluginCallback<WarehouseRoutesOptions> = (fastify, opts, done) => {
  const { mediator } = opts;

  fastify.register(listEntitiesRoute, { mediator, prefix: '/entities' });
  fastify.register(markEntitiesSyncedRoute, { mediator, prefix: '/entities' });

  done();
};
