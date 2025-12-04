import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError } from '@intterra/errors';
import type {
  IntegrationProfileType,
  TargetEntityType,
  DataSourceType,
  ScheduleType,
  DataSourceConfig,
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
import type { IAuthorizationService, Resource } from '@intterra/authz';
import type { ITemporalClient } from '@domain/ports/temporal-client.port';
import {
  mapIntegrationProfileToDTO,
  type IntegrationProfileResponseDTO,
} from '@features/integration-profiles/schemas/integration-profile.schema';

export const key = 'integration-profile.create' as const;

/**
 * Discriminated union for schedule request types.
 * When scheduleType is 'interval', 'specific_time', or 'one_time', scheduleConfig is required.
 */
type ScheduleRequest =
  | { scheduleType: 'interval'; scheduleConfig: ScheduleConfig }
  | { scheduleType: 'specific_time'; scheduleConfig: ScheduleConfig }
  | { scheduleType: 'one_time'; scheduleConfig: ScheduleConfig }
  | { scheduleType?: undefined; scheduleConfig?: undefined };

export type Request = {
  type: IntegrationProfileType;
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
  workflowId: string | null;
  scheduleId: string | null;
};

export type Deps = {
  integrationProfileRepository: IIntegrationProfileRepository;
  authorizationService: IAuthorizationService;
  temporalClient: ITemporalClient;
};

/**
 * Validate and parse time string in HH:MM format.
 * Returns validated hour and minute, or throws BadValueError if invalid.
 */
const validateAndParseTime = (time: string | undefined): { hour: number; minute: number } => {
  const defaultTime = { hour: 0, minute: 0 };

  if (time === undefined || time === '') {
    return defaultTime;
  }

  const timePattern = /^(\d{1,2}):(\d{1,2})$/;
  const match = time.match(timePattern);

  if (!match) {
    throw new BadValueError(`Invalid time format: "${time}". Expected format is HH:MM (e.g., "09:30" or "14:00")`);
  }

  const hour = parseInt(match[1], 10);
  const minute = parseInt(match[2], 10);

  if (!Number.isFinite(hour) || !Number.isFinite(minute)) {
    throw new BadValueError(`Invalid time values in "${time}": could not parse hour or minute as numbers`);
  }

  if (hour < 0 || hour > 23) {
    throw new BadValueError(`Invalid hour value ${hour} in time "${time}". Hour must be between 0 and 23`);
  }

  if (minute < 0 || minute > 59) {
    throw new BadValueError(`Invalid minute value ${minute} in time "${time}". Minute must be between 0 and 59`);
  }

  return { hour, minute };
};

/**
 * Validate and build schedule union from request.
 * Throws BadValueError if scheduleConfig is missing when scheduleType requires it.
 */
const buildScheduleUnion = (
  scheduleType: ScheduleType | undefined,
  scheduleConfig: ScheduleConfig | undefined,
): ScheduleRequest => {
  if (scheduleType === 'interval') {
    if (!scheduleConfig) {
      throw new BadValueError('scheduleConfig is required when scheduleType is "interval"');
    }
    return { scheduleType: 'interval' as const, scheduleConfig };
  }
  if (scheduleType === 'specific_time') {
    if (!scheduleConfig) {
      throw new BadValueError('scheduleConfig is required when scheduleType is "specific_time"');
    }
    return { scheduleType: 'specific_time' as const, scheduleConfig };
  }
  if (scheduleType === 'one_time') {
    if (!scheduleConfig) {
      throw new BadValueError('scheduleConfig is required when scheduleType is "one_time"');
    }
    return { scheduleType: 'one_time' as const, scheduleConfig };
  }
  return {};
};

/**
 * Convert schedule to Temporal format
 */
const convertScheduleToTemporal = (
  scheduleType: ScheduleType | null,
  scheduleConfig: ScheduleConfig | null,
  logger: { info: (message: string, context?: Record<string, unknown>) => void },
): { intervalSeconds?: number | undefined; cronSchedule?: string | undefined } => {
  const result: { intervalSeconds?: number | undefined; cronSchedule?: string | undefined } = {
    intervalSeconds: undefined,
    cronSchedule: undefined,
  };

  if (!scheduleType || !scheduleConfig) return result;

  logger.info('Converting Cloud Pull schedule to Temporal format', {
    scheduleType,
    scheduleConfig,
  });

  if (scheduleType === 'interval') {
    const value = scheduleConfig.intervalValue ?? 1;
    const unit = scheduleConfig.intervalUnit ?? 'minutes';
    if (unit === 'minutes') {
      result.intervalSeconds = value * 60;
    } else if (unit === 'hours') {
      result.intervalSeconds = value * 3600;
    }
    logger.info('Converted interval schedule', { intervalSeconds: result.intervalSeconds });
  } else if (scheduleType === 'specific_time') {
    const freq = scheduleConfig.frequency ?? 'daily';
    const { hour, minute } = validateAndParseTime(scheduleConfig.time);

    switch (freq) {
      case 'daily':
        result.cronSchedule = `${minute} ${hour} * * *`;
        break;
      case 'weekly': {
        const dayOfWeek = scheduleConfig.dayOfWeek ?? 0;
        result.cronSchedule = `${minute} ${hour} * * ${dayOfWeek}`;
        break;
      }
      case 'monthly': {
        const dayOfMonth = scheduleConfig.dayOfMonth ?? 1;
        result.cronSchedule = `${minute} ${hour} ${dayOfMonth} * *`;
        break;
      }
    }
    logger.info('Converted specific_time schedule', { cronSchedule: result.cronSchedule, hour, minute });
  }

  return result;
};

/**
 * Create Temporal schedule for profile
 */
const createTemporalSchedule = async (
  profile: IntegrationProfile,
  temporalClient: ITemporalClient,
  integrationProfileRepository: IIntegrationProfileRepository,
  principal: { userId: UUID },
  logger: {
    info: (msg: string, meta?: Record<string, unknown>) => void;
    error: (msg: string, meta?: Record<string, unknown>) => void;
  },
): Promise<{ workflowId: string; scheduleId: string; scheduleCreated: boolean; error?: string }> => {
  const hasSchedule = profile.attributes.scheduleType !== undefined;
  const workflowId = `workflow-${profile.id.attributes.value}`;
  const scheduleId = `schedule-${profile.id.attributes.value}`;

  logger.info('Checking if schedule should be created for integration profile', {
    profileId: profile.id.attributes.value,
    hasSchedule,
    scheduleType: profile.attributes.scheduleType,
  });

  // Set workflow ID
  profile.setWorkflowId(workflowId, principal.userId);

  if (!hasSchedule) {
    logger.info('Created profile without schedule (manual triggering only)', {
      workflowId,
      profileId: profile.id.attributes.value,
    });
    return { workflowId, scheduleId, scheduleCreated: false };
  }

  // Convert and create schedule
  const { intervalSeconds, cronSchedule } = convertScheduleToTemporal(
    profile.attributes.scheduleType,
    profile.attributes.scheduleConfig,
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

    profile.setScheduleId(scheduleId, principal.userId);
    return { workflowId, scheduleId, scheduleCreated: true };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);

    logger.error('Failed to create Temporal schedule, deactivating profile', {
      error: errorMessage,
      scheduleId,
      workflowId,
      profileId: profile.id.attributes.value,
    });

    // Mark the profile as inactive since we couldn't create the schedule
    try {
      profile.deactivate(principal.userId);
      await integrationProfileRepository.save(profile);
      logger.info('Profile deactivated after schedule creation failure', {
        profileId: profile.id.attributes.value,
      });
    } catch (updateError) {
      logger.error('Failed to deactivate profile after schedule creation failure', {
        error: updateError instanceof Error ? updateError.message : String(updateError),
        profileId: profile.id.attributes.value,
      });
    }

    return { workflowId, scheduleId, scheduleCreated: false, error: errorMessage };
  }
};

export class CreateIntegrationProfile implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId, logger, events } = ctx;
    const { authorizationService, integrationProfileRepository, temporalClient } = this.deps;

    // Step 1: Create profile entity
    const targetTenantId =
      request.tenantId != null && request.tenantId !== '' ? new UUID(request.tenantId) : resolvedTenantId;

    const resource: Resource = {
      kind: 'integration-profile',
      tenant: targetTenantId,
      service: 'etl-service',
      uri: `tenant/${targetTenantId.attributes.value}/integration-profiles`,
    };

    await authorizationService.enforceOrThrow(principal, 'create', resource, 'fine');

    const entityMetadata = {
      id: new UUID(),
      createdAt: new Date(),
      updatedAt: new Date(),
      createdBy: principal.userId,
      updatedBy: principal.userId,
      isDeleted: false,
    };

    // Build base fields (non-discriminated union fields)
    const baseFields = {
      tenantId: targetTenantId,
      type: request.type,
      isActive: request.isActive ?? false,
      targetEntityType: request.targetEntityType,
      profileName: request.profileName,
    };

    // Build schedule union with validation (throws BadValueError if invalid)
    const scheduleUnion = buildScheduleUnion(request.scheduleType, request.scheduleConfig);

    // Build data source union and create profile
    const profile = ((): IntegrationProfile => {
      if (!request.dataSourceType || !request.dataSourceConfig) {
        throw new BadValueError('dataSourceType and dataSourceConfig are required to create an integration profile');
      }

      switch (request.dataSourceType) {
        case 'database':
          return IntegrationProfile.create(
            {
              ...baseFields,
              ...scheduleUnion,
              dataSourceType: 'database' as const,
              dataSourceConfig: request.dataSourceConfig as DatabaseConfig,
            },
            entityMetadata,
          );
        case 'web_service':
          return IntegrationProfile.create(
            {
              ...baseFields,
              ...scheduleUnion,
              dataSourceType: 'web_service' as const,
              dataSourceConfig: request.dataSourceConfig as WebServiceConfig,
            },
            entityMetadata,
          );
        case 'esri_service':
          return IntegrationProfile.create(
            {
              ...baseFields,
              ...scheduleUnion,
              dataSourceType: 'esri_service' as const,
              dataSourceConfig: request.dataSourceConfig as ESRIConfig,
            },
            entityMetadata,
          );
        case 'file_location':
          return IntegrationProfile.create(
            {
              ...baseFields,
              ...scheduleUnion,
              dataSourceType: 'file_location' as const,
              dataSourceConfig: request.dataSourceConfig as FileLocationConfig,
            },
            entityMetadata,
          );
        default: {
          const exhaustiveCheck: never = request.dataSourceType;
          throw new BadValueError(`Unsupported dataSourceType: ${String(exhaustiveCheck)}`);
        }
      }
    })();

    // Step 3: Save profile
    try {
      let savedProfile = await integrationProfileRepository.save(profile);

      // Step 4: Create Temporal schedule if active
      let scheduleCreated = false;
      if (savedProfile.attributes.isActive) {
        const { scheduleCreated: created } = await createTemporalSchedule(
          savedProfile,
          temporalClient,
          integrationProfileRepository,
          principal,
          logger,
        );
        scheduleCreated = created;

        // Re-fetch the profile to get the latest state (may have been deactivated on failure)
        if (scheduleCreated) {
          savedProfile = await integrationProfileRepository.save(savedProfile);
        } else {
          // Profile was deactivated by createTemporalSchedule on failure, re-fetch it
          const updatedProfile = await integrationProfileRepository.findById(
            savedProfile.id,
            savedProfile.attributes.tenantId,
          );
          if (updatedProfile) {
            savedProfile = updatedProfile;
          }
        }
      }

      // Step 5: Publish event
      // Use the tenantId from savedProfile to reflect the actual profile tenant,
      // not resolvedTenantId which may differ when request.tenantId was supplied
      const eventDetails: EventLogDetails = {
        profileId: savedProfile.id.attributes.value,
        profileName: savedProfile.attributes.profileName ?? null,
        profileType: savedProfile.attributes.type,
        dataSourceType: savedProfile.attributes.dataSourceType ?? null,
        tenantId: savedProfile.attributes.tenantId.attributes.value,
        createdBy: principal.userId.attributes.value,
        createdAt: savedProfile.createdAt.toISOString(),
        isActive: savedProfile.attributes.isActive,
        scheduleCreated,
        workflowId: savedProfile.attributes.workflowId ?? null,
        scheduleId: savedProfile.attributes.scheduleId ?? null,
      };
      events.add(key, eventDetails);

      // Step 6: Map to response
      return {
        profile: mapIntegrationProfileToDTO(savedProfile),
      };
    } catch (error) {
      if (error instanceof BadValueError) {
        throw error;
      }
      throw new Error(`Failed to create profile: ${error instanceof Error ? error.message : String(error)}`);
    }
  };
}
