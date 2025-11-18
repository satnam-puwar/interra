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
    connectionSettings: Record<string, unknown> | null;
    destination: string | null;
    sourceType?: string;
    sourceUrl?: string;
    fieldMappings?: unknown[];
    triggerIntervalSeconds: number | null;
    triggerCronSchedule: string | null;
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

    // Extract sourceType, sourceUrl, and fieldMappings from connectionSettings if available
    const sourceType = profile.attributes.connectionSettings?.['sourceType'] as string | undefined;
    const sourceUrl = profile.attributes.connectionSettings?.['sourceUrl'] as string | undefined;
    const fieldMappings = profile.attributes.connectionSettings?.['fieldMappings'] as unknown[] | undefined;

    return {
      profile: {
        id: profile.id.attributes.value,
        tenantId: profile.attributes.tenantId.attributes.value,
        type: profile.attributes.type,
        isActive: profile.attributes.isActive,
        credentials: profile.attributes.credentials,
        connectionSettings: profile.attributes.connectionSettings ?? null,
        destination: profile.attributes.destination ?? null,
        ...(sourceType !== undefined && { sourceType }),
        ...(sourceUrl !== undefined && { sourceUrl }),
        ...(fieldMappings !== undefined && { fieldMappings }),
        triggerIntervalSeconds: profile.attributes.triggerIntervalSeconds ?? null,
        triggerCronSchedule: profile.attributes.triggerCronSchedule ?? null,
        createdAt: profile.createdAt.toISOString(),
        updatedAt: profile.updatedAt.toISOString(),
        workflowConfig: profile.getWorkflowConfig(),
      },
    };
  };
}
