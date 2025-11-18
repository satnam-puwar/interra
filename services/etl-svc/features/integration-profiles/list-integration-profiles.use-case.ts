import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import type { IIntegrationProfileRepository } from '@domain/repositories/integration-profile.repo.interface';
import type { IAuthorizationService } from '@intterra/authz';

export const key = 'integration-profile.list' as const;

export type Request = {
  page?: number;
  limit?: number;
  type?: string;
  isActive?: boolean;
};

export type Response = {
  profiles: Array<{
    id: string;
    tenantId: string;
    type: string;
    isActive: boolean;
    credentials: Record<string, unknown>;
    connectionSettings: Record<string, unknown> | null;
    destination: string | null;
    triggerIntervalSeconds: number | null;
    triggerCronSchedule: string | null;
    createdAt: string;
    updatedAt: string;
  }>;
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
    const { resolvedTenantId } = ctx;
    const { integrationProfileRepository } = this.deps;

    // TODO: Add authorization check
    // await authorizationService.enforceOrThrow(principal, 'integration-profile:list', resource);

    const result = await integrationProfileRepository.findMany(request, resolvedTenantId);

    return {
      profiles: result.data.map((profile) => ({
        id: profile.id.attributes.value,
        tenantId: profile.attributes.tenantId.attributes.value,
        type: profile.attributes.type,
        isActive: profile.attributes.isActive,
        credentials: profile.attributes.credentials,
        connectionSettings: profile.attributes.connectionSettings ?? null,
        destination: profile.attributes.destination ?? null,
        triggerIntervalSeconds: profile.attributes.triggerIntervalSeconds ?? null,
        triggerCronSchedule: profile.attributes.triggerCronSchedule ?? null,
        createdAt: profile.createdAt.toISOString(),
        updatedAt: profile.updatedAt.toISOString(),
      })),
      total: result.total,
      page: result.page,
      limit: result.limit,
    };
  };
}
