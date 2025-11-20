import type { FastifyPluginCallback } from 'fastify';
import type { ETLServiceMediator } from '@src/bootstrap';
import { listEntitiesRoute } from './list-entities/list-entities.route';

export interface ODSRoutesOptions {
  mediator: ETLServiceMediator;
}

export const buildODSRoutes: FastifyPluginCallback<ODSRoutesOptions> = (fastify, opts, done) => {
  const { mediator } = opts;

  fastify.register(listEntitiesRoute, { mediator, prefix: '/entities' });

  done();
};
