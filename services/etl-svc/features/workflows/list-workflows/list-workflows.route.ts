import type { FastifyPluginCallback } from 'fastify';
import type { ETLServiceMediator } from '@src/bootstrap';
import { extractCtxFromRequest, tenantResolutionMiddleware } from '@intterra/http';
import { SERVICE_NAME } from '@src/service-name';
import { listWorkflowsQuerySchema, listWorkflowsResponseSchema } from './list-workflows.schema';

interface ListWorkflowsQuery {
  page?: number;
  limit?: number;
  status?: string;
  type?: string;
}

export interface ListWorkflowsRouteOptions {
  mediator: ETLServiceMediator;
}

export const listWorkflowsRoute: FastifyPluginCallback<ListWorkflowsRouteOptions> = (fastify, opts, done) => {
  const { mediator } = opts;

  fastify.route({
    method: 'GET',
    url: '/',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      tags: ['Workflows'],
      summary: 'List workflows',
      description: 'Returns a paginated list of workflow configurations',
      querystring: listWorkflowsQuerySchema,
      response: {
        200: listWorkflowsResponseSchema,
      },
    },
    handler: async (req, reply) => {
      const ctx = extractCtxFromRequest(req, SERVICE_NAME);
      const query = req.query as ListWorkflowsQuery;

      const result = await mediator.execute('workflow.list', ctx, {
        page: query.page,
        limit: query.limit,
        status: query.status,
        type: query.type,
      });

      return reply.send(result);
    },
  });

  done();
};
