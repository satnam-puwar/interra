import type { Attachment, PaginatedResult } from '@domain/entities/';
import type { IAttachmentRepository } from '@domain/repositories';
import type { IAuthorizationService, Principal, Resource } from '@intterra/authz';
import type { IUseCase, UseCaseRequest } from '@intterra/shared-domain/use-case';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '@src/service-name';

export type ISearchAttachmentsRequest = UseCaseRequest<{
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
}>;

export type ISearchAttachmentsResponse = PaginatedResult<Attachment>;

export type ISearchAttachmentsUseCase = IUseCase<
  ISearchAttachmentsRequest,
  ISearchAttachmentsResponse
>;

export class SearchAttachmentsUseCase implements ISearchAttachmentsUseCase {
  constructor(
    private readonly attachmentRepository: IAttachmentRepository,
    private readonly authorizationService: IAuthorizationService,
  ) {}

  async execute(request: ISearchAttachmentsRequest): Promise<ISearchAttachmentsResponse> {
    const {
      data: { criteria },
      context: { principal, tenantId },
    } = request;
    await this.enforceAttachmentRead(principal, undefined, tenantId);

    const tenantScopedCriteria = {
      ...criteria,
      tenantId,
    };

    return await this.attachmentRepository.findMany(tenantScopedCriteria);
  }

  private async enforceAttachmentRead(
    principal: Principal,
    attachmentId: UUID | undefined,
    tenantId: UUID,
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
    await this.authorizationService.enforceOrThrow(principal, 'attachment:read', resource);
  }
}
