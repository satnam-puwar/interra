import type { Attachment, AttachmentSearchCriteria, PaginatedResult } from '@domain/entities/';
import type { IAttachmentRepository } from '@domain/repositories/attachment.repo.interface';
import type { IAuthorizationService, Principal, Resource } from '@intterra/authz';
import type { IUseCase } from '@intterra/shared-domain/use-case';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '@src/service-name';

export interface ISearchAttachmentsRequest {
  criteria: AttachmentSearchCriteria;
  principal: Principal;
  tenantId?: UUID;
}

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
    const { criteria, principal, tenantId } = request;
    const targetTenant = tenantId ?? principal.tenantId;
    await this.enforceAttachmentRead(principal, undefined, targetTenant);

    const tenantScopedCriteria = {
      ...criteria,
      tenantId: targetTenant,
    };

    return await this.attachmentRepository.findMany(tenantScopedCriteria);
  }

  private async enforceAttachmentRead(
    principal: Principal,
    attachmentId: UUID | undefined,
    tenantId: UUID,
  ): Promise<void> {
    const resource: Resource = {
      kind: 'attachment',
      id: attachmentId?.attributes.value,
      tenant: tenantId,
      service: SERVICE_NAME,
      uri: `/tenant/${tenantId.attributes.value}/attachments/${attachmentId?.attributes.value}`,
    };
    await this.authorizationService.enforceOrThrow(principal, 'attachment:read', resource);
  }
}
