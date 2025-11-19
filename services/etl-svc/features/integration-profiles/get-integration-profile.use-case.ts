import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';
import type { IIntegrationProfileRepository } from '@domain/repositories/integration-profile.repo.interface';
import type { IAuthorizationService } from '@intterra/authz';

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
    credentials: Record<string, unknown>;
    destinationService: string | null;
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
    workflowConfig: Record<string, unknown>;
  };
};

export type Deps = {
  integrationProfileRepository: IIntegrationProfileRepository;
  authorizationService: IAuthorizationService;
};

export class GetIntegrationProfile implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { resolvedTenantId } = ctx;
    const { integrationProfileRepository } = this.deps;

    // TODO: Add authorization check
    // await authorizationService.enforceOrThrow(principal, 'integration-profile:read', resource);

    const profile = await integrationProfileRepository.findById(
      new UUID(request.id),
      resolvedTenantId,
    );

    if (!profile) {
      throw new NotFoundError('Integration profile not found');
    }

    return {
      profile: {
        id: profile.id.attributes.value,
        tenantId: profile.attributes.tenantId.attributes.value,
        type: profile.attributes.type,
        isActive: profile.attributes.isActive,
        credentials: profile.attributes.credentials,
        destinationService: profile.attributes.destinationService ?? null,
        // Cloud Pull fields
        profileName: profile.attributes.profileName ?? null,
        dataSourceType: profile.attributes.dataSourceType ?? null,
        dbConfig: profile.attributes.dbConfig as Record<string, unknown> | null ?? null,
        webServiceConfig: profile.attributes.webServiceConfig as Record<string, unknown> | null ?? null,
        esriConfig: profile.attributes.esriConfig as Record<string, unknown> | null ?? null,
        fileLocationConfig: profile.attributes.fileLocationConfig as Record<string, unknown> | null ?? null,
        scheduleType: profile.attributes.scheduleType ?? null,
        scheduleConfig: profile.attributes.scheduleConfig as Record<string, unknown> | null ?? null,
        createdAt: profile.createdAt.toISOString(),
        updatedAt: profile.updatedAt.toISOString(),
        workflowConfig: profile.getWorkflowConfig(),
      },
    };
  };
}
