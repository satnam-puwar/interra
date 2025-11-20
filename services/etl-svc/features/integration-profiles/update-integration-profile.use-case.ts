import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';
import type {
  IntegrationProfileType,
  DestinationService,
  ScheduleType,
} from '@domain/entities/integration-profile.entity';
import {
  DataSourceType,
  type IntegrationProfile,
  type DatabaseConfig,
  type WebServiceConfig,
  type ESRIConfig,
  type FileLocationConfig,
  type ScheduleConfig,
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
  destinationService?: DestinationService;
  // Cloud Pull fields
  profileName?: string;
  dataSourceType?: DataSourceType;
  dbConfig?: DatabaseConfig;
  webServiceConfig?: WebServiceConfig;
  esriConfig?: ESRIConfig;
  fileLocationConfig?: FileLocationConfig;
  scheduleType?: ScheduleType;
  scheduleConfig?: ScheduleConfig;
};

export type Response = {
  profile: {
    id: string;
    tenantId: string;
    type: string;
    isActive: boolean;
    destinationService: string | null;
    profileName: string | null;
    dataSourceType: string | null;
    dbConfig: DatabaseConfig | null;
    webServiceConfig: WebServiceConfig | null;
    esriConfig: ESRIConfig | null;
    fileLocationConfig: FileLocationConfig | null;
    scheduleType: string | null;
    scheduleConfig: ScheduleConfig | null;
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

// Helper: Apply updates to profile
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
  if (request.destinationService !== undefined) {
    profile.attributes.destinationService = request.destinationService;
    profile.updatedAt = new Date();
    profile.updatedBy = userId;
  }

  // Update Cloud Pull fields
  if (request.profileName !== undefined) {
    profile.attributes.profileName = request.profileName;
    profile.updatedAt = new Date();
    profile.updatedBy = userId;
  }

  // Update data source configuration
  if (request.dataSourceType !== undefined) {
    const { dataSourceType } = request;
    let config: DatabaseConfig | WebServiceConfig | ESRIConfig | FileLocationConfig | undefined;

    if (dataSourceType === DataSourceType.Database && request.dbConfig !== undefined) {
      config = request.dbConfig;
    } else if (dataSourceType === DataSourceType.WebService && request.webServiceConfig !== undefined) {
      config = request.webServiceConfig;
    } else if (dataSourceType === DataSourceType.ESRIService && request.esriConfig !== undefined) {
      config = request.esriConfig;
    } else if (dataSourceType === DataSourceType.FileLocation && request.fileLocationConfig !== undefined) {
      config = request.fileLocationConfig;
    }

    if (config !== undefined) {
      profile.updateDataSourceConfig(dataSourceType, config, userId);
    }
  }

  // Update schedule configuration
  if (request.scheduleType !== undefined && request.scheduleConfig !== undefined) {
    profile.updateCloudPullSchedule(request.scheduleType, request.scheduleConfig, userId);
  }

  return profile;
};

// Helper: Handle schedule pause
const pauseSchedule = async (
  scheduleId: string,
  temporalClient: TemporalClientService,
  logger: Ctx['logger'],
  profileId: string,
) => {
  try {
    await temporalClient.pauseSchedule(scheduleId);
    logger.info('Paused Temporal schedule', { scheduleId, profileId });
    return 'paused' as const;
  } catch (error) {
    logger.error('Failed to pause Temporal schedule', { error, scheduleId, profileId });
    throw new Error(`Failed to pause schedule: ${error instanceof Error ? error.message : String(error)}`);
  }
};

// Helper: Handle schedule unpause
const unpauseSchedule = async (
  scheduleId: string,
  temporalClient: TemporalClientService,
  logger: Ctx['logger'],
  profileId: string,
) => {
  try {
    await temporalClient.unpauseSchedule(scheduleId);
    logger.info('Unpaused Temporal schedule', { scheduleId, profileId });
    return 'unpaused' as const;
  } catch (error) {
    logger.error('Failed to unpause Temporal schedule', { error, scheduleId, profileId });
    throw new Error(`Failed to unpause schedule: ${error instanceof Error ? error.message : String(error)}`);
  }
};

// Helper: Create new schedule
const createSchedule = async (
  profile: IntegrationProfile,
  temporalClient: TemporalClientService,
  logger: Ctx['logger'],
  userId: UUID,
  oldWorkflowId: string | null,
) => {
  try {
    const workflowId = oldWorkflowId || `workflow-${profile.id.attributes.value}`;
    const scheduleId = `schedule-${profile.id.attributes.value}`;

    if (!oldWorkflowId) {
      profile.setTemporalWorkflowId(workflowId, userId);
    }
    profile.setTemporalScheduleId(scheduleId, userId);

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
      scheduleId: `schedule-${profile.id.attributes.value}`,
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
    const { integrationProfileRepository, temporalClient } = this.deps;

    // TODO: Add authorization check
    // await authorizationService.enforceOrThrow(principal, 'integration-profile:update', resource);

    // 1. Find profile
    const foundProfile = await integrationProfileRepository.findById(new UUID(request.id), resolvedTenantId);
    if (!foundProfile) {
      throw new NotFoundError('Integration profile not found');
    }

    // 2. Capture state and apply updates
    const wasActive = foundProfile.attributes.isActive;
    const oldScheduleId = foundProfile.attributes.temporalScheduleId;
    const oldWorkflowId = foundProfile.attributes.temporalWorkflowId;
    const updatedProfile = applyUpdates(foundProfile, request, principal.userId);

    // 3. Save profile
    let profile = await integrationProfileRepository.save(updatedProfile);

    // 4. Handle Temporal schedule updates
    const { isActive } = profile.attributes;
    const hasSchedule = profile.attributes.scheduleType && profile.attributes.scheduleConfig;
    const profileId = profile.id.attributes.value;

    type ScheduleAction = 'created' | 'paused' | 'unpaused' | 'none';
    let scheduleAction: ScheduleAction = 'none';

    // Determine schedule action
    if (oldScheduleId && wasActive && !isActive) {
      // Pause schedule
      try {
        await pauseSchedule(oldScheduleId, temporalClient, logger, profileId);
        scheduleAction = 'paused';
        profile = await integrationProfileRepository.save(profile);
      } catch (error) {
        logger.error('Failed to pause schedule, continuing', { error });
      }
    } else if (oldScheduleId && !wasActive && isActive && hasSchedule) {
      // Unpause schedule
      try {
        await unpauseSchedule(oldScheduleId, temporalClient, logger, profileId);
        scheduleAction = 'unpaused';
        profile = await integrationProfileRepository.save(profile);
      } catch (error) {
        logger.error('Failed to unpause schedule, continuing', { error });
      }
    } else if (!oldScheduleId && isActive && hasSchedule) {
      // Create new schedule
      try {
        const result = await createSchedule(profile, temporalClient, logger, principal.userId, oldWorkflowId ?? null);
        scheduleAction = result.action;
        profile = await integrationProfileRepository.save(result.profile);
      } catch (error) {
        logger.error('Failed to create schedule, continuing', { error });
      }
    }

    // Publish event log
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
      profile: {
        id: profile.id.attributes.value,
        tenantId: profile.attributes.tenantId.attributes.value,
        type: profile.attributes.type,
        isActive: profile.attributes.isActive,
        destinationService: profile.attributes.destinationService ?? null,
        profileName: profile.attributes.profileName ?? null,
        dataSourceType: profile.attributes.dataSourceType ?? null,
        dbConfig: profile.attributes.dbConfig ?? null,
        webServiceConfig: profile.attributes.webServiceConfig ?? null,
        esriConfig: profile.attributes.esriConfig ?? null,
        fileLocationConfig: profile.attributes.fileLocationConfig ?? null,
        scheduleType: profile.attributes.scheduleType ?? null,
        scheduleConfig: profile.attributes.scheduleConfig ?? null,
        updatedAt: profile.updatedAt.toISOString(),
      },
    };
  };
}
