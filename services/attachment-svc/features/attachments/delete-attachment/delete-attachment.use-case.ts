import type { IAttachmentLinkRepository, IAttachmentRepository } from '@domain/repositories/';
import type { IAuthorizationService, Principal, Resource } from '@intterra/authz';
import { BadValueError, NotFoundError } from '@intterra/errors';
import type { IUseCase } from '@intterra/shared-domain/use-case';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '@src/service-name';

export interface DeleteAttachmentRequest {
  id: UUID;
  principal: Principal;
  tenantId?: UUID;
}

export type IDeleteAttachmentUseCase = IUseCase<DeleteAttachmentRequest>;

export class DeleteAttachmentUseCase implements IDeleteAttachmentUseCase {
  constructor(
    private readonly attachmentRepository: IAttachmentRepository,
    private readonly attachmentLinkRepository: IAttachmentLinkRepository,
    private readonly authorizationService: IAuthorizationService,
  ) {}

  async execute(request: DeleteAttachmentRequest): Promise<void> {
    const { id, principal, tenantId } = request;
    const targetTenant = tenantId ?? principal.tenantId;
    await this.enforceAttachmentDelete(principal, id, targetTenant);

    const attachment = await this.attachmentRepository.findById(id, targetTenant);
    if (!attachment) {
      throw new NotFoundError(`Attachment with id ${id.attributes.value} not found`);
    }

    // Check for active links
    const activeLinks = await this.attachmentLinkRepository.findByAttachment(id, targetTenant);
    if (activeLinks.length > 0) {
      throw new BadValueError('Cannot delete attachment with active entity links');
    }

    // Soft delete attachment
    await this.attachmentRepository.delete(id, principal, targetTenant);

    // Note: Physical file deletion should be done via background job for safety
  }

  private async enforceAttachmentDelete(
    principal: Principal,
    attachmentId: UUID,
    tenantId: UUID,
  ): Promise<void> {
    const resource: Resource = {
      kind: 'attachment',
      id: attachmentId.attributes.value,
      tenant: tenantId,
      service: SERVICE_NAME,
      uri: `/tenant/${tenantId.attributes.value}/attachments/${attachmentId.attributes.value}`,
    };
    await this.authorizationService.enforceOrThrow(principal, 'attachment:delete', resource);
  }
}
