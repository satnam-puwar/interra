import type { FastifyPluginCallback } from 'fastify';
import type { ETLServiceMediator } from '@src/bootstrap';
import { extractCtxFromRequest, tenantResolutionMiddleware } from '@intterra/http';
import { SERVICE_NAME } from '@src/service-name';
import {
  createWorkflowRequestSchema,
  createWorkflowResponseSchema,
} from './create-workflow.schema';

interface CreateWorkflowRequest {
  name: string;
  description?: string;
  type: 'etl' | 'data-sync' | 'scheduled-import';
  config: Record<string, unknown>;
}

export interface CreateWorkflowRouteOptions {
  mediator: ETLServiceMediator;
}

export const createWorkflowRoute: FastifyPluginCallback<CreateWorkflowRouteOptions> = (fastify, opts, done) => {
  const { mediator } = opts;

  fastify.route({
    method: 'POST',
    url: '/',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      tags: ['Workflows'],
      summary: 'Create a new workflow',
      description: 'Creates a new ETL workflow configuration',
      body: createWorkflowRequestSchema,
      response: {
        201: createWorkflowResponseSchema,
      },
    },
    handler: async (req, reply) => {
      const ctx = extractCtxFromRequest(req, SERVICE_NAME);
      const body = req.body as CreateWorkflowRequest;

      const result = await mediator.execute('workflow.create', ctx, {
        name: body.name,
        description: body.description,
        type: body.type,
        config: body.config,
      });

      return reply.code(201).send(result);
    },
  });

  done();
};
