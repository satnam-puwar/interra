import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type {
  IntegrationProfileType,
  TargetEntityType,
  ScheduleType,
  ScheduleConfig,
  DataSourceType,
  DataSourceConfig,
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
 * Request type for creating an integration profile.
 * Uses flat dataSourceType + dataSourceConfig fields matching the entity/DB structure.
 * Entity validates that dataSourceConfig matches the dataSourceType.
 */
export type Request = {
  type: IntegrationProfileType;
  tenantId: UUID;
  isActive?: boolean | undefined;
  targetEntityType?: TargetEntityType | undefined;
  profileName?: string | undefined;
  dataSourceType: DataSourceType;
  dataSourceConfig: DataSourceConfig;
  scheduleType?: ScheduleType | undefined;
  scheduleConfig?: ScheduleConfig | undefined;
};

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
  workflowId: string | null;
  scheduleId: string | null;
};

export type Deps = {
  integrationProfileRepository: IIntegrationProfileRepository;
  authorizationService: IAuthorizationService;
  jobScheduler: IJobScheduler;
};

export class CreateIntegrationProfile implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, events } = ctx;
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

    // Create entity - entity validates that dataSourceConfig matches dataSourceType
    const profile = IntegrationProfile.create(
      {
        tenantId: request.tenantId,
        type: request.type,
        isActive: request.isActive,
        targetEntityType: request.targetEntityType,
        profileName: request.profileName,
        dataSourceType: request.dataSourceType,
        dataSourceConfig: request.dataSourceConfig,
        scheduleType: request.scheduleType,
        scheduleConfig: request.scheduleConfig,
      },
      entityMetadata,
    );

    // Set workflow ID for the profile
    const workflowId = `workflow-${profile.id.attributes.value}`;
    profile.setWorkflowId(workflowId, principal.userId);

    // Create schedule if active and has schedule configuration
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
      }
    }

    // Save the profile
    const savedProfile = await integrationProfileRepository.save(profile);

    const eventDetails: EventLogDetails = {
      profileId: savedProfile.id.attributes.value,
      profileName: savedProfile.attributes.profileName ?? null,
      profileType: savedProfile.attributes.type,
      dataSourceType: request.dataSourceType,
      tenantId: savedProfile.attributes.tenantId.attributes.value,
      createdBy: principal.userId.attributes.value,
      createdAt: savedProfile.createdAt.toISOString(),
      isActive: savedProfile.attributes.isActive,
      workflowId: savedProfile.attributes.workflowId ?? null,
      scheduleId: savedProfile.attributes.scheduleId ?? null,
    };
    events.add(key, eventDetails);

    return {
      profile: mapIntegrationProfileToDTO(savedProfile),
    };
  };
}
