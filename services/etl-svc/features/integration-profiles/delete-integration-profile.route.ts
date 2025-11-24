import type { FastifyPluginCallback } from 'fastify';
import { Type } from '@sinclair/typebox';
import type { ETLServiceMediator } from '@src/bootstrap';
import { extractCtxFromRequest, tenantResolutionMiddleware } from '@intterra/http';
import { SERVICE_NAME } from '@src/service-name';
import * as DeleteIntegrationProfile from './delete-integration-profile.use-case';
import { deleteIntegrationProfileResponseSchema } from './integration-profile.schema';

export interface DeleteIntegrationProfileRouteOptions {
  mediator: ETLServiceMediator;
}

export const deleteIntegrationProfileRoute: FastifyPluginCallback<DeleteIntegrationProfileRouteOptions> = (
  fastify,
  opts,
  done,
) => {
  fastify.route({
    method: 'DELETE',
    url: '/:id',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      tags: ['Integration Profiles'],
      summary: 'Delete an integration profile',
      params: Type.Object({
        id: Type.String({ format: 'uuid' }),
      }),
      response: {
        200: deleteIntegrationProfileResponseSchema,
      },
    },
    handler: async (req, reply) => {
      const ctx = extractCtxFromRequest(req, SERVICE_NAME);
      const result = await opts.mediator.execute(
        DeleteIntegrationProfile.key,
        ctx,
        req.params as DeleteIntegrationProfile.Request,
      );
      return reply.send(result);
    },
  });

  done();
};
