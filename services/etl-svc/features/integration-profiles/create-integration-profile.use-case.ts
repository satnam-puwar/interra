import { Effect, pipe } from 'effect';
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
 * Add version to config objects using Effect
 */
const addVersionToConfigs = (request: Request) =>
  Effect.sync(() => ({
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
  }));

/**
 * Convert schedule to Temporal format using Effect
 */
const convertScheduleToTemporal = (
  scheduleType: ScheduleType | null,
  scheduleConfig: ScheduleConfig | null,
  logger: any,
) =>
  pipe(
    Effect.sync(() => ({
      intervalSeconds: undefined as number | undefined,
      cronSchedule: undefined as string | undefined,
    })),
    Effect.map((result) => {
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
    }),
  );

/**
 * Create Temporal schedule for profile using Effect
 */
const createTemporalSchedule = (
  profile: IntegrationProfile,
  temporalClient: TemporalClientService,
  principal: any,
  logger: any,
) =>
  pipe(
    Effect.sync(() => ({
      hasSchedule: !!(profile.attributes.scheduleType && profile.attributes.scheduleConfig),
      workflowId: `workflow-${profile.id.attributes.value}`,
      scheduleId: `schedule-${profile.id.attributes.value}`,
    })),
    Effect.tap(({ hasSchedule }) =>
      Effect.sync(() =>
        logger.info('Checking if schedule should be created for integration profile', {
          profileId: profile.id.attributes.value,
          hasSchedule,
          scheduleType: profile.attributes.scheduleType,
        }),
      ),
    ),
    Effect.flatMap(({ hasSchedule, workflowId, scheduleId }) => {
      // Set workflow ID
      profile.setTemporalWorkflowId(workflowId, principal.userId);

      if (!hasSchedule) {
        logger.info('Created profile without schedule (manual triggering only)', {
          workflowId,
          profileId: profile.id.attributes.value,
        });
        return Effect.succeed({ profile, scheduleCreated: false });
      }

      // Convert and create schedule
      return pipe(
        convertScheduleToTemporal(profile.attributes.scheduleType ?? null, profile.attributes.scheduleConfig ?? null, logger),
        Effect.flatMap(({ intervalSeconds, cronSchedule }) =>
          Effect.tryPromise({
            try: () =>
              temporalClient.createSchedule({
                scheduleId,
                workflowId,
                workflowType: 'cloudPullWorkflow',
                input: profile.getWorkflowConfig(),
                intervalSeconds,
                cronSchedule,
              }),
            catch: (error) => new Error(`Failed to create Temporal schedule: ${error}`),
          }).pipe(
            Effect.tap(() =>
              Effect.sync(() =>
                logger.info('Successfully created Temporal schedule', {
                  scheduleId,
                  workflowId,
                  profileId: profile.id.attributes.value,
                  intervalSeconds,
                  cronSchedule,
                }),
              ),
            ),
            Effect.map(() => {
              profile.setTemporalScheduleId(scheduleId, principal.userId);
              return { profile, scheduleCreated: true };
            }),
            Effect.catchAll((error) =>
              Effect.sync(() => {
                logger.error('Failed to create Temporal schedule', {
                  error: error instanceof Error ? error.message : String(error),
                  scheduleId,
                  workflowId,
                  profileId: profile.id.attributes.value,
                });
                return { profile, scheduleCreated: false };
              }),
            ),
          ),
        ),
      );
    }),
  );

export class CreateIntegrationProfile implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId, logger, events } = ctx;
    const { integrationProfileRepository, temporalClient } = this.deps;

    const program = pipe(
      // Step 1: Prepare configs with versions
      addVersionToConfigs(request),
      // Step 2: Create profile entity
      Effect.map((configs) => {
        const targetTenantId = request.tenantId ? new UUID(request.tenantId) : resolvedTenantId;

        return IntegrationProfile.create(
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
      }),
      // Step 3: Save profile
      Effect.flatMap((profile) =>
        Effect.tryPromise({
          try: () => integrationProfileRepository.save(profile),
          catch: (error) => new Error(`Failed to save profile: ${error instanceof Error ? error.message : String(error)}`),
        }),
      ),
      // Step 4: Create Temporal schedule if active
      Effect.flatMap((savedProfile) =>
        savedProfile.attributes.isActive
          ? pipe(
              createTemporalSchedule(savedProfile, temporalClient, principal, logger),
              Effect.flatMap(({ profile, scheduleCreated }) =>
                Effect.tryPromise({
                  try: () => integrationProfileRepository.save(profile),
                  catch: (error) => new Error(`Failed to update profile with schedule: ${error instanceof Error ? error.message : String(error)}`),
                }).pipe(Effect.map(() => ({ profile, scheduleCreated }))),
              ),
            )
          : Effect.succeed({ profile: savedProfile, scheduleCreated: false }),
      ),
      // Step 5: Publish event
      Effect.tap(({ profile: savedProfile, scheduleCreated }) =>
        Effect.sync(() => {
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
        }),
      ),
      // Step 6: Map to response
      Effect.map(({ profile: savedProfile }) => ({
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
      })),
    );

    // Run the Effect program
    return Effect.runPromise(program);
  };
}

