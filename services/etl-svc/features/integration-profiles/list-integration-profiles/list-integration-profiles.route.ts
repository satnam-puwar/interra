import type { FastifyPluginCallback } from 'fastify';
import type { Static } from '@sinclair/typebox';
import type { ETLServiceMediator } from '@src/bootstrap';
import { extractCtxFromRequest, tenantResolutionMiddleware } from '@intterra/http';
import { SERVICE_NAME } from '@src/service-name';
import {
  listIntegrationProfilesQuerySchema,
  listIntegrationProfilesResponseSchema,
} from '../schemas/integration-profile.schema';

type ListRequest = Static<typeof listIntegrationProfilesQuerySchema>;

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
      const result = await opts.mediator.execute('integration-profile.list' as const, ctx, req.query as ListRequest);
      return reply.send(result);
    },
  });

  done();
};
