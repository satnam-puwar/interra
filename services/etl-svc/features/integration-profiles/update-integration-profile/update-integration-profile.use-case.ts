import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError, BadValueError } from '@intterra/errors';
import type { IntegrationProfile } from '@domain/entities/integration-profile.entity';
import type {
  IntegrationProfileType,
  TargetEntityType,
  ScheduleType,
  DataSourceType,
  DataSourceConfig,
  DatabaseConfig,
  WebServiceConfig,
  ESRIConfig,
  FileLocationConfig,
  ScheduleConfig,
} from '@domain/entities/integration-profile.entity';
import type { IIntegrationProfileRepository } from '@domain/repositories/integration-profile.repo.interface';
import type { IAuthorizationService, Resource } from '@intterra/authz';
import type { ITemporalClient } from '@domain/ports/temporal-client.port';
import {
  mapIntegrationProfileToDTO,
  type IntegrationProfileResponseDTO,
} from '@features/integration-profiles/schemas/integration-profile.schema';

export const key = 'integration-profile.update' as const;

export type Request = {
  id: string;
  type?: IntegrationProfileType;
  tenantId?: string;
  isActive?: boolean;
  targetEntityType?: TargetEntityType;
  // Cloud Pull fields
  profileName?: string;
  dataSourceType?: DataSourceType;
  dataSourceConfig?: DataSourceConfig;
  scheduleType?: ScheduleType;
  scheduleConfig?: ScheduleConfig;
};

export type Response = {
  profile: IntegrationProfileResponseDTO;
};

type ScheduleAction = 'created' | 'paused' | 'unpaused' | 'failed' | 'none';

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
  temporalClient: ITemporalClient;
};

// Helper: Apply updates to profile - domain entity handles validation
const applyUpdates = (profile: IntegrationProfile, request: Request, userId: UUID): IntegrationProfile => {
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

  // Update Cloud Pull fields
  if (request.profileName !== undefined) {
    profile.attributes.profileName = request.profileName;
  }

  // Update data source configuration - domain entity validates config using TypeBox schemas
  if (request.dataSourceType !== undefined && request.dataSourceConfig !== undefined) {
    switch (request.dataSourceType) {
      case 'database':
        profile.updateDataSource(
          { dataSourceType: 'database' as const, dataSourceConfig: request.dataSourceConfig as DatabaseConfig },
          userId,
        );
        break;
      case 'web_service':
        profile.updateDataSource(
          { dataSourceType: 'web_service' as const, dataSourceConfig: request.dataSourceConfig as WebServiceConfig },
          userId,
        );
        break;
      case 'esri_service':
        profile.updateDataSource(
          { dataSourceType: 'esri_service' as const, dataSourceConfig: request.dataSourceConfig as ESRIConfig },
          userId,
        );
        break;
      case 'file_location':
        profile.updateDataSource(
          {
            dataSourceType: 'file_location' as const,
            dataSourceConfig: request.dataSourceConfig as FileLocationConfig,
          },
          userId,
        );
        break;
      default: {
        const exhaustiveCheck: never = request.dataSourceType;
        throw new BadValueError(`Unsupported dataSourceType: ${String(exhaustiveCheck)}`);
      }
    }
  }

  // Update schedule configuration
  if (request.scheduleType !== undefined && request.scheduleConfig !== undefined) {
    profile.updateSchedule(request.scheduleType, request.scheduleConfig, userId);
  }

  return profile;
};

// Helper: Handle schedule pause - throws on failure to ensure consistency
const pauseSchedule = async (
  scheduleId: string,
  temporalClient: ITemporalClient,
  logger: Ctx['logger'],
  profileId: string,
): Promise<'paused'> => {
  try {
    await temporalClient.pauseSchedule(scheduleId);
    logger.info('Paused Temporal schedule', { scheduleId, profileId });
    return 'paused' as const;
  } catch (error) {
    logger.error('Failed to pause Temporal schedule', { error, scheduleId, profileId });
    throw new Error(`Failed to pause schedule: ${error instanceof Error ? error.message : String(error)}`);
  }
};

// Helper: Handle schedule unpause - throws on failure to ensure consistency
const unpauseSchedule = async (
  scheduleId: string,
  temporalClient: ITemporalClient,
  logger: Ctx['logger'],
  profileId: string,
): Promise<'unpaused'> => {
  try {
    await temporalClient.unpauseSchedule(scheduleId);
    logger.info('Unpaused Temporal schedule', { scheduleId, profileId });
    return 'unpaused' as const;
  } catch (error) {
    logger.error('Failed to unpause Temporal schedule', { error, scheduleId, profileId });
    throw new Error(`Failed to unpause schedule: ${error instanceof Error ? error.message : String(error)}`);
  }
};

// Helper: Create new schedule - throws on failure to ensure consistency
const createSchedule = async (
  profile: IntegrationProfile,
  temporalClient: ITemporalClient,
  logger: Ctx['logger'],
  userId: UUID,
  oldWorkflowId: string | undefined,
): Promise<{ action: 'created'; profile: IntegrationProfile }> => {
  const workflowId = oldWorkflowId ?? `workflow-${profile.id.attributes.value}`;
  const scheduleId = `schedule-${profile.id.attributes.value}`;

  try {
    if (oldWorkflowId === undefined || oldWorkflowId === '') {
      profile.setWorkflowId(workflowId, userId);
    }
    profile.setScheduleId(scheduleId, userId);

    // Validate profile has complete configuration before creating schedule
    const workflowConfig = profile.getWorkflowConfig(); // This will throw if config is incomplete

    await temporalClient.createSchedule({
      scheduleId,
      workflowId,
      workflowType: 'cloudPullWorkflow',
      input: workflowConfig,
    });

    logger.info('Created Temporal schedule for updated profile', {
      scheduleId,
      profileId: profile.id.attributes.value,
    });

    return { action: 'created' as const, profile };
  } catch (error) {
    logger.error('Failed to create Temporal schedule', {
      error,
      scheduleId,
      profileId: profile.id.attributes.value,
    });
    throw new Error(`Failed to create schedule: ${error instanceof Error ? error.message : String(error)}`);
  }
};

export class UpdateIntegrationProfile implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId, logger, events } = ctx;
    const { authorizationService, integrationProfileRepository, temporalClient } = this.deps;

    const resource: Resource = {
      kind: 'integration-profile',
      tenant: resolvedTenantId,
      service: 'etl-service',
      uri: `tenant/${resolvedTenantId.attributes.value}/integration-profiles/${request.id}`,
      id: request.id,
    };

    await authorizationService.enforceOrThrow(principal, 'update', resource, 'fine');

    // 1. Find profile
    const foundProfile = await integrationProfileRepository.findById(new UUID(request.id), resolvedTenantId);
    if (!foundProfile) {
      throw new NotFoundError('Integration profile not found');
    }

    // 2. Capture state and apply updates
    const wasActive = foundProfile.attributes.isActive;
    const oldScheduleId = foundProfile.attributes.scheduleId;
    const oldWorkflowId = foundProfile.attributes.workflowId;
    const updatedProfile = applyUpdates(foundProfile, request, principal.userId);

    // 3. Handle Temporal schedule updates - errors are now hard failures
    const { isActive } = updatedProfile.attributes;
    const hasSchedule = updatedProfile.attributes.scheduleType && updatedProfile.attributes.scheduleConfig;
    const profileId = updatedProfile.id.attributes.value;

    let scheduleAction: ScheduleAction = 'none';
    let profile = updatedProfile;

    // Determine schedule action - all operations now throw on failure
    if (oldScheduleId !== undefined && oldScheduleId !== '' && wasActive && !isActive) {
      // Pause schedule - throws if fails
      scheduleAction = await pauseSchedule(oldScheduleId, temporalClient, logger, profileId);
    } else if (oldScheduleId !== undefined && oldScheduleId !== '' && !wasActive && isActive && hasSchedule) {
      // Unpause schedule - throws if fails
      scheduleAction = await unpauseSchedule(oldScheduleId, temporalClient, logger, profileId);
    } else if ((oldScheduleId === undefined || oldScheduleId === '') && isActive && hasSchedule) {
      // Create new schedule - throws if fails
      const result = await createSchedule(profile, temporalClient, logger, principal.userId, oldWorkflowId);
      ({ action: scheduleAction, profile } = result);
    }

    // 4. Save profile only after schedule operation succeeds
    profile = await integrationProfileRepository.save(profile);

    // Publish event log - scheduleAction accurately reflects the outcome
    const eventDetails: EventLogDetails = {
      profileId: profile.id.attributes.value,
      tenantId: resolvedTenantId.attributes.value,
      updatedBy: principal.userId.attributes.value,
      updatedAt: profile.updatedAt.toISOString(),
      wasActive,
      isActive: profile.attributes.isActive,
      scheduleAction,
    };
    events.add(key, eventDetails);

    return {
      profile: mapIntegrationProfileToDTO(profile),
    };
  };
}
