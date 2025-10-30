import type { AttachmentLink } from '@domain/entities';
import type { IAttachmentLinkRepository, IAttachmentRepository } from '@domain/repositories';
import type { IAuthorizationService, Principal, Resource } from '@intterra/authz/';
import type { IUseCase } from '@intterra/shared-domain/use-case';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '@src/service-name';
import { NotFoundError } from '../../../../../lib/errors/not-found';

export interface GetAttachmentLinksRequest {
  attachmentId: UUID;
  principal: Principal;
  tenantId?: UUID;
}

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
    const { attachmentId, principal, tenantId } = request;
    const targetTenant = tenantId ?? principal.tenantId;

    // Verify attachment exists and is accessible
    const attachment = await this.attachmentRepository.findById(attachmentId, targetTenant);
    if (!attachment) {
      throw new NotFoundError(`Attachment with id ${attachmentId.attributes.value} not found`);
    }

    await this.enforceAttachmentLinksRead(principal, attachmentId, targetTenant);

    return await this.attachmentLinkRepository.findByAttachment(attachmentId, targetTenant);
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
