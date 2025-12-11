import type { FastifyPluginCallbackTypebox } from '@fastify/type-provider-typebox';
import type { ETLServiceMediator } from '@src/bootstrap';
import { extractCtxFromRequest, tenantResolutionMiddleware } from '@intterra/http';
import { SERVICE_NAME } from '@src/service-name';
import {
  listIntegrationProfilesQuerySchema,
  listIntegrationProfilesResponseSchema,
} from '../schemas/integration-profile.schema';

export interface ListIntegrationProfilesRouteOptions {
  mediator: ETLServiceMediator;
}

export const listIntegrationProfilesRoute: FastifyPluginCallbackTypebox<ListIntegrationProfilesRouteOptions> = (
  fastify,
  opts,
  done,
) => {
  const { mediator } = opts;

  fastify.route<{
    Querystring: typeof listIntegrationProfilesQuerySchema.static;
  }>({
    method: 'GET',
    url: '/',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      querystring: listIntegrationProfilesQuerySchema,
      response: {
        200: listIntegrationProfilesResponseSchema,
      },
    },
    handler: async (req, reply) => {
      const ctx = extractCtxFromRequest(req, SERVICE_NAME);
      const { query } = req;

      // Build request, only including optional properties if they're defined
      // to satisfy exactOptionalPropertyTypes
      const result = await mediator.execute('integration-profile.list', ctx, {
        ...(query.page !== undefined && { page: query.page }),
        ...(query.limit !== undefined && { limit: query.limit }),
        ...(query.type !== undefined && { type: query.type }),
        ...(query.isActive !== undefined && { isActive: query.isActive }),
      });

      return reply.send(result);
    },
  });

  done();
};
