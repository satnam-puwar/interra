import type { FastifyPluginCallback } from 'fastify';
import type { ETLServiceMediator } from '@src/bootstrap';
import { extractCtxFromRequest, tenantResolutionMiddleware } from '@intterra/http';
import { SERVICE_NAME } from '@src/service-name';
import { Type } from '@sinclair/typebox';

export interface TriggerIntegrationProfileWorkflowRouteOptions {
  mediator: ETLServiceMediator;
}

export const triggerIntegrationProfileWorkflowRoute: FastifyPluginCallback<
  TriggerIntegrationProfileWorkflowRouteOptions
> = (fastify, opts, done) => {
  fastify.route({
    method: 'POST',
    url: '/:id/trigger',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      tags: ['Integration Profiles'],
      summary: 'Trigger workflow for an integration profile',
      params: Type.Object({
        id: Type.String({ format: 'uuid' }),
      }),
      response: {
        200: Type.Object({
          workflowId: Type.String(),
          runId: Type.String(),
          message: Type.String(),
        }),
      },
    },
    handler: async (req, reply) => {
      const ctx = extractCtxFromRequest(req, SERVICE_NAME);
      const { id } = req.params as { id: string };

      const result = await opts.mediator.execute('integration-profile.trigger-workflow', ctx, {
        id,
      });

      return reply.code(200).send(result);
    },
  });

  done();
};
