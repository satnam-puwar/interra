import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import type {
  IIntegrationProfileRepository,
  IntegrationProfileSearchCriteria,
} from '@domain/repositories/integration-profile.repo.interface';
import type { IAuthorizationService, Resource } from '@intterra/authz';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { IntegrationProfileType } from '@domain/entities/integration-profile.entity';
import {
  mapIntegrationProfileToDTO,
  type IntegrationProfileResponseDTO,
} from '@features/integration-profiles/schemas/integration-profile.schema';

export const key = 'integration-profile.list' as const;

export type Request = {
  page?: number;
  limit?: number;
  type?: IntegrationProfileType;
  isActive?: boolean;
  tenantIds?: string[];
};

export type Response = {
  profiles: IntegrationProfileResponseDTO[];
  total: number;
  page: number;
  limit: number;
};

export type Deps = {
  integrationProfileRepository: IIntegrationProfileRepository;
  authorizationService: IAuthorizationService;
};

export class ListIntegrationProfiles implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { authorizationService, integrationProfileRepository } = this.deps;
    const { resolvedTenantId, principal } = ctx;

    const resource: Resource = {
      kind: 'integration-profile',
      tenant: resolvedTenantId,
      service: 'etl-service',
      uri: `tenant/${resolvedTenantId.attributes.value}/integration-profiles`,
    };

    await authorizationService.enforceOrThrow(principal, 'read', resource, 'fine');

    // Build search criteria
    const tenantIds =
      request.tenantIds && request.tenantIds.length > 0 ? request.tenantIds.map(id => new UUID(id)) : undefined;

    const criteria: IntegrationProfileSearchCriteria = {
      ...(request.page !== undefined && { page: request.page }),
      ...(request.limit !== undefined && { limit: request.limit }),
      ...(request.type !== undefined && { type: request.type }),
      ...(request.isActive !== undefined && { isActive: request.isActive }),
      ...(tenantIds !== undefined && { tenantIds }),
    };

    const result = await integrationProfileRepository.findMany(criteria);

    return {
      profiles: result.data.map(profile => mapIntegrationProfileToDTO(profile)),
      total: result.total,
      page: result.page,
      limit: result.limit,
    };
  };
}

export const makeListIntegrationProfilesUseCase = (deps: Deps): ListIntegrationProfiles => {
  return new ListIntegrationProfiles(deps);
};
