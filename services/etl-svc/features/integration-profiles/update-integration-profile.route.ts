import type { FastifyPluginCallback } from 'fastify';
import { Type } from '@sinclair/typebox';
import type { ETLServiceMediator } from '@src/bootstrap';
import { extractCtxFromRequest, tenantResolutionMiddleware } from '@intterra/http';
import { SERVICE_NAME } from '@src/service-name';
import * as UpdateIntegrationProfile from './update-integration-profile.use-case';
import {
  updateIntegrationProfileRequestSchema,
  updateIntegrationProfileResponseSchema,
} from './integration-profile.schema';

export interface UpdateIntegrationProfileRouteOptions {
  mediator: ETLServiceMediator;
}

export const updateIntegrationProfileRoute: FastifyPluginCallback<UpdateIntegrationProfileRouteOptions> = (
  fastify,
  opts,
  done,
) => {
  fastify.route({
    method: 'PATCH',
    url: '/:id',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      tags: ['Integration Profiles'],
      summary: 'Update an integration profile',
      params: Type.Object({
        id: Type.String({ format: 'uuid' }),
      }),
      body: updateIntegrationProfileRequestSchema,
      response: {
        200: updateIntegrationProfileResponseSchema,
      },
    },
    handler: async (req, reply) => {
      const ctx = extractCtxFromRequest(req, SERVICE_NAME);
      const result = await opts.mediator.execute(UpdateIntegrationProfile.key, ctx, {
        ...(req.params as { id: string }),
        ...(req.body as Omit<UpdateIntegrationProfile.Request, 'id'>),
      });
      return reply.send(result);
    },
  });

  done();
};
