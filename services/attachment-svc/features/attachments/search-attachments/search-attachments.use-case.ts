import type { Attachment, PaginatedResult } from '@domain/entities/';
import type { IAttachmentRepository } from '@domain/repositories';
import type { IAuthorizationService, Principal, Resource } from '@intterra/authz';
import type { Ctx, Handler, KeyedUseCase } from '@intterra/shared-domain/mediator';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '@src/service-name';

export const key = 'attachment.search' as const;

export type Request = {
  criteria: {
    entityType?: string | undefined;
    entityId?: UUID | undefined;
    contentType?: string | undefined;
    fromDate?: Date | undefined;
    toDate?: Date | undefined;
    includeDeleted?: boolean | undefined;
    limit: number;
    cursor?: string | undefined;
    sortOrder: 'asc' | 'desc';
  };
};

export type Response = PaginatedResult<Attachment>;

export type Deps = {
  attachmentRepository: IAttachmentRepository;
  authorizationService: IAuthorizationService;
};

export class SearchAttachments implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;
  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId } = ctx;
    const { criteria } = request;
    const { attachmentRepository, authorizationService } = this.deps;

    await SearchAttachments.enforceAttachmentRead(
      principal,
      undefined,
      resolvedTenantId,
      authorizationService,
    );

    const tenantScopedCriteria = {
      ...criteria,
      tenantId: resolvedTenantId,
    };

    return await attachmentRepository.findMany(tenantScopedCriteria);
  };

  static async enforceAttachmentRead(
    principal: Principal,
    attachmentId: UUID | undefined,
    tenantId: UUID,
    authorizationService: IAuthorizationService,
  ): Promise<void> {
    const baseUri = `/tenant/${tenantId.attributes.value}/attachments`;
    const uri = attachmentId ? `${baseUri}/${attachmentId.attributes.value}` : baseUri;

    const resource: Resource = {
      kind: 'attachment',
      id: attachmentId?.attributes.value,
      tenant: tenantId,
      service: SERVICE_NAME,
      uri,
    };
    await authorizationService.enforceOrThrow(principal, 'attachment:read', resource);
  }
}

export const makeSearchAttachments = (deps: Deps): SearchAttachments => new SearchAttachments(deps);
