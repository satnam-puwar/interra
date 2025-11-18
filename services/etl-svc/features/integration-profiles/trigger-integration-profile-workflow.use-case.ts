import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';
import type { IIntegrationProfileRepository } from '@domain/repositories/integration-profile.repo.interface';
import type { IWorkflowConfigRepository } from '@domain/repositories/workflow-config.repo.interface';
import type { IAuthorizationService } from '@intterra/authz';
import type { TemporalClientService } from '@adapters/temporal-client/temporal-client.service';

export const key = 'integration-profile.trigger-workflow' as const;

export type Request = {
  id: string;
};

export type Response = {
  workflowId: string;
  runId: string;
  message: string;
};

export type Deps = {
  integrationProfileRepository: IIntegrationProfileRepository;
  workflowConfigRepository: IWorkflowConfigRepository;
  authorizationService: IAuthorizationService;
  temporalClient: TemporalClientService;
};

export class TriggerIntegrationProfileWorkflow
  implements KeyedUseCase<Ctx, typeof key, Request, Response>
{
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { resolvedTenantId, logger } = ctx;
    const { integrationProfileRepository, workflowConfigRepository, temporalClient } = this.deps;

    // TODO: Add authorization check
    // await authorizationService.enforceOrThrow(principal, 'integration-profile:trigger', resource);

    const profile = await integrationProfileRepository.findById(
      new UUID(request.id),
      resolvedTenantId,
    );

    if (!profile) {
      throw new NotFoundError('Integration profile not found');
    }

    if (!profile.attributes.isActive) {
      throw new Error('Cannot trigger workflow for inactive profile');
    }

    // Get or create workflow config
    const workflowConfigs = await workflowConfigRepository.findByIntegrationProfileId(profile.id);
    let workflowConfig = workflowConfigs[0];

    if (!workflowConfig) {
      throw new NotFoundError('Workflow configuration not found for this profile');
    }

    // Generate unique workflow ID for this execution
    const timestamp = Date.now();
    const workflowId = `${workflowConfig.attributes.temporalWorkflowId}-${timestamp}`;
    const workflowInput = profile.getWorkflowConfig();

    logger.info('Triggering workflow manually', {
      profileId: profile.id.attributes.value,
      workflowId,
      workflowConfigId: workflowConfig.id.attributes.value,
    });

    try {
      const runId = await temporalClient.startWorkflow(workflowId, 'etlWorkflow', workflowInput);

      logger.info('Workflow triggered successfully', {
        profileId: profile.id.attributes.value,
        workflowId,
        runId,
      });

      return {
        workflowId,
        runId,
        message: 'Workflow started successfully',
      };
    } catch (error) {
      logger.error('Failed to trigger workflow', {
        error,
        profileId: profile.id.attributes.value,
        workflowId,
      });
      throw new Error(`Failed to trigger workflow: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  };
}

export const makeTriggerIntegrationProfileWorkflow = (
  deps: Deps,
): TriggerIntegrationProfileWorkflow => new TriggerIntegrationProfileWorkflow(deps);
