import type { FastifyPluginCallback } from 'fastify';
import type { ETLServiceMediator } from '@src/bootstrap';
import { createWorkflowRoute } from './create-workflow/create-workflow.route';
import { listWorkflowsRoute } from './list-workflows/list-workflows.route';

export interface WorkflowRoutesOptions {
  mediator: ETLServiceMediator;
}

export const workflowRoutes: FastifyPluginCallback<WorkflowRoutesOptions> = (fastify, opts, done) => {
  const { mediator } = opts;
  fastify.register(createWorkflowRoute, { mediator });
  fastify.register(listWorkflowsRoute, { mediator });
  done();
};
