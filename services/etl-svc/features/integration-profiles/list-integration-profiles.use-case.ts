import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import type { IIntegrationProfileRepository } from '@domain/repositories/integration-profile.repo.interface';
import type { IAuthorizationService } from '@intterra/authz';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { IntegrationProfile } from '@domain/entities/integration-profile.entity';
import type { PaginatedResult } from '@domain/repositories/integration-profile.repo.interface';

export const key = 'integration-profile.list' as const;

export type Request = {
  page?: number;
  limit?: number;
  type?: string;
  isActive?: boolean;
  tenantIds?: string[];
};

export type Response = {
  profiles: Array<{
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

/**
 * Helper: Find profiles with pagination
 */
const findProfiles = async (
  repository: IIntegrationProfileRepository,
  request: Request,
): Promise<PaginatedResult<IntegrationProfile>> => {
  try {
    const tenantIds = request.tenantIds?.map(id => new UUID(id));
    return await repository.findMany({ ...request, tenantIds });
  } catch (error) {
    throw new Error(`Failed to fetch profiles: ${error instanceof Error ? error.message : String(error)}`);
  }
};

/**
 * Helper: Format profiles response
 */
const formatProfilesResponse = (result: PaginatedResult<IntegrationProfile>): Response => ({
  profiles: result.data.map((profile: IntegrationProfile) => ({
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
  })),
  total: result.total,
  page: result.page,
  limit: result.limit,
});

export class ListIntegrationProfiles implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (_ctx, request) => {
    const { integrationProfileRepository } = this.deps;

    // TODO: Add authorization check - super admin only
    // await authorizationService.enforceOrThrow(principal, 'integration-profile:list', resource);

    const result = await findProfiles(integrationProfileRepository, request);
    return formatProfilesResponse(result);
  };
}
