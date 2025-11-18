import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import type { IWorkflowConfigRepository } from '@domain/repositories/workflow-config.repo.interface';
import type { IAuthorizationService } from '@intterra/authz';
import type { WorkflowStatus, WorkflowType } from '@domain/entities/workflow-config.entity';

export const key = 'workflow.list' as const;

export type Request = {
  page?: number | undefined;
  limit?: number | undefined;
  status?: string | undefined;
  type?: string | undefined;
};

export type Response = {
  workflows: Array<{
    id: string;
    name: string;
    description: string | null;
    type: string;
    status: string;
    config: Record<string, unknown>;
    createdAt: string;
  }>;
  pagination: {
    total: number;
    page: number;
    limit: number;
  };
};

export type Deps = {
  workflowConfigRepository: IWorkflowConfigRepository;
  authorizationService: IAuthorizationService;
};

export class ListWorkflows implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { resolvedTenantId } = ctx;
    const { workflowConfigRepository } = this.deps;

    // TODO: Add authorization check
    // await authorizationService.enforceOrThrow(principal, 'workflow:list', resource);

    const result = await workflowConfigRepository.findMany(
      {
        page: request.page ?? 1,
        limit: request.limit ?? 100,
        status: request.status as WorkflowStatus | undefined,
        type: request.type as WorkflowType | undefined,
      },
      resolvedTenantId,
    );

    return {
      workflows: result.data.map((workflow) => ({
        id: workflow.id.attributes.value,
        name: workflow.attributes.name,
        description: workflow.attributes.description ?? null,
        type: workflow.attributes.type,
        status: workflow.attributes.status,
        config: workflow.attributes.config,
        createdAt: workflow.createdAt.toISOString(),
      })),
      pagination: {
        total: result.total,
        page: result.page,
        limit: result.limit,
      },
    };
  };
}

export const makeListWorkflows = (deps: Deps): ListWorkflows => new ListWorkflows(deps);
