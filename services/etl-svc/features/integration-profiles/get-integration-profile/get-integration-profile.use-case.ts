import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';
import type { IIntegrationProfileRepository } from '@domain/repositories/integration-profile.repo.interface';
import type { IAuthorizationService, Resource } from '@intterra/authz';
import {
  mapIntegrationProfileToDTO,
  type IntegrationProfileResponseDTO,
} from '@features/integration-profiles/schemas/integration-profile.schema';

export const key = 'integration-profile.get' as const;

export type Request = {
  id: UUID;
};

export type Response = {
  profile: IntegrationProfileResponseDTO;
};

export type Deps = {
  integrationProfileRepository: IIntegrationProfileRepository;
  authorizationService: IAuthorizationService;
};

export class GetIntegrationProfile implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { resolvedTenantId, principal } = ctx;
    const { authorizationService, integrationProfileRepository } = this.deps;

    const resource: Resource = {
      kind: 'integration-profile',
      id: request.id.attributes.value,
      tenant: resolvedTenantId,
      service: 'etl-service',
      uri: `tenant/${resolvedTenantId.attributes.value}/integration-profiles/${request.id.attributes.value}`,
    };

    await authorizationService.enforceOrThrow(principal, 'read', resource, 'fine');

    const profile = await integrationProfileRepository.findById(request.id, resolvedTenantId);

    if (!profile) {
      throw new NotFoundError(`IntegrationProfile ${request.id.attributes.value} not found`);
    }

    return {
      profile: mapIntegrationProfileToDTO(profile),
    };
  };
}

export const makeGetIntegrationProfileUseCase = (deps: Deps): GetIntegrationProfile => {
  return new GetIntegrationProfile(deps);
};
