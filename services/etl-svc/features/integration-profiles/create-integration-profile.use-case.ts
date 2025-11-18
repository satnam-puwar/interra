import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import { UUID } from '@intterra/shared-domain/value-objects';
import {
  IntegrationProfile,
  IntegrationProfileType,
  ConfigurableDestination,
} from '@domain/entities/integration-profile.entity';
import { WorkflowConfig } from '@domain/entities/workflow-config.entity';
import type { IIntegrationProfileRepository } from '@domain/repositories/integration-profile.repo.interface';
import type { IWorkflowConfigRepository } from '@domain/repositories/workflow-config.repo.interface';
import type { IAuthorizationService } from '@intterra/authz';
import type { TemporalClientService } from '@adapters/temporal-client/temporal-client.service';

export const key = 'integration-profile.create' as const;

export type Request = {
  type: IntegrationProfileType;
  tenantId?: string;
  isActive?: boolean;
  credentials?: Record<string, unknown>;
  connectionSettings?: Record<string, unknown>;
  destination?: ConfigurableDestination;
  triggerIntervalSeconds?: number;
  triggerCronSchedule?: string;
};

export type Response = {
  profile: {
    id: string;
    tenantId: string;
    type: string;
    isActive: boolean;
    credentials: Record<string, unknown>;
    connectionSettings: Record<string, unknown> | null;
    destination: string | null;
    triggerIntervalSeconds: number | null;
    triggerCronSchedule: string | null;
    createdAt: string;
    updatedAt: string;
  };
};

export type Deps = {
  integrationProfileRepository: IIntegrationProfileRepository;
  workflowConfigRepository: IWorkflowConfigRepository;
  authorizationService: IAuthorizationService;
  temporalClient: TemporalClientService;
};

export class CreateIntegrationProfile implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId, logger } = ctx;
    const { integrationProfileRepository, workflowConfigRepository, temporalClient } = this.deps;

    // TODO: Add authorization check
    // await authorizationService.enforceOrThrow(principal, 'integration-profile:create', resource);

    // Use explicitly provided tenantId or fall back to resolved tenant from context
    const targetTenantId = request.tenantId ? new UUID(request.tenantId) : resolvedTenantId;

    const profile = IntegrationProfile.create(
      {
        tenantId: targetTenantId,
        type: request.type,
        isActive: request.isActive ?? false,
        credentials: request.credentials ?? {},
        connectionSettings: request.connectionSettings ?? null,
        destination: request.destination ?? null,
        triggerIntervalSeconds: request.triggerIntervalSeconds ?? null,
        triggerCronSchedule: request.triggerCronSchedule ?? null,
      },
      {
        id: new UUID(),
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: principal.userId,
        updatedBy: principal.userId,
        isDeleted: false,
      },
    );

    const savedProfile = await integrationProfileRepository.save(profile);

    // Create workflow config if the profile is active (for both scheduled and manual triggering)
    if (savedProfile.attributes.isActive) {
      const hasSchedule =
        savedProfile.attributes.triggerIntervalSeconds || savedProfile.attributes.triggerCronSchedule;

      logger.info('Creating workflow config for integration profile', {
        profileId: savedProfile.id.attributes.value,
        hasSchedule,
        intervalSeconds: savedProfile.attributes.triggerIntervalSeconds,
        cronSchedule: savedProfile.attributes.triggerCronSchedule,
      });

      // Create WorkflowConfig entity
      const workflowType =
        savedProfile.attributes.type === IntegrationProfileType.Configurable
          ? 'configurable-integration'
          : 'built-in-integration';

      const workflowConfig = WorkflowConfig.create(
        {
          integrationProfileId: savedProfile.id,
          name: `${savedProfile.attributes.type}-${savedProfile.id.attributes.value.substring(0, 8)}`,
          description: `Workflow for ${savedProfile.attributes.type} integration profile`,
          type: workflowType,
          status: 'active',
          config: savedProfile.getWorkflowConfig(),
        },
        {
          id: new UUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: principal.userId,
          updatedBy: principal.userId,
          isDeleted: false,
        },
      );

      // Generate Temporal workflow ID
      const workflowId = `workflow-${workflowConfig.id.attributes.value}`;
      workflowConfig.setTemporalWorkflowId(workflowId, principal.userId);

      // Only create schedule if trigger settings are provided
      if (hasSchedule) {
        const scheduleId = `schedule-${workflowConfig.id.attributes.value}`;
        workflowConfig.setScheduleId(scheduleId, principal.userId);

        // Save workflow config with schedule ID
        const savedWorkflowConfig = await workflowConfigRepository.save(workflowConfig);

        // Create Temporal schedule
        try {
          await temporalClient.createSchedule({
            scheduleId,
            workflowId,
            workflowType: 'etlWorkflow',
            input: savedWorkflowConfig.attributes.config,
            intervalSeconds: savedProfile.attributes.triggerIntervalSeconds || undefined,
            cronSchedule: savedProfile.attributes.triggerCronSchedule || undefined,
          });

          logger.info('Successfully created Temporal schedule', {
            scheduleId,
            workflowId,
            profileId: savedProfile.id.attributes.value,
          });
        } catch (error) {
          logger.error('Failed to create Temporal schedule', {
            error,
            scheduleId,
            workflowId,
            profileId: savedProfile.id.attributes.value,
          });
          // Don't fail the entire operation if Temporal schedule creation fails
          // The workflow config is saved, and the schedule can be created later
        }
      } else {
        // No schedule, just save workflow config for manual triggering
        await workflowConfigRepository.save(workflowConfig);
        logger.info('Created workflow config without schedule (manual triggering only)', {
          workflowId,
          profileId: savedProfile.id.attributes.value,
        });
      }
    }

    return {
      profile: {
        id: savedProfile.id.attributes.value,
        tenantId: savedProfile.attributes.tenantId.attributes.value,
        type: savedProfile.attributes.type,
        isActive: savedProfile.attributes.isActive,
        credentials: savedProfile.attributes.credentials,
        connectionSettings: savedProfile.attributes.connectionSettings ?? null,
        destination: savedProfile.attributes.destination ?? null,
        triggerIntervalSeconds: savedProfile.attributes.triggerIntervalSeconds ?? null,
        triggerCronSchedule: savedProfile.attributes.triggerCronSchedule ?? null,
        createdAt: savedProfile.createdAt.toISOString(),
        updatedAt: savedProfile.updatedAt.toISOString(),
      },
    };
  };
}

