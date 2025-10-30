import type { AttachmentLink } from '@domain/entities';
import type { IAttachmentLinkRepository, IAttachmentRepository } from '@domain/repositories';
import type { IAuthorizationService, Principal, Resource } from '@intterra/authz/';
import type { IUseCase, UseCaseRequest } from '@intterra/shared-domain/use-case';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '@src/service-name';
import { NotFoundError } from '../../../../../lib/errors/not-found';

export type GetAttachmentLinksRequest = UseCaseRequest<{
  attachmentId: UUID;
}>;

export type GetAttachmentLinksResponse = AttachmentLink[];

export type IGetAttachmentLinksUseCase = IUseCase<
  GetAttachmentLinksRequest,
  GetAttachmentLinksResponse
>;

export class GetAttachmentLinksUseCase implements IGetAttachmentLinksUseCase {
  constructor(
    private readonly attachmentRepository: IAttachmentRepository,
    private readonly attachmentLinkRepository: IAttachmentLinkRepository,
    private readonly authorizationService: IAuthorizationService,
  ) {}

  async execute(request: GetAttachmentLinksRequest): Promise<GetAttachmentLinksResponse> {
    const {
      data: { attachmentId },
      context: { principal, tenantId },
    } = request;

    // Check read permissions
    await this.enforceAttachmentLinksRead(principal, attachmentId, tenantId);

    // Verify attachment exists
    const attachment = await this.attachmentRepository.findById(attachmentId, tenantId);

    if (!attachment) {
      throw new NotFoundError(`Attachment with id ${attachmentId.attributes.value} not found`);
    }

    return await this.attachmentLinkRepository.findByAttachment(attachmentId, tenantId);
  }

  private async enforceAttachmentLinksRead(
    principal: Principal,
    attachmentId: UUID,
    tenantId: UUID,
  ): Promise<void> {
    const resource: Resource = {
      kind: 'attachment-link',
      id: attachmentId.attributes.value,
      tenant: tenantId,
      service: SERVICE_NAME,
    };
    await this.authorizationService.enforceOrThrow(principal, 'attachment-link:read', resource);
  }
}
