import type { CadServiceMediator } from '@src/bootstrap';
import type { FastifyPluginCallback } from 'fastify';
import { createStationRoute } from './create-station/create-station.route';

export interface StationsRoutesOptions {
  mediator: CadServiceMediator;
}

export const stationsRoutes: FastifyPluginCallback<StationsRoutesOptions> = (fastify, options, done) => {
  fastify.register(createStationRoute, { mediator: options.mediator });
  done();
};
