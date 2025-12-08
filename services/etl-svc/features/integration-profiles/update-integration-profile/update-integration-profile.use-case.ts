import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';
import type { IntegrationProfile } from '@domain/entities/integration-profile.entity';
import type {
  IntegrationProfileType,
  TargetEntityType,
  ScheduleType,
  ScheduleConfig,
  DatabaseConfig,
  WebServiceConfig,
  ESRIConfig,
  FileLocationConfig,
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
 * Discriminated union for data source updates.
 * When updating data source, both type and config must be provided together.
 */
type DataSourceUpdate =
  | { dataSourceType: 'database'; dataSourceConfig: DatabaseConfig }
  | { dataSourceType: 'web_service'; dataSourceConfig: WebServiceConfig }
  | { dataSourceType: 'esri_service'; dataSourceConfig: ESRIConfig }
  | { dataSourceType: 'file_location'; dataSourceConfig: FileLocationConfig }
  | { dataSourceType?: undefined; dataSourceConfig?: undefined };

export type Request = {
  id: UUID;
  type?: IntegrationProfileType;
  tenantId?: UUID;
  isActive?: boolean;
  targetEntityType?: TargetEntityType;
  profileName?: string;
  scheduleType?: ScheduleType;
  scheduleConfig?: ScheduleConfig;
} & DataSourceUpdate;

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
 * Uses domain entity methods for state changes.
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

  // Update data source if provided - use switch for discriminated union narrowing
  switch (request.dataSourceType) {
    case 'database':
      profile.updateDataSource({ dataSourceType: 'database', dataSourceConfig: request.dataSourceConfig }, userId);
      break;
    case 'web_service':
      profile.updateDataSource({ dataSourceType: 'web_service', dataSourceConfig: request.dataSourceConfig }, userId);
      break;
    case 'esri_service':
      profile.updateDataSource({ dataSourceType: 'esri_service', dataSourceConfig: request.dataSourceConfig }, userId);
      break;
    case 'file_location':
      profile.updateDataSource({ dataSourceType: 'file_location', dataSourceConfig: request.dataSourceConfig }, userId);
      break;
    case undefined:
      // No data source update
      break;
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
    const hasSchedule =
      profile.attributes.scheduleType !== undefined && profile.attributes.scheduleConfig !== undefined;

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
