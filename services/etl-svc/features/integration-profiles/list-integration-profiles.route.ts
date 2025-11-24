import type { FastifyPluginCallback } from 'fastify';
import type { ETLServiceMediator } from '@src/bootstrap';
import { extractCtxFromRequest, tenantResolutionMiddleware } from '@intterra/http';
import { SERVICE_NAME } from '@src/service-name';
import * as ListIntegrationProfiles from './list-integration-profiles.use-case';
import {
  listIntegrationProfilesQuerySchema,
  listIntegrationProfilesResponseSchema,
} from './integration-profile.schema';

export interface ListIntegrationProfilesRouteOptions {
  mediator: ETLServiceMediator;
}

export const listIntegrationProfilesRoute: FastifyPluginCallback<ListIntegrationProfilesRouteOptions> = (
  fastify,
  opts,
  done,
) => {
  fastify.route({
    method: 'GET',
    url: '/',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      tags: ['Integration Profiles'],
      summary: 'List integration profiles',
      querystring: listIntegrationProfilesQuerySchema,
      response: {
        200: listIntegrationProfilesResponseSchema,
      },
    },
    handler: async (req, reply) => {
      const ctx = extractCtxFromRequest(req, SERVICE_NAME);
      const result = await opts.mediator.execute(
        ListIntegrationProfiles.key,
        ctx,
        req.query as ListIntegrationProfiles.Request,
      );
      return reply.send(result);
    },
  });

  done();
};
