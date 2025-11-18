import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import { UUID } from '@intterra/shared-domain/value-objects';
import { WorkflowConfig } from '@domain/entities/workflow-config.entity';
import type { IWorkflowConfigRepository } from '@domain/repositories/workflow-config.repo.interface';
import type { IAuthorizationService } from '@intterra/authz';

export const key = 'workflow.create' as const;

export type Request = {
  name: string;
  description?: string | undefined;
  type: 'etl' | 'data-sync' | 'scheduled-import';
  config: Record<string, unknown>;
};

export type Response = {
  workflow: {
    id: string;
    name: string;
    description: string | null | undefined;
    type: string;
    status: string;
    config: Record<string, unknown>;
    createdAt: string;
  };
};

export type Deps = {
  workflowConfigRepository: IWorkflowConfigRepository;
  authorizationService: IAuthorizationService;
};

export class CreateWorkflow implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId } = ctx;
    const { workflowConfigRepository } = this.deps;

    // TODO: Add authorization check
    // await authorizationService.enforceOrThrow(principal, 'workflow:create', resource);

    const workflow = WorkflowConfig.create(
      {
        tenantId: resolvedTenantId,
        name: request.name,
        description: request.description ?? null,
        type: request.type,
        status: 'active',
        config: request.config,
      },
      {
        id: new UUID(), // Generate new UUID
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: principal.userId,
        updatedBy: principal.userId,
        isDeleted: false,
      },
    );

    const saved = await workflowConfigRepository.save(workflow);

    return {
      workflow: {
        id: saved.id.attributes.value,
        name: saved.attributes.name,
        description: saved.attributes.description,
        type: saved.attributes.type,
        status: saved.attributes.status,
        config: saved.attributes.config,
        createdAt: saved.createdAt.toISOString(),
      },
    };
  };
}

export const makeCreateWorkflow = (deps: Deps): CreateWorkflow => new CreateWorkflow(deps);
