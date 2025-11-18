import type { FastifyPluginCallback } from 'fastify';
import type { ETLServiceMediator } from '@src/bootstrap';
import { extractCtxFromRequest, tenantResolutionMiddleware } from '@intterra/http';
import { SERVICE_NAME } from '@src/service-name';
import * as CreateIntegrationProfile from './create-integration-profile.use-case';
import {
  createIntegrationProfileRequestSchema,
  createIntegrationProfileResponseSchema,
} from './integration-profile.schema';

export interface CreateIntegrationProfileRouteOptions {
  mediator: ETLServiceMediator;
}

export const createIntegrationProfileRoute: FastifyPluginCallback<
  CreateIntegrationProfileRouteOptions
> = (fastify, opts, done) => {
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
      req.log.info('=== CREATE INTEGRATION PROFILE REQUEST ===');
      req.log.info({ headers: req.headers }, 'Request headers');
      req.log.info({ userPayload: req.userPayload }, 'User payload from auth middleware');
      req.log.info({ body: req.body }, 'Request body');
      
      const ctx = extractCtxFromRequest(req, SERVICE_NAME);
      req.log.info({ ctx }, 'Extracted context');
      
      const result = await opts.mediator.execute(
        CreateIntegrationProfile.key,
        ctx,
        req.body as CreateIntegrationProfile.Request,
      );
      
      req.log.info({ result }, 'Integration profile created successfully');
      return reply.code(201).send(result);
    },
  });

  done();
};
