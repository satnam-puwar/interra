import type { FastifyPluginCallback } from 'fastify';
import type { Static } from '@sinclair/typebox';
import type { ETLServiceMediator } from '@src/bootstrap';
import { extractCtxFromRequest, tenantResolutionMiddleware } from '@intterra/http';
import { SERVICE_NAME } from '@src/service-name';
import {
  createIntegrationProfileRequestSchema,
  createIntegrationProfileResponseSchema,
} from '../schemas/integration-profile.schema';

type CreateRequest = Static<typeof createIntegrationProfileRequestSchema>;

export interface CreateIntegrationProfileRouteOptions {
  mediator: ETLServiceMediator;
}

export const createIntegrationProfileRoute: FastifyPluginCallback<CreateIntegrationProfileRouteOptions> = (
  fastify,
  opts,
  done,
) => {
  fastify.route({
    method: 'POST',
    url: '/',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      tags: ['Integration Profiles'],
      summary: 'Create an integration profile',
      body: createIntegrationProfileRequestSchema,
      response: {
        201: createIntegrationProfileResponseSchema,
      },
    },
    handler: async (req, reply) => {
      const ctx = extractCtxFromRequest(req, SERVICE_NAME);
      const result = await opts.mediator.execute('integration-profile.create' as const, ctx, req.body as CreateRequest);

      return reply.code(201).send(result);
    },
  });

  done();
};
