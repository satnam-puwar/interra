import type { FastifyPluginCallback } from 'fastify';
import type { ETLServiceMediator } from '@src/bootstrap';
import { createIntegrationProfileRoute } from './create-integration-profile/create-integration-profile.route';
import { listIntegrationProfilesRoute } from './list-integration-profiles/list-integration-profiles.route';
import { getIntegrationProfileRoute } from './get-integration-profile/get-integration-profile.route';
import { updateIntegrationProfileRoute } from './update-integration-profile/update-integration-profile.route';
import { deleteIntegrationProfileRoute } from './delete-integration-profile/delete-integration-profile.route';
import { triggerIntegrationProfileWorkflowRoute } from './trigger-integration-profile-workflow/trigger-integration-profile-workflow.route';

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
  fastify.register(listIntegrationProfilesRoute, { mediator });
  fastify.register(getIntegrationProfileRoute, { mediator });
  fastify.register(updateIntegrationProfileRoute, { mediator });
  fastify.register(deleteIntegrationProfileRoute, { mediator });
  fastify.register(triggerIntegrationProfileWorkflowRoute, { mediator });
  done();
};
