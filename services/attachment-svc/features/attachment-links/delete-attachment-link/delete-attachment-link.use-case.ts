import type { IAttachmentLinkRepository } from '@domain/repositories/attachment-link.repo.interface';
import type { IAuthorizationService, Principal, Resource } from '@intterra/authz';
import { NotFoundError } from '@intterra/errors';
import type { IUseCase } from '@intterra/shared-domain/use-case';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '@src/service-name';

export interface DeleteAttachmentLinkRequest {
  attachmentId: UUID;
  linkId: UUID;
  principal: Principal;
  tenantId?: UUID;
}

export type IDeleteAttachmentLinkUseCase = IUseCase<DeleteAttachmentLinkRequest>;

export class DeleteAttachmentLinkUseCase implements IDeleteAttachmentLinkUseCase {
  constructor(
    private readonly attachmentLinkRepository: IAttachmentLinkRepository,
    private readonly authorizationService: IAuthorizationService,
  ) {}

  async execute(request: DeleteAttachmentLinkRequest): Promise<void> {
    const { attachmentId, linkId, principal, tenantId } = request;

    const targetTenant = tenantId ?? principal.tenantId;

    const link = await this.attachmentLinkRepository.findById(linkId, targetTenant);
    if (!link || link.attributes.attachmentId.attributes.value !== attachmentId.attributes.value) {
      throw new NotFoundError(`AttachmentLink with id ${linkId.attributes.value} not found`);
    }

    await this.enforceAttachmentLinkDelete(
      principal,
      link.attributes.entityType,
      link.attributes.entityId,
      targetTenant,
    );

    await this.attachmentLinkRepository.delete(linkId, principal, targetTenant);
  }

  private async enforceAttachmentLinkDelete(
    principal: Principal,
    entityType: string,
    entityId: UUID,
    tenantId: UUID,
  ): Promise<void> {
    const resource: Resource = {
      kind: 'attachment-link',
      id: `${entityType}:${entityId.attributes.value}`,
      tenant: tenantId,
      service: SERVICE_NAME,
    };
    await this.authorizationService.enforceOrThrow(principal, 'attachment-link:delete', resource);
  }
}
