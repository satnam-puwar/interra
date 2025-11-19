import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';
import {
  IntegrationProfileType,
  DestinationService,
} from '@domain/entities/integration-profile.entity';
import type { IIntegrationProfileRepository } from '@domain/repositories/integration-profile.repo.interface';
import type { IAuthorizationService } from '@intterra/authz';
import type { TemporalClientService } from '@adapters/temporal-client/temporal-client.service';

export const key = 'integration-profile.update' as const;

export type Request = {
  id: string;
  type?: IntegrationProfileType;
  tenantId?: string;
  isActive?: boolean;
  credentials?: Record<string, unknown>;
  destinationService?: DestinationService;
};

export type Response = {
  profile: {
    id: string;
    tenantId: string;
    type: string;
    isActive: boolean;
    credentials: Record<string, unknown>;
    destinationService: string | null;
    updatedAt: string;
  };
};

type EventLogDetails = {
  profileId: string;
  tenantId: string;
  updatedBy: string;
  updatedAt: string;
  wasActive: boolean;
  isActive: boolean;
  scheduleAction: 'created' | 'updated' | 'paused' | 'unpaused' | 'none';
};

export type Deps = {
  integrationProfileRepository: IIntegrationProfileRepository;
  authorizationService: IAuthorizationService;
  temporalClient: TemporalClientService;
};

export class UpdateIntegrationProfile implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId, logger, events } = ctx;
    const { integrationProfileRepository, temporalClient } = this.deps;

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
    const oldScheduleId = profile.attributes.temporalScheduleId;
    const oldWorkflowId = profile.attributes.temporalWorkflowId;
    let scheduleAction: 'created' | 'updated' | 'paused' | 'unpaused' | 'none' = 'none';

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
    if (request.destinationService !== undefined) {
      profile.attributes.destinationService = request.destinationService;
      profile.updatedAt = new Date();
      profile.updatedBy = principal.userId;
    }

    const savedProfile = await integrationProfileRepository.save(profile);

    // Handle Temporal schedule updates
    const isActive = savedProfile.attributes.isActive;
    const hasSchedule =
      savedProfile.attributes.scheduleType && savedProfile.attributes.scheduleConfig;

    if (oldScheduleId) {
      try {
        // If deactivated, pause the schedule
        if (wasActive && !isActive) {
          await temporalClient.pauseSchedule(oldScheduleId);
          savedProfile.setWorkflowStatus('paused', principal.userId);
          await integrationProfileRepository.save(savedProfile);
          scheduleAction = 'paused';
          logger.info('Paused Temporal schedule', { scheduleId: oldScheduleId, profileId: savedProfile.id.attributes.value });
        }
        // If reactivated, unpause the schedule
        else if (!wasActive && isActive && hasSchedule) {
          await temporalClient.unpauseSchedule(oldScheduleId);
          savedProfile.setWorkflowStatus('active', principal.userId);
          await integrationProfileRepository.save(savedProfile);
          scheduleAction = 'unpaused';
          logger.info('Unpaused Temporal schedule', { scheduleId: oldScheduleId, profileId: savedProfile.id.attributes.value });
        }
      } catch (error) {
        logger.error('Failed to update Temporal schedule', {
          error,
          scheduleId: oldScheduleId,
          profileId: savedProfile.id.attributes.value,
        });
        savedProfile.setWorkflowStatus('failed', principal.userId);
        await integrationProfileRepository.save(savedProfile);
      }
    }
    // If no schedule exists but profile is now active with schedule, create one
    else if (!oldScheduleId && isActive && hasSchedule) {
      logger.info('Creating schedule for updated profile', {
        profileId: savedProfile.id.attributes.value,
      });
      
      const workflowId = oldWorkflowId || `workflow-${savedProfile.id.attributes.value}`;
      const scheduleId = `schedule-${savedProfile.id.attributes.value}`;
      
      if (!oldWorkflowId) {
        savedProfile.setTemporalWorkflowId(workflowId, principal.userId);
      }
      savedProfile.setTemporalScheduleId(scheduleId, principal.userId);
      savedProfile.setWorkflowStatus('active', principal.userId);
      
      try {
        await temporalClient.createSchedule({
          scheduleId,
          workflowId,
          workflowType: 'etlWorkflow',
          input: savedProfile.getWorkflowConfig(),
        });
        
        await integrationProfileRepository.save(savedProfile);
        scheduleAction = 'created';
        logger.info('Created Temporal schedule for updated profile', { scheduleId, profileId: savedProfile.id.attributes.value });
      } catch (error) {
        logger.error('Failed to create Temporal schedule', {
          error,
          scheduleId,
          profileId: savedProfile.id.attributes.value,
        });
        savedProfile.setWorkflowStatus('failed', principal.userId);
        await integrationProfileRepository.save(savedProfile);
      }
    }

    // Publish event log
    const eventDetails: EventLogDetails = {
      profileId: savedProfile.id.attributes.value,
      tenantId: resolvedTenantId.attributes.value,
      updatedBy: principal.userId.attributes.value,
      updatedAt: savedProfile.updatedAt.toISOString(),
      wasActive,
      isActive: savedProfile.attributes.isActive,
      scheduleAction,
    };
    events.add(key, eventDetails);

    return {
      profile: {
        id: savedProfile.id.attributes.value,
        tenantId: savedProfile.attributes.tenantId.attributes.value,
        type: savedProfile.attributes.type,
        isActive: savedProfile.attributes.isActive,
        credentials: savedProfile.attributes.credentials,
        destinationService: savedProfile.attributes.destinationService ?? null,
        updatedAt: savedProfile.updatedAt.toISOString(),
      },
    };
  };
}
