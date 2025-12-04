import type { FastifyPluginCallback } from 'fastify';
import { Type } from '@sinclair/typebox';
import type { ETLServiceMediator } from '@src/bootstrap';
import { extractCtxFromRequest, tenantResolutionMiddleware } from '@intterra/http';
import { SERVICE_NAME } from '@src/service-name';
import { getIntegrationProfileResponseSchema } from '../schemas/integration-profile.schema';

export interface GetIntegrationProfileRouteOptions {
  mediator: ETLServiceMediator;
}

export const getIntegrationProfileRoute: FastifyPluginCallback<GetIntegrationProfileRouteOptions> = (
  fastify,
  opts,
  done,
) => {
  fastify.route({
    method: 'GET',
    url: '/:id',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      tags: ['Integration Profiles'],
      summary: 'Get an integration profile',
      params: Type.Object({
        id: Type.String({ format: 'uuid' }),
      }),
      response: {
        200: getIntegrationProfileResponseSchema,
      },
    },
    handler: async (req, reply) => {
      const ctx = extractCtxFromRequest(req, SERVICE_NAME);
      const result = await opts.mediator.execute('integration-profile.get' as const, ctx, {
        id: (req.params as { id: string }).id,
      });
      return reply.send(result);
    },
  });

  done();
};
