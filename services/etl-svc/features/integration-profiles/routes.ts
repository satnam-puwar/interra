import type { FastifyPluginCallback } from 'fastify';
import type { ETLServiceMediator } from '@src/bootstrap';
import { createIntegrationProfileRoute } from './create-integration-profile/create-integration-profile.route';

export interface IntegrationProfileRoutesOptions {
  mediator: ETLServiceMediator;
}

export const integrationProfileRoutes: FastifyPluginCallback<IntegrationProfileRoutesOptions> = (
  fastify,
  opts,
  done,
) => {
  const { mediator } = opts;
  fastify.register(createIntegrationProfileRoute, { mediator });
  done();
};
