import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type {
  IntegrationProfileType,
  TargetEntityType,
  ScheduleConfig,
  DatabaseConfig,
  WebServiceConfig,
  ESRIConfig,
  FileLocationConfig,
  IntegrationProfileAttributes,
} from '@domain/entities/integration-profile.entity';
import { IntegrationProfile } from '@domain/entities/integration-profile.entity';
import type { IIntegrationProfileRepository } from '@domain/repositories/integration-profile.repo.interface';
import type { IAuthorizationService, Resource } from '@intterra/authz';
import type { IJobScheduler } from '@domain/ports/job-scheduler.port';
import {
  mapIntegrationProfileToDTO,
  type IntegrationProfileResponseDTO,
} from '@features/integration-profiles/schemas/integration-profile.schema';

export const key = 'integration-profile.create' as const;

/**
 * Discriminated union for data source configuration.
 * This ensures the correct config type is provided for each data source type.
 */
type DataSourceRequest =
  | { dataSourceType: 'database'; dataSourceConfig: DatabaseConfig }
  | { dataSourceType: 'web_service'; dataSourceConfig: WebServiceConfig }
  | { dataSourceType: 'esri_service'; dataSourceConfig: ESRIConfig }
  | { dataSourceType: 'file_location'; dataSourceConfig: FileLocationConfig };

/**
 * Discriminated union for schedule configuration.
 * When scheduleType is provided, scheduleConfig is required.
 */
type ScheduleRequest =
  | { scheduleType: 'interval'; scheduleConfig: ScheduleConfig }
  | { scheduleType: 'specific_time'; scheduleConfig: ScheduleConfig }
  | { scheduleType: 'one_time'; scheduleConfig: ScheduleConfig }
  | { scheduleType?: undefined; scheduleConfig?: undefined };

/**
 * Request type combining base fields with discriminated unions.
 * The route is responsible for building this request with proper types.
 */
export type Request = {
  type: IntegrationProfileType;
  tenantId: UUID;
  isActive?: boolean;
  targetEntityType?: TargetEntityType;
  profileName?: string;
} & DataSourceRequest &
  ScheduleRequest;

export type Response = {
  profile: IntegrationProfileResponseDTO;
};

type EventLogDetails = {
  profileId: string;
  profileName: string | null;
  profileType: string;
  dataSourceType: string;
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
  jobScheduler: IJobScheduler;
};

/**
 * Build the profile attributes based on request.
 * Uses discriminated union narrowing to ensure correct types.
 */
function buildProfileAttributes(request: Request): IntegrationProfileAttributes {
  const { tenantId, type, isActive, targetEntityType, profileName } = request;

  const baseAttributes = {
    tenantId,
    type,
    isActive: isActive ?? false,
    targetEntityType,
    profileName,
  };

  // Build schedule attributes based on discriminated union
  const scheduleAttributes =
    request.scheduleType !== undefined
      ? { scheduleType: request.scheduleType, scheduleConfig: request.scheduleConfig }
      : {};

  // Build data source attributes and combine with schedule
  switch (request.dataSourceType) {
    case 'database':
      return {
        ...baseAttributes,
        dataSourceType: 'database' as const,
        dataSourceConfig: request.dataSourceConfig,
        ...scheduleAttributes,
      } as IntegrationProfileAttributes;
    case 'web_service':
      return {
        ...baseAttributes,
        dataSourceType: 'web_service' as const,
        dataSourceConfig: request.dataSourceConfig,
        ...scheduleAttributes,
      } as IntegrationProfileAttributes;
    case 'esri_service':
      return {
        ...baseAttributes,
        dataSourceType: 'esri_service' as const,
        dataSourceConfig: request.dataSourceConfig,
        ...scheduleAttributes,
      } as IntegrationProfileAttributes;
    case 'file_location':
      return {
        ...baseAttributes,
        dataSourceType: 'file_location' as const,
        dataSourceConfig: request.dataSourceConfig,
        ...scheduleAttributes,
      } as IntegrationProfileAttributes;
  }
}

export class CreateIntegrationProfile implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, logger, events } = ctx;
    const { authorizationService, integrationProfileRepository, jobScheduler } = this.deps;

    const { tenantId } = request;

    const resource: Resource = {
      kind: 'integration-profile',
      tenant: tenantId,
      service: 'etl-service',
      uri: `tenant/${tenantId.attributes.value}/integration-profiles`,
    };

    await authorizationService.enforceOrThrow(principal, 'create', resource, 'fine');

    // Build entity metadata - Entity base class handles defaults
    const entityMetadata = {
      createdBy: principal.userId,
      updatedBy: principal.userId,
    };

    // Build profile attributes and create entity
    const profileAttributes = buildProfileAttributes(request);
    const profile = IntegrationProfile.create(profileAttributes, entityMetadata);

    // Set workflow ID for the profile
    const workflowId = `workflow-${profile.id.attributes.value}`;
    profile.setWorkflowId(workflowId, principal.userId);

    // Create schedule if active and has schedule configuration
    let scheduleCreated = false;
    const hasSchedule = profile.attributes.scheduleType !== undefined;

    if (profile.attributes.isActive && hasSchedule) {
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
        scheduleCreated = true;
      }

      logger.info('Job schedule creation result', {
        profileId: profile.id.attributes.value,
        scheduleCreated,
        scheduleId: scheduleResult.scheduleId,
      });
    }

    // Save the profile
    const savedProfile = await integrationProfileRepository.save(profile);

    // Publish event
    // Note: dataSourceType comes from request since it's required there,
    // but optional in entity type for update scenarios
    const eventDetails: EventLogDetails = {
      profileId: savedProfile.id.attributes.value,
      profileName: savedProfile.attributes.profileName ?? null,
      profileType: savedProfile.attributes.type,
      dataSourceType: request.dataSourceType,
      tenantId: savedProfile.attributes.tenantId.attributes.value,
      createdBy: principal.userId.attributes.value,
      createdAt: savedProfile.createdAt.toISOString(),
      isActive: savedProfile.attributes.isActive,
      scheduleCreated,
      workflowId: savedProfile.attributes.workflowId ?? null,
      scheduleId: savedProfile.attributes.scheduleId ?? null,
    };
    events.add(key, eventDetails);

    return {
      profile: mapIntegrationProfileToDTO(savedProfile),
    };
  };
}
