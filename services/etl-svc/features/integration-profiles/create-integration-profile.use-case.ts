import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import { UUID } from '@intterra/shared-domain/value-objects';
import {
  IntegrationProfile,
  IntegrationProfileType,
  DestinationService,
  DataSourceType,
  ScheduleType,
  type DatabaseConfig,
  type WebServiceConfig,
  type ESRIServiceConfig,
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
  credentials?: Record<string, unknown>;
  destinationService?: DestinationService;
  // Cloud Pull fields
  profileName?: string;
  dataSourceType?: DataSourceType;
  dbConfig?: DatabaseConfig;
  webServiceConfig?: WebServiceConfig;
  esriConfig?: ESRIServiceConfig;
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
    credentials: Record<string, unknown>;
    destinationService: string | null;
    profileName: string | null;
    dataSourceType: string | null;
    dbConfig: DatabaseConfig | null;
    webServiceConfig: WebServiceConfig | null;
    esriConfig: ESRIServiceConfig | null;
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

export class CreateIntegrationProfile implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId, logger, events } = ctx;
    const { integrationProfileRepository, temporalClient } = this.deps;

    // TODO: Add authorization check
    // await authorizationService.enforceOrThrow(principal, 'integration-profile:create', resource);

    // Use explicitly provided tenantId or fall back to resolved tenant from context
    const targetTenantId = request.tenantId ? new UUID(request.tenantId) : resolvedTenantId;

    // Add version to config objects (frontend doesn't send version, we add it here)
    const dbConfig = request.dbConfig ? { version: 1 as const, ...request.dbConfig } : null;
    const webServiceConfig = request.webServiceConfig
      ? {
          ...request.webServiceConfig,
          version: 1 as const,
          ...(request.webServiceConfig.credentials && {
            credentials: { ...request.webServiceConfig.credentials, version: 1 as const },
          }),
        }
      : null;
    const esriConfig = request.esriConfig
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
      : null;
    const fileLocationConfig = request.fileLocationConfig
      ? {
          ...request.fileLocationConfig,
          version: 1 as const,
          credentials: {
            ...request.fileLocationConfig.credentials,
            version: 1 as const,
          },
        }
      : null;
    const scheduleConfig = request.scheduleConfig ? { ...request.scheduleConfig, version: 1 as const } : null;

    const profile = IntegrationProfile.create(
      {
        tenantId: targetTenantId,
        type: request.type,
        isActive: request.isActive ?? false,
        credentials: request.credentials ?? {},
        destinationService: request.destinationService ?? null,
        // Cloud Pull fields with version
        profileName: request.profileName ?? null,
        dataSourceType: request.dataSourceType ?? null,
        dbConfig,
        webServiceConfig,
        esriConfig,
        fileLocationConfig,
        scheduleType: request.scheduleType ?? null,
        scheduleConfig,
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

    // Create Temporal schedule if the profile is active
    if (savedProfile.attributes.isActive) {
      // Check if schedule configuration is provided
      const hasSchedule = savedProfile.attributes.scheduleType && savedProfile.attributes.scheduleConfig;

      logger.info('Checking if schedule should be created for integration profile', {
        profileId: savedProfile.id.attributes.value,
        hasSchedule,
        scheduleType: savedProfile.attributes.scheduleType,
      });

      // Only create schedule if trigger settings are provided
      if (hasSchedule) {
        // Generate Temporal workflow and schedule IDs
        const workflowId = `workflow-${savedProfile.id.attributes.value}`;
        const scheduleId = `schedule-${savedProfile.id.attributes.value}`;

        // Update profile with workflow tracking info
        savedProfile.setTemporalWorkflowId(workflowId, principal.userId);
        savedProfile.setTemporalScheduleId(scheduleId, principal.userId);
        savedProfile.setWorkflowStatus('active', principal.userId);

        // Convert Cloud Pull schedule to Temporal format
        let intervalSeconds: number | undefined;
        let cronSchedule: string | undefined;

        if (savedProfile.attributes.scheduleConfig) {
          const schedType = savedProfile.attributes.scheduleType;
          const schedConfig = savedProfile.attributes.scheduleConfig;

          logger.info('Converting Cloud Pull schedule to Temporal format', {
            scheduleType: schedType,
            scheduleConfig: schedConfig,
          });

          if (schedType === 'interval') {
            const value = schedConfig.intervalValue || 1;
            const unit = schedConfig.intervalUnit || 'minutes';
            // Convert to seconds
            if (unit === 'minutes') {
              intervalSeconds = value * 60;
            } else if (unit === 'hours') {
              intervalSeconds = value * 3600;
            }
            logger.info('Converted interval schedule', { intervalSeconds });
          } else if (schedType === 'specific_time') {
            const freq = schedConfig.frequency || 'daily';
            const time = schedConfig.time || '00:00';
            const [hour, minute] = time.split(':').map(Number);
            
            if (freq === 'daily') {
              cronSchedule = `${minute} ${hour} * * *`;
            } else if (freq === 'weekly') {
              const dayOfWeek = schedConfig.dayOfWeek || 0;
              cronSchedule = `${minute} ${hour} * * ${dayOfWeek}`;
            } else if (freq === 'monthly') {
              const dayOfMonth = schedConfig.dayOfMonth || 1;
              cronSchedule = `${minute} ${hour} ${dayOfMonth} * *`;
            }
            logger.info('Converted specific_time schedule', { cronSchedule });
          }
          // one_time schedules are not supported by Temporal, would need special handling
        }

        // Create Temporal schedule
        try {
          await temporalClient.createSchedule({
            scheduleId,
            workflowId,
            workflowType: 'etlWorkflow',
            input: savedProfile.getWorkflowConfig(),
            intervalSeconds,
            cronSchedule,
          });

          logger.info('Successfully created Temporal schedule', {
            scheduleId,
            workflowId,
            profileId: savedProfile.id.attributes.value,
            intervalSeconds,
            cronSchedule,
          });

          // Save profile with workflow tracking info
          await integrationProfileRepository.save(savedProfile);
        } catch (error) {
          logger.error('Failed to create Temporal schedule', {
            error,
            scheduleId,
            workflowId,
            profileId: savedProfile.id.attributes.value,
          });
          // Set workflow status to failed
          savedProfile.setWorkflowStatus('failed', principal.userId);
          await integrationProfileRepository.save(savedProfile);
        }
      } else {
        // No schedule, just set workflow ID for manual triggering
        const workflowId = `workflow-${savedProfile.id.attributes.value}`;
        savedProfile.setTemporalWorkflowId(workflowId, principal.userId);
        await integrationProfileRepository.save(savedProfile);
        
        logger.info('Created profile without schedule (manual triggering only)', {
          workflowId,
          profileId: savedProfile.id.attributes.value,
        });
      }
    }

    // Publish event log
    const eventDetails: EventLogDetails = {
      profileId: savedProfile.id.attributes.value,
      profileName: savedProfile.attributes.profileName ?? null,
      profileType: savedProfile.attributes.type,
      dataSourceType: savedProfile.attributes.dataSourceType ?? null,
      tenantId: resolvedTenantId.attributes.value,
      createdBy: principal.userId.attributes.value,
      createdAt: savedProfile.createdAt.toISOString(),
      isActive: savedProfile.attributes.isActive,
      scheduleCreated: !!savedProfile.attributes.temporalScheduleId,
      temporalWorkflowId: savedProfile.attributes.temporalWorkflowId ?? null,
      temporalScheduleId: savedProfile.attributes.temporalScheduleId ?? null,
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
  };
}

