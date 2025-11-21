import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import { UUID } from '@intterra/shared-domain/value-objects';
import type {
  IntegrationProfileType,
  DestinationService,
  DataSourceType,
  ScheduleType,
} from '@domain/entities/integration-profile.entity';
import {
  IntegrationProfile,
  type DatabaseConfig,
  type WebServiceConfig,
  type ESRIConfig,
  type FileLocationConfig,
  type ScheduleConfig,
} from '@domain/entities/integration-profile.entity';
import type { IIntegrationProfileRepository } from '@domain/repositories/integration-profile.repo.interface';
import type { IAuthorizationService } from '@intterra/authz';
import type { TemporalClientService } from '@adapters/temporal-client/temporal-client.service';

export const key = 'integration-profile.create' as const;

export type Request = {
  type: IntegrationProfileType;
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
    createdAt: string;
    updatedAt: string;
  };
};

type EventLogDetails = {
  profileId: string;
  profileName: string | null;
  profileType: string;
  dataSourceType: string | null;
  tenantId: string;
  createdBy: string;
  createdAt: string;
  isActive: boolean;
  scheduleCreated: boolean;
  temporalWorkflowId: string | null;
  temporalScheduleId: string | null;
};

export type Deps = {
  integrationProfileRepository: IIntegrationProfileRepository;
  authorizationService: IAuthorizationService;
  temporalClient: TemporalClientService;
};

/**
 * Add version to config objects
 */
const addVersionToConfigs = (request: Request): {
  dbConfig: (typeof request.dbConfig & { version: 1 }) | null;
  webServiceConfig: (typeof request.webServiceConfig & { version: 1 }) | null;
  esriConfig: (typeof request.esriConfig & { version: 1 }) | null;
  fileLocationConfig: (typeof request.fileLocationConfig & { version: 1 }) | null;
} => ({
  dbConfig: request.dbConfig ? { ...request.dbConfig, version: 1 as const } : null,
  webServiceConfig: request.webServiceConfig
    ? {
        ...request.webServiceConfig,
        version: 1 as const,
        ...(request.webServiceConfig.credentials && {
          credentials: { ...request.webServiceConfig.credentials, version: 1 as const },
        }),
      }
    : null,
  esriConfig: request.esriConfig
    ? {
        ...request.esriConfig,
        version: 1 as const,
        ...(request.esriConfig.credentials && {
          credentials: { ...request.esriConfig.credentials, version: 1 as const },
        }),
        ...(request.esriConfig.pagingConfig && {
          pagingConfig: { ...request.esriConfig.pagingConfig, version: 1 as const },
        }),
      }
    : null,
  fileLocationConfig: request.fileLocationConfig
    ? {
        ...request.fileLocationConfig,
        version: 1 as const,
        credentials: {
          ...request.fileLocationConfig.credentials,
          version: 1 as const,
        },
      }
    : null,
  scheduleConfig: request.scheduleConfig ? { ...request.scheduleConfig, version: 1 as const } : null,
});

/**
 * Convert schedule to Temporal format
 */
const convertScheduleToTemporal = (
  scheduleType: ScheduleType | null,
  scheduleConfig: ScheduleConfig | null,
  logger: any,
) => {
  const result = {
    intervalSeconds: undefined as number | undefined,
    cronSchedule: undefined as string | undefined,
  };

  if (!scheduleType || !scheduleConfig) return result;

  logger.info('Converting Cloud Pull schedule to Temporal format', {
    scheduleType,
    scheduleConfig,
  });

  if (scheduleType === 'interval') {
    const value = scheduleConfig.intervalValue || 1;
    const unit = scheduleConfig.intervalUnit || 'minutes';
    if (unit === 'minutes') {
      result.intervalSeconds = value * 60;
    } else if (unit === 'hours') {
      result.intervalSeconds = value * 3600;
    }
    logger.info('Converted interval schedule', { intervalSeconds: result.intervalSeconds });
  } else if (scheduleType === 'specific_time') {
    const freq = scheduleConfig.frequency || 'daily';
    const time = scheduleConfig.time || '00:00';
    const [hour, minute] = time.split(':').map(Number);

    if (freq === 'daily') {
      result.cronSchedule = `${minute} ${hour} * * *`;
    } else if (freq === 'weekly') {
      const dayOfWeek = scheduleConfig.dayOfWeek || 0;
      result.cronSchedule = `${minute} ${hour} * * ${dayOfWeek}`;
    } else if (freq === 'monthly') {
      const dayOfMonth = scheduleConfig.dayOfMonth || 1;
      result.cronSchedule = `${minute} ${hour} ${dayOfMonth} * *`;
    }
    logger.info('Converted specific_time schedule', { cronSchedule: result.cronSchedule });
  }

  return result;
};

/**
 * Create Temporal schedule for profile
 */
const createTemporalSchedule = async (
  profile: IntegrationProfile,
  temporalClient: TemporalClientService,
  principal: any,
  logger: any,
) => {
  const hasSchedule = !!(profile.attributes.scheduleType && profile.attributes.scheduleConfig);
  const workflowId = `workflow-${profile.id.attributes.value}`;
  const scheduleId = `schedule-${profile.id.attributes.value}`;

  logger.info('Checking if schedule should be created for integration profile', {
    profileId: profile.id.attributes.value,
    hasSchedule,
    scheduleType: profile.attributes.scheduleType,
  });

  // Set workflow ID
  profile.setTemporalWorkflowId(workflowId, principal.userId);

  if (!hasSchedule) {
    logger.info('Created profile without schedule (manual triggering only)', {
      workflowId,
      profileId: profile.id.attributes.value,
    });
    return { profile, scheduleCreated: false };
  }

  // Convert and create schedule
  const { intervalSeconds, cronSchedule } = convertScheduleToTemporal(
    profile.attributes.scheduleType ?? null,
    profile.attributes.scheduleConfig ?? null,
    logger,
  );

  try {
    // Validate profile has complete configuration before creating schedule
    const workflowConfig = profile.getWorkflowConfig(); // This will throw if config is incomplete

    await temporalClient.createSchedule({
      scheduleId,
      workflowId,
      workflowType: 'cloudPullWorkflow',
      input: workflowConfig,
      intervalSeconds,
      cronSchedule,
    });

    logger.info('Successfully created Temporal schedule', {
      scheduleId,
      workflowId,
      profileId: profile.id.attributes.value,
      intervalSeconds,
      cronSchedule,
    });

    profile.setTemporalScheduleId(scheduleId, principal.userId);
    return { profile, scheduleCreated: true };
  } catch (error) {
    logger.error('Failed to create Temporal schedule', {
      error: error instanceof Error ? error.message : String(error),
      scheduleId,
      workflowId,
      profileId: profile.id.attributes.value,
    });
    return { profile, scheduleCreated: false };
  }
};

export class CreateIntegrationProfile implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId, logger, events } = ctx;
    const { integrationProfileRepository, temporalClient } = this.deps;

    // Step 1: Prepare configs with versions
    const configs = addVersionToConfigs(request);

    // Step 2: Create profile entity
    const targetTenantId = request.tenantId ? new UUID(request.tenantId) : resolvedTenantId;

    const profile = IntegrationProfile.create(
      {
        tenantId: targetTenantId,
        type: request.type,
        isActive: request.isActive ?? false,
        destinationService: request.destinationService ?? null,
        profileName: request.profileName ?? null,
        dataSourceType: request.dataSourceType ?? null,
        dbConfig: configs.dbConfig,
        webServiceConfig: configs.webServiceConfig,
        esriConfig: configs.esriConfig,
        fileLocationConfig: configs.fileLocationConfig,
        scheduleType: request.scheduleType ?? null,
        scheduleConfig: configs.scheduleConfig,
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

    // Step 3: Save profile
    try {
      let savedProfile = await integrationProfileRepository.save(profile);

      // Step 4: Create Temporal schedule if active
      let scheduleCreated = false;
      if (savedProfile.attributes.isActive) {
        const result = await createTemporalSchedule(savedProfile, temporalClient, principal, logger);
        savedProfile = await integrationProfileRepository.save(result.profile);
        scheduleCreated = result.scheduleCreated;
      }

      // Step 5: Publish event
      const eventDetails: EventLogDetails = {
        profileId: savedProfile.id.attributes.value,
        profileName: savedProfile.attributes.profileName ?? null,
        profileType: savedProfile.attributes.type,
        dataSourceType: savedProfile.attributes.dataSourceType ?? null,
        tenantId: resolvedTenantId.attributes.value,
        createdBy: principal.userId.attributes.value,
        createdAt: savedProfile.createdAt.toISOString(),
        isActive: savedProfile.attributes.isActive,
        scheduleCreated,
        temporalWorkflowId: savedProfile.attributes.temporalWorkflowId ?? null,
        temporalScheduleId: savedProfile.attributes.temporalScheduleId ?? null,
      };
      events.add(key, eventDetails);

      // Step 6: Map to response
      return {
        profile: {
          id: savedProfile.id.attributes.value,
          tenantId: savedProfile.attributes.tenantId.attributes.value,
          type: savedProfile.attributes.type,
          isActive: savedProfile.attributes.isActive,
          destinationService: savedProfile.attributes.destinationService ?? null,
          profileName: savedProfile.attributes.profileName ?? null,
          dataSourceType: savedProfile.attributes.dataSourceType ?? null,
          dbConfig: savedProfile.attributes.dbConfig ?? null,
          webServiceConfig: savedProfile.attributes.webServiceConfig ?? null,
          esriConfig: savedProfile.attributes.esriConfig ?? null,
          fileLocationConfig: savedProfile.attributes.fileLocationConfig ?? null,
          scheduleType: savedProfile.attributes.scheduleType ?? null,
          scheduleConfig: savedProfile.attributes.scheduleConfig ?? null,
          createdAt: savedProfile.createdAt.toISOString(),
          updatedAt: savedProfile.updatedAt.toISOString(),
        },
      };
    } catch (error) {
      throw new Error(`Failed to create profile: ${error instanceof Error ? error.message : String(error)}`);
    }
  };
}
