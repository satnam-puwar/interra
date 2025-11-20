import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';
import { Effect, pipe } from 'effect';
import {
  IntegrationProfileType,
  DestinationService,
  DataSourceType,
  ScheduleType,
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
const applyUpdates = (
  profile: IntegrationProfile,
  request: Request,
  userId: UUID,
): IntegrationProfile => {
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
    const dataSourceType = request.dataSourceType;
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
const pauseSchedule = (
  scheduleId: string,
  temporalClient: TemporalClientService,
  logger: Ctx['logger'],
  profileId: string,
) =>
  Effect.tryPromise({
    try: async () => {
      await temporalClient.pauseSchedule(scheduleId);
      logger.info('Paused Temporal schedule', { scheduleId, profileId });
      return 'paused' as const;
    },
    catch: (error) => {
      logger.error('Failed to pause Temporal schedule', { error, scheduleId, profileId });
      return new Error(`Failed to pause schedule: ${error instanceof Error ? error.message : String(error)}`);
    },
  });

// Helper: Handle schedule unpause
const unpauseSchedule = (
  scheduleId: string,
  temporalClient: TemporalClientService,
  logger: Ctx['logger'],
  profileId: string,
) =>
  Effect.tryPromise({
    try: async () => {
      await temporalClient.unpauseSchedule(scheduleId);
      logger.info('Unpaused Temporal schedule', { scheduleId, profileId });
      return 'unpaused' as const;
    },
    catch: (error) => {
      logger.error('Failed to unpause Temporal schedule', { error, scheduleId, profileId });
      return new Error(`Failed to unpause schedule: ${error instanceof Error ? error.message : String(error)}`);
    },
  });

// Helper: Create new schedule
const createSchedule = (
  profile: IntegrationProfile,
  temporalClient: TemporalClientService,
  logger: Ctx['logger'],
  userId: UUID,
  oldWorkflowId: string | null,
) =>
  Effect.tryPromise({
    try: async () => {
      const workflowId = oldWorkflowId || `workflow-${profile.id.attributes.value}`;
      const scheduleId = `schedule-${profile.id.attributes.value}`;
      
      if (!oldWorkflowId) {
        profile.setTemporalWorkflowId(workflowId, userId);
      }
      profile.setTemporalScheduleId(scheduleId, userId);
      
      await temporalClient.createSchedule({
        scheduleId,
        workflowId,
        workflowType: 'etlWorkflow',
        input: profile.getWorkflowConfig(),
      });
      
      logger.info('Created Temporal schedule for updated profile', {
        scheduleId,
        profileId: profile.id.attributes.value,
      });
      
      return { action: 'created' as const, profile };
    },
    catch: (error) => {
      logger.error('Failed to create Temporal schedule', {
        error,
        scheduleId: `schedule-${profile.id.attributes.value}`,
        profileId: profile.id.attributes.value,
      });
      return new Error(`Failed to create schedule: ${error instanceof Error ? error.message : String(error)}`);
    },
  });

export class UpdateIntegrationProfile implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId, logger, events } = ctx;
    const { integrationProfileRepository, temporalClient } = this.deps;

    // TODO: Add authorization check
    // await authorizationService.enforceOrThrow(principal, 'integration-profile:update', resource);

    const updateEffect = pipe(
      // 1. Find profile
      Effect.tryPromise({
        try: () =>
          integrationProfileRepository.findById(new UUID(request.id), resolvedTenantId),
        catch: () => new Error('Failed to fetch profile'),
      }),
      Effect.flatMap((profile) =>
        profile
          ? Effect.succeed(profile)
          : Effect.fail(new NotFoundError('Integration profile not found')),
      ),
      // 2. Capture state and apply updates
      Effect.map((profile) => {
        const wasActive = profile.attributes.isActive;
        const oldScheduleId = profile.attributes.temporalScheduleId;
        const oldWorkflowId = profile.attributes.temporalWorkflowId;
        const updatedProfile = applyUpdates(profile, request, principal.userId);
        return { profile: updatedProfile, wasActive, oldScheduleId, oldWorkflowId };
      }),
      // 3. Save profile
      Effect.flatMap(({ profile, wasActive, oldScheduleId, oldWorkflowId }) =>
        Effect.tryPromise({
          try: () => integrationProfileRepository.save(profile),
          catch: () => new Error('Failed to save profile'),
        }).pipe(
          Effect.map((savedProfile) => ({
            profile: savedProfile,
            wasActive,
            oldScheduleId,
            oldWorkflowId,
          })),
        ),
      ),
      // 4. Handle Temporal schedule updates
      Effect.flatMap(({ profile, wasActive, oldScheduleId, oldWorkflowId }) => {
        const isActive = profile.attributes.isActive;
        const hasSchedule =
          profile.attributes.scheduleType && profile.attributes.scheduleConfig;
        const profileId = profile.id.attributes.value;

        type ScheduleResult = { profile: IntegrationProfile; action: 'created' | 'paused' | 'unpaused' | 'none'; wasActive: boolean };

        // Determine schedule action
        if (oldScheduleId && wasActive && !isActive) {
          // Pause schedule
          return pipe(
            pauseSchedule(oldScheduleId, temporalClient, logger, profileId),
            Effect.catchAll(() => Effect.succeed('none' as const)),
            Effect.flatMap((action) =>
              Effect.tryPromise({
                try: () => integrationProfileRepository.save(profile),
                catch: () => new Error('Failed to save after pause'),
              }).pipe(Effect.map(() => ({ profile, action, wasActive } as ScheduleResult))),
            ),
          );
        } else if (oldScheduleId && !wasActive && isActive && hasSchedule) {
          // Unpause schedule
          return pipe(
            unpauseSchedule(oldScheduleId, temporalClient, logger, profileId),
            Effect.catchAll(() => Effect.succeed('none' as const)),
            Effect.flatMap((action) =>
              Effect.tryPromise({
                try: () => integrationProfileRepository.save(profile),
                catch: () => new Error('Failed to save after unpause'),
              }).pipe(Effect.map(() => ({ profile, action, wasActive } as ScheduleResult))),
            ),
          );
        } else if (!oldScheduleId && isActive && hasSchedule) {
          // Create new schedule
          return pipe(
            createSchedule(profile, temporalClient, logger, principal.userId, oldWorkflowId ?? null),
            Effect.catchAll(() => Effect.succeed({ action: 'none' as const, profile })),
            Effect.flatMap(({ action, profile: updatedProfile }) =>
              Effect.tryPromise({
                try: () => integrationProfileRepository.save(updatedProfile),
                catch: () => new Error('Failed to save after create'),
              }).pipe(Effect.map((saved) => ({ profile: saved, action, wasActive } as ScheduleResult))),
            ),
          );
        } else {
          // No schedule changes
          return Effect.succeed({ profile, action: 'none' as const, wasActive } as ScheduleResult);
        }
      }),
    );

    const result = await Effect.runPromise(updateEffect);
    const { profile: savedProfile, action: scheduleAction, wasActive } = result;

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
        destinationService: savedProfile.attributes.destinationService ?? null,
        profileName: savedProfile.attributes.profileName ?? null,
        dataSourceType: savedProfile.attributes.dataSourceType ?? null,
        dbConfig: savedProfile.attributes.dbConfig ?? null,
        webServiceConfig: savedProfile.attributes.webServiceConfig ?? null,
        esriConfig: savedProfile.attributes.esriConfig ?? null,
        fileLocationConfig: savedProfile.attributes.fileLocationConfig ?? null,
        scheduleType: savedProfile.attributes.scheduleType ?? null,
        scheduleConfig: savedProfile.attributes.scheduleConfig ?? null,
        updatedAt: savedProfile.updatedAt.toISOString(),
      },
    };
  };
}
