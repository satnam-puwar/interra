import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';
import type {
  IntegrationProfile,
  IntegrationProfileType,
  TargetEntityType,
  ScheduleType,
  ScheduleConfig,
  DataSourceType,
  DataSourceConfig,
} from '@domain/entities/integration-profile.entity';
import type { IIntegrationProfileRepository } from '@domain/repositories/integration-profile.repo.interface';
import type { IAuthorizationService, Resource } from '@intterra/authz';
import type { IJobScheduler } from '@domain/ports/job-scheduler.port';
import {
  mapIntegrationProfileToDTO,
  type IntegrationProfileResponseDTO,
} from '@features/integration-profiles/schemas/integration-profile.schema';

export const key = 'integration-profile.update' as const;

/**
 * Request type for updating an integration profile.
 * When updating data source, both dataSourceType and dataSourceConfig must be provided together.
 * Entity validates that dataSourceConfig matches the dataSourceType.
 */
export type Request = {
  id: UUID;
  type?: IntegrationProfileType | undefined;
  tenantId?: UUID | undefined;
  isActive?: boolean | undefined;
  targetEntityType?: TargetEntityType | undefined;
  profileName?: string | undefined;
  scheduleType?: ScheduleType | undefined;
  scheduleConfig?: ScheduleConfig | undefined;
  dataSourceType?: DataSourceType | undefined;
  dataSourceConfig?: DataSourceConfig | undefined;
};

export type Response = {
  profile: IntegrationProfileResponseDTO;
};

type ScheduleAction = 'created' | 'paused' | 'unpaused' | 'none';

type EventLogDetails = {
  profileId: string;
  tenantId: string;
  updatedBy: string;
  updatedAt: string;
  wasActive: boolean;
  isActive: boolean;
  scheduleAction: ScheduleAction;
};

export type Deps = {
  integrationProfileRepository: IIntegrationProfileRepository;
  authorizationService: IAuthorizationService;
  jobScheduler: IJobScheduler;
};

/**
 * Apply updates to profile entity.
 * Uses entity methods that validate and handle type narrowing internally.
 */
const applyUpdates = (profile: IntegrationProfile, request: Request, userId: UUID): void => {
  if (request.type !== undefined) {
    profile.attributes.type = request.type;
  }

  if (request.isActive !== undefined) {
    if (request.isActive) {
      profile.activate(userId);
    } else {
      profile.deactivate(userId);
    }
  }

  if (request.targetEntityType !== undefined) {
    profile.attributes.targetEntityType = request.targetEntityType;
  }

  if (request.profileName !== undefined) {
    profile.attributes.profileName = request.profileName;
  }

  // Update data source if both type and config are provided
  // Entity validates dataSourceConfig matches dataSourceType at runtime
  const { dataSourceType, dataSourceConfig } = request;
  if (dataSourceType !== undefined && dataSourceConfig !== undefined) {
    profile.updateDataSource({ dataSourceType, dataSourceConfig }, userId);
  }

  // Update schedule if provided
  if (request.scheduleType !== undefined && request.scheduleConfig !== undefined) {
    profile.updateSchedule(request.scheduleType, request.scheduleConfig, userId);
  }
};

export class UpdateIntegrationProfile implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId, logger, events } = ctx;
    const { authorizationService, integrationProfileRepository, jobScheduler } = this.deps;

    const resource: Resource = {
      kind: 'integration-profile',
      tenant: resolvedTenantId,
      service: 'etl-service',
      uri: `tenant/${resolvedTenantId.attributes.value}/integration-profiles/${request.id.attributes.value}`,
      id: request.id.attributes.value,
    };

    await authorizationService.enforceOrThrow(principal, 'update', resource, 'fine');

    // Find profile
    const profile = await integrationProfileRepository.findById(request.id, resolvedTenantId);
    if (!profile) {
      throw new NotFoundError('Integration profile not found');
    }

    // Capture state before updates
    const wasActive = profile.attributes.isActive;
    const oldScheduleId = profile.attributes.scheduleId;
    const oldWorkflowId = profile.attributes.workflowId;
    const hasOldScheduleId = typeof oldScheduleId === 'string' && oldScheduleId.length > 0;
    const hasOldWorkflowId = typeof oldWorkflowId === 'string' && oldWorkflowId.length > 0;

    // Apply updates to profile
    applyUpdates(profile, request, principal.userId);

    const { isActive } = profile.attributes;
    // Due to discriminated union, scheduleType defined means scheduleConfig is also defined
    const hasSchedule = profile.attributes.scheduleType !== undefined;

    let scheduleAction: ScheduleAction = 'none';

    // Handle schedule state changes
    if (hasOldScheduleId && wasActive && !isActive) {
      // Pause schedule when deactivating
      await jobScheduler.pauseSchedule(oldScheduleId);
      scheduleAction = 'paused';
      logger.info('Paused job schedule', { scheduleId: oldScheduleId, profileId: profile.id.attributes.value });
    } else if (hasOldScheduleId && !wasActive && isActive && hasSchedule) {
      // Unpause schedule when reactivating
      await jobScheduler.unpauseSchedule(oldScheduleId);
      scheduleAction = 'unpaused';
      logger.info('Unpaused job schedule', { scheduleId: oldScheduleId, profileId: profile.id.attributes.value });
    } else if (!hasOldScheduleId && isActive && hasSchedule) {
      // Create new schedule
      const workflowId = hasOldWorkflowId ? oldWorkflowId : `workflow-${profile.id.attributes.value}`;

      if (!hasOldWorkflowId) {
        profile.setWorkflowId(workflowId, principal.userId);
      }

      const workflowConfig = profile.getWorkflowConfig();

      const scheduleResult = await jobScheduler.createSchedule({
        scheduleId: `schedule-${profile.id.attributes.value}`,
        workflowId,
        workflowType: 'cloudPullWorkflow',
        input: workflowConfig,
        scheduleType: profile.attributes.scheduleType,
        scheduleConfig: profile.attributes.scheduleConfig,
      });

      if (scheduleResult.scheduleCreated) {
        profile.setScheduleId(scheduleResult.scheduleId, principal.userId);
        scheduleAction = 'created';
      }

      logger.info('Job schedule creation result', {
        profileId: profile.id.attributes.value,
        scheduleCreated: scheduleResult.scheduleCreated,
        scheduleId: scheduleResult.scheduleId,
      });
    }

    // Save profile after schedule operations succeed
    const savedProfile = await integrationProfileRepository.save(profile);

    // Publish event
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
      profile: mapIntegrationProfileToDTO(savedProfile),
    };
  };
}
