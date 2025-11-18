import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';
import {
  IntegrationProfileType,
  ConfigurableDestination,
} from '@domain/entities/integration-profile.entity';
import type { IIntegrationProfileRepository } from '@domain/repositories/integration-profile.repo.interface';
import type { IWorkflowConfigRepository } from '@domain/repositories/workflow-config.repo.interface';
import type { IAuthorizationService } from '@intterra/authz';
import type { TemporalClientService } from '@adapters/temporal-client/temporal-client.service';

export const key = 'integration-profile.update' as const;

export type Request = {
  id: string;
  type?: IntegrationProfileType;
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
    sourceType?: string;
    sourceUrl?: string;
    fieldMappings?: unknown[];
    triggerIntervalSeconds: number | null;
    triggerCronSchedule: string | null;
    updatedAt: string;
  };
};

export type Deps = {
  integrationProfileRepository: IIntegrationProfileRepository;
  workflowConfigRepository: IWorkflowConfigRepository;
  authorizationService: IAuthorizationService;
  temporalClient: TemporalClientService;
};

export class UpdateIntegrationProfile implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId, logger } = ctx;
    const { integrationProfileRepository, workflowConfigRepository, temporalClient } = this.deps;

    // TODO: Add authorization check
    // await authorizationService.enforceOrThrow(principal, 'integration-profile:update', resource);

    const profile = await integrationProfileRepository.findById(
      new UUID(request.id),
      resolvedTenantId,
    );

    if (!profile) {
      throw new NotFoundError('Integration profile not found');
    }

    const wasActive = profile.attributes.isActive;

    // Update attributes
    if (request.type !== undefined) {
      profile.attributes.type = request.type;
    }
    if (request.isActive !== undefined) {
      if (request.isActive) {
        profile.activate(principal.userId);
      } else {
        profile.deactivate(principal.userId);
      }
    }
    if (request.credentials !== undefined) {
      profile.updateCredentials(request.credentials, principal.userId);
    }
    if (request.connectionSettings !== undefined) {
      profile.updateConnectionSettings(request.connectionSettings, principal.userId);
    }
    if (request.destination !== undefined) {
      profile.attributes.destination = request.destination;
      profile.updatedAt = new Date();
      profile.updatedBy = principal.userId;
    }
    if (request.triggerIntervalSeconds !== undefined || request.triggerCronSchedule !== undefined) {
      profile.updateTriggerSchedule(
        request.triggerIntervalSeconds ?? profile.attributes.triggerIntervalSeconds ?? null,
        request.triggerCronSchedule ?? profile.attributes.triggerCronSchedule ?? null,
        principal.userId,
      );
    }

    const savedProfile = await integrationProfileRepository.save(profile);

    // Handle Temporal schedule updates
    const workflowConfigs = await workflowConfigRepository.findByIntegrationProfileId(
      savedProfile.id,
    );
    const workflowConfig = workflowConfigs[0]; // Assuming one workflow per profile

    const isActive = savedProfile.attributes.isActive;
    const hasSchedule =
      savedProfile.attributes.triggerIntervalSeconds || savedProfile.attributes.triggerCronSchedule;

    if (workflowConfig && workflowConfig.attributes.scheduleId) {
      const scheduleId = workflowConfig.attributes.scheduleId;

      try {
        // If deactivated, pause the schedule
        if (wasActive && !isActive) {
          await temporalClient.pauseSchedule(scheduleId);
          workflowConfig.pause(principal.userId);
          await workflowConfigRepository.save(workflowConfig);
          logger.info('Paused Temporal schedule', { scheduleId, profileId: savedProfile.id.attributes.value });
        }
        // If reactivated, unpause the schedule
        else if (!wasActive && isActive && hasSchedule) {
          await temporalClient.unpauseSchedule(scheduleId);
          workflowConfig.activate(principal.userId);
          await workflowConfigRepository.save(workflowConfig);
          logger.info('Unpaused Temporal schedule', { scheduleId, profileId: savedProfile.id.attributes.value });
        }
        // If schedule settings changed, update the schedule
        else if (
          isActive &&
          (request.triggerIntervalSeconds !== undefined || request.triggerCronSchedule !== undefined)
        ) {
          const workflowId = workflowConfig.attributes.temporalWorkflowId!;
          const intervalSeconds = savedProfile.attributes.triggerIntervalSeconds ?? undefined;
          const cronSchedule = savedProfile.attributes.triggerCronSchedule ?? undefined;
          
          await temporalClient.updateSchedule(scheduleId, {
            scheduleId,
            workflowId,
            workflowType: 'etlWorkflow',
            input: savedProfile.getWorkflowConfig(),
            intervalSeconds,
            cronSchedule,
          });
          workflowConfig.updateConfig(savedProfile.getWorkflowConfig(), principal.userId);
          await workflowConfigRepository.save(workflowConfig);
          logger.info('Updated Temporal schedule', { scheduleId, profileId: savedProfile.id.attributes.value });
        }
      } catch (error) {
        logger.error('Failed to update Temporal schedule', {
          error,
          scheduleId,
          profileId: savedProfile.id.attributes.value,
        });
        // Don't fail the update if Temporal operations fail
      }
    }
    // If no workflow exists but profile is now active with schedule, create one
    else if (!workflowConfig && isActive && hasSchedule) {
      logger.info('Creating workflow config for updated profile', {
        profileId: savedProfile.id.attributes.value,
      });
      // TODO: Create workflow config and schedule (similar to create use case)
      // For now, log this case - it shouldn't happen in normal flow
    }

    // Extract sourceType, sourceUrl, and fieldMappings from connectionSettings if available
    const sourceType = savedProfile.attributes.connectionSettings?.['sourceType'] as string | undefined;
    const sourceUrl = savedProfile.attributes.connectionSettings?.['sourceUrl'] as string | undefined;
    const fieldMappings = savedProfile.attributes.connectionSettings?.['fieldMappings'] as unknown[] | undefined;

    return {
      profile: {
        id: savedProfile.id.attributes.value,
        tenantId: savedProfile.attributes.tenantId.attributes.value,
        type: savedProfile.attributes.type,
        isActive: savedProfile.attributes.isActive,
        credentials: savedProfile.attributes.credentials,
        connectionSettings: savedProfile.attributes.connectionSettings ?? null,
        destination: savedProfile.attributes.destination ?? null,
        ...(sourceType !== undefined && { sourceType }),
        ...(sourceUrl !== undefined && { sourceUrl }),
        ...(fieldMappings !== undefined && { fieldMappings }),
        triggerIntervalSeconds: savedProfile.attributes.triggerIntervalSeconds ?? null,
        triggerCronSchedule: savedProfile.attributes.triggerCronSchedule ?? null,
        updatedAt: savedProfile.updatedAt.toISOString(),
      },
    };
  };
}
