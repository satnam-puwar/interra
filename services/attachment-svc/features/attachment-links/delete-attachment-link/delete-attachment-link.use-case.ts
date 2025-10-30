import type { IAttachmentLinkRepository } from '@domain/repositories';
import type { IAuthorizationService, Principal, Resource } from '@intterra/authz';
import { NotFoundError, BadValueError } from '@intterra/errors';
import type { IUseCase, UseCaseRequest } from '@intterra/shared-domain/use-case';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '@src/service-name';

export type DeleteAttachmentLinkRequest = UseCaseRequest<{
  attachmentId: UUID;
  linkId: UUID;
}>;

export type IDeleteAttachmentLinkUseCase = IUseCase<DeleteAttachmentLinkRequest>;

export class DeleteAttachmentLinkUseCase implements IDeleteAttachmentLinkUseCase {
  constructor(
    private readonly attachmentLinkRepository: IAttachmentLinkRepository,
    private readonly authorizationService: IAuthorizationService,
  ) {}

  async execute(request: DeleteAttachmentLinkRequest): Promise<void> {
    const {
      data: { attachmentId, linkId },
      context: { principal, tenantId },
    } = request;

    const link = await this.attachmentLinkRepository.findById(linkId, tenantId);
    if (!link) {
      throw new NotFoundError(`AttachmentLink with id ${linkId.attributes.value} not found`);
    }

    if (link.attributes.attachmentId.attributes.value !== attachmentId.attributes.value) {
      throw new BadValueError(
        `AttachmentLink ${linkId.attributes.value} does not belong to attachment ${attachmentId.attributes.value}`,
      );
    }

    await this.enforceAttachmentLinkDelete(
      principal,
      link.attributes.entityType,
      link.attributes.entityId,
      tenantId,
    );

    await this.attachmentLinkRepository.delete(linkId, principal, tenantId);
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
