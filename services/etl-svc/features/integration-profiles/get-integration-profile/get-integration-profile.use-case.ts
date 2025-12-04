import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';
import type { IIntegrationProfileRepository } from '@domain/repositories/integration-profile.repo.interface';
import type { IAuthorizationService, Resource } from '@intterra/authz';
import type { IntegrationProfile } from '@domain/entities/integration-profile.entity';
import {
  mapIntegrationProfileWithWorkflowConfigToDTO,
  type IntegrationProfileWithWorkflowConfigDTO,
} from '@features/integration-profiles/schemas/integration-profile.schema';

export const key = 'integration-profile.get' as const;

export type Request = {
  id: string;
};

export type Response = {
  profile: IntegrationProfileWithWorkflowConfigDTO;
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

    return {
      profile: mapIntegrationProfileWithWorkflowConfigToDTO(validProfile),
    };
  };
}
