import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';
import type { IIntegrationProfileRepository } from '@domain/repositories/integration-profile.repo.interface';
import type { IAuthorizationService, Resource } from '@intterra/authz';
import type {
  IntegrationProfile,
  DatabaseConfig,
  WebServiceConfig,
  ESRIConfig,
  FileLocationConfig,
  ScheduleConfig,
} from '@domain/entities/integration-profile.entity';

export const key = 'integration-profile.get' as const;

export type Request = {
  id: string;
};

export type Response = {
  profile: {
    id: string;
    tenantId: string;
    type: string;
    isActive: boolean;
    targetEntityType: string | null;
    shouldBatchEntities: boolean;
    // Cloud Pull fields
    profileName: string | null;
    dataSourceType: string | null;
    dataSourceConfig: DatabaseConfig | WebServiceConfig | ESRIConfig | FileLocationConfig | null;
    scheduleType: string | null;
    scheduleConfig: ScheduleConfig | null;
    workflowId: string | null;
    scheduleId: string | null;
    createdAt: string;
    updatedAt: string;
    workflowConfig: Record<string, unknown> | null;
  };
};

export type Deps = {
  integrationProfileRepository: IIntegrationProfileRepository;
  authorizationService: IAuthorizationService;
};

/**
 * Helper: Find profile by ID
 */
const findProfile = async (
  repository: IIntegrationProfileRepository,
  profileId: UUID,
  tenantId: UUID,
): Promise<IntegrationProfile | null> => {
  try {
    return await repository.findById(profileId, tenantId);
  } catch (error) {
    throw new Error(`Failed to find profile: ${error instanceof Error ? error.message : String(error)}`);
  }
};

/**
 * Helper: Validate profile exists
 */
const validateProfileExists = (profile: IntegrationProfile | null): IntegrationProfile => {
  if (profile === null) {
    throw new NotFoundError('Integration profile not found');
  }
  return profile;
};

/**
 * Helper: Safely get workflow config from profile.
 * Returns null if dataSourceType is not set or if getWorkflowConfig throws.
 */
const getWorkflowConfigSafe = (profile: IntegrationProfile): Record<string, unknown> | null => {
  // Check if dataSourceType is defined before calling getWorkflowConfig
  if (profile.attributes.dataSourceType === undefined) {
    return null;
  }

  try {
    return profile.getWorkflowConfig();
  } catch {
    // getWorkflowConfig can throw BadValueError if config is incomplete
    return null;
  }
};

/**
 * Helper: Format profile response
 */
const formatProfileResponse = (profile: IntegrationProfile): Response => ({
  profile: {
    id: profile.id.attributes.value,
    tenantId: profile.attributes.tenantId.attributes.value,
    type: profile.attributes.type,
    isActive: profile.attributes.isActive,
    targetEntityType: profile.attributes.targetEntityType ?? null,
    shouldBatchEntities: profile.attributes.shouldBatchEntities,
    profileName: profile.attributes.profileName ?? null,
    dataSourceType: profile.attributes.dataSourceType ?? null,
    dataSourceConfig: profile.attributes.dataSourceConfig ?? null,
    scheduleType: profile.attributes.scheduleType ?? null,
    scheduleConfig: profile.attributes.scheduleConfig ?? null,
    workflowId: profile.attributes.workflowId ?? null,
    scheduleId: profile.attributes.scheduleId ?? null,
    createdAt: profile.createdAt.toISOString(),
    updatedAt: profile.updatedAt.toISOString(),
    workflowConfig: getWorkflowConfigSafe(profile),
  },
});

export class GetIntegrationProfile implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { resolvedTenantId, principal } = ctx;
    const { authorizationService, integrationProfileRepository } = this.deps;
    const resource: Resource = {
      kind: 'integration-profile',
      id: request.id,
      tenant: resolvedTenantId,
      service: 'etl-service',
      uri: `tenant/${resolvedTenantId.attributes.value}/integration-profiles/${request.id}`,
    };

    await authorizationService.enforceOrThrow(principal, 'read', resource, 'fine');

    const profile = await findProfile(integrationProfileRepository, new UUID(request.id), resolvedTenantId);
    const validProfile = validateProfileExists(profile);
    return formatProfileResponse(validProfile);
  };
}
