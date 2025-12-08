import type { FastifyPluginCallback } from 'fastify';
import type { ETLServiceMediator } from '@src/bootstrap';
import { createIntegrationProfileRoute } from './create-integration-profile/create-integration-profile.route';
import { updateIntegrationProfileRoute } from './update-integration-profile/update-integration-profile.route';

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
  fastify.register(updateIntegrationProfileRoute, { mediator });
  done();
};
