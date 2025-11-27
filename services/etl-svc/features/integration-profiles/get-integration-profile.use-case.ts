import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';
import type { IIntegrationProfileRepository } from '@domain/repositories/integration-profile.repo.interface';
import type { IAuthorizationService } from '@intterra/authz';
import type { IntegrationProfile } from '@domain/entities/integration-profile.entity';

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
    dbConfig: Record<string, unknown> | null;
    webServiceConfig: Record<string, unknown> | null;
    esriConfig: Record<string, unknown> | null;
    fileLocationConfig: Record<string, unknown> | null;
    scheduleType: string | null;
    scheduleConfig: Record<string, unknown> | null;
    temporalWorkflowId: string | null;
    temporalScheduleId: string | null;
    createdAt: string;
    updatedAt: string;
    workflowConfig: Record<string, unknown>;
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
    dbConfig: (profile.attributes.dbConfig as Record<string, unknown> | null) ?? null,
    webServiceConfig: (profile.attributes.webServiceConfig as Record<string, unknown> | null) ?? null,
    esriConfig: (profile.attributes.esriConfig as Record<string, unknown> | null) ?? null,
    fileLocationConfig: (profile.attributes.fileLocationConfig as Record<string, unknown> | null) ?? null,
    scheduleType: profile.attributes.scheduleType ?? null,
    scheduleConfig: (profile.attributes.scheduleConfig as Record<string, unknown> | null) ?? null,
    temporalWorkflowId: profile.attributes.temporalWorkflowId ?? null,
    temporalScheduleId: profile.attributes.temporalScheduleId ?? null,
    createdAt: profile.createdAt.toISOString(),
    updatedAt: profile.updatedAt.toISOString(),
    workflowConfig: profile.getWorkflowConfig(),
  },
});

export class GetIntegrationProfile implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { resolvedTenantId } = ctx;
    const { integrationProfileRepository } = this.deps;

    // TODO: Add authorization check
    // await authorizationService.enforceOrThrow(principal, 'integration-profile:read', resource);

    const profile = await findProfile(integrationProfileRepository, new UUID(request.id), resolvedTenantId);
    const validProfile = validateProfileExists(profile);
    return formatProfileResponse(validProfile);
  };
}
