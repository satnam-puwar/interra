import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import { UUID } from '@intterra/shared-domain/value-objects';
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
import type { IAuthorizationService } from '@intterra/authz';
import type { ITemporalClient } from '@domain/ports/temporal-client.port';

export const key = 'integration-profile.create' as const;

export type Request = {
  type: IntegrationProfileType;
  tenantId?: string;
  isActive?: boolean;
  targetEntityType?: TargetEntityType;
  shouldBatchEntities?: boolean;
  // Cloud Pull fields
  profileName?: string;
  dataSourceType?: DataSourceType;
  dataSourceConfig?: DataSourceConfig;
  scheduleType?: ScheduleType;
  scheduleConfig?: ScheduleConfig;
};

export type Response = {
  profile: {
    id: string;
    tenantId: string;
    type: string;
    isActive: boolean;
    targetEntityType: string | null;
    shouldBatchEntities: boolean;
    profileName: string | null;
    dataSourceType: string | null;
    dataSourceConfig: DatabaseConfig | WebServiceConfig | ESRIConfig | FileLocationConfig | null;
    scheduleType: string | null;
    scheduleConfig: ScheduleConfig | null;
    workflowId: string | null;
    scheduleId: string | null;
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
  workflowId: string | null;
  scheduleId: string | null;
};

export type Deps = {
  integrationProfileRepository: IIntegrationProfileRepository;
  authorizationService: IAuthorizationService;
  temporalClient: ITemporalClient;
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
    const time = scheduleConfig.time ?? '00:00';
    const [hour, minute] = time.split(':').map(Number);

    if (freq === 'daily') {
      result.cronSchedule = `${minute} ${hour} * * *`;
    } else if (freq === 'weekly') {
      const dayOfWeek = scheduleConfig.dayOfWeek ?? 0;
      result.cronSchedule = `${minute} ${hour} * * ${dayOfWeek}`;
    } else if (freq === 'monthly') {
      const dayOfMonth = scheduleConfig.dayOfMonth ?? 1;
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
  temporalClient: ITemporalClient,
  principal: { userId: UUID },
  logger: {
    info: (msg: string, meta?: Record<string, unknown>) => void;
    error: (msg: string, meta?: Record<string, unknown>) => void;
  },
): Promise<{ workflowId: string; scheduleId: string; scheduleCreated: boolean }> => {
  const hasSchedule = profile.attributes.scheduleType !== undefined && profile.attributes.scheduleConfig !== undefined;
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

    profile.setScheduleId(scheduleId, principal.userId);
    return { workflowId, scheduleId, scheduleCreated: true };
  } catch (error) {
    logger.error('Failed to create Temporal schedule', {
      error: error instanceof Error ? error.message : String(error),
      scheduleId,
      workflowId,
      profileId: profile.id.attributes.value,
    });
    return { workflowId, scheduleId, scheduleCreated: false };
  }
};

export class CreateIntegrationProfile implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId, logger, events } = ctx;
    const { integrationProfileRepository, temporalClient } = this.deps;

    // Step 1: Create profile entity
    const targetTenantId =
      request.tenantId != null && request.tenantId !== '' ? new UUID(request.tenantId) : resolvedTenantId;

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
      shouldBatchEntities: request.shouldBatchEntities ?? false,
      profileName: request.profileName,
    };

    // Build schedule union
    const scheduleUnion =
      request.scheduleType === 'interval'
        ? { scheduleType: 'interval' as const, scheduleConfig: request.scheduleConfig! }
        : request.scheduleType === 'specific_time'
        ? { scheduleType: 'specific_time' as const, scheduleConfig: request.scheduleConfig! }
        : request.scheduleType === 'one_time'
        ? { scheduleType: 'one_time' as const, scheduleConfig: request.scheduleConfig! }
        : {};

    // Build data source union and create profile
    const profile = ((): IntegrationProfile => {
      if (!request.dataSourceType || !request.dataSourceConfig) {
        throw new Error('dataSourceType and dataSourceConfig are required to create an integration profile');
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
        default:
          throw new Error(`Unsupported dataSourceType: ${request.dataSourceType}`);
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
          principal,
          logger,
        );
        savedProfile = await integrationProfileRepository.save(savedProfile);
        scheduleCreated = created;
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
        workflowId: savedProfile.attributes.workflowId ?? null,
        scheduleId: savedProfile.attributes.scheduleId ?? null,
      };
      events.add(key, eventDetails);

      // Step 6: Map to response
      return {
        profile: {
          id: savedProfile.id.attributes.value,
          tenantId: savedProfile.attributes.tenantId.attributes.value,
          type: savedProfile.attributes.type,
          isActive: savedProfile.attributes.isActive,
          targetEntityType: savedProfile.attributes.targetEntityType ?? null,
          shouldBatchEntities: savedProfile.attributes.shouldBatchEntities,
          profileName: savedProfile.attributes.profileName ?? null,
          dataSourceType: savedProfile.attributes.dataSourceType ?? null,
          dataSourceConfig: savedProfile.attributes.dataSourceConfig ?? null,
          scheduleType: savedProfile.attributes.scheduleType ?? null,
          scheduleConfig: savedProfile.attributes.scheduleConfig ?? null,
          workflowId: savedProfile.attributes.workflowId ?? null,
          scheduleId: savedProfile.attributes.scheduleId ?? null,
          createdAt: savedProfile.createdAt.toISOString(),
          updatedAt: savedProfile.updatedAt.toISOString(),
        },
      };
    } catch (error) {
      throw new Error(`Failed to create profile: ${error instanceof Error ? error.message : String(error)}`);
    }
  };
}
