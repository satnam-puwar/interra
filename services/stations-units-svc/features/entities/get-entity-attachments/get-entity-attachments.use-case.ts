import type { Attachment, AttachmentLink } from '@domain/entities';
import type { IAuthorizationService, Principal, Resource } from '@intterra/authz';
import type { IUseCase, UseCaseRequest } from '@intterra/shared-domain/use-case';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { IAttachmentLinkRepository, IAttachmentRepository } from '@src/domain/repositories';
import { SERVICE_NAME } from '@src/service-name';

export type GetEntityAttachmentsRequest = UseCaseRequest<{
  entityType: string;
  entityId: UUID;
}>;

export interface GetEntityAttachmentsResponse {
  attachment: Attachment;
  links: AttachmentLink[];
}

export type IGetEntityAttachmentUseCase = IUseCase<
  GetEntityAttachmentsRequest,
  GetEntityAttachmentsResponse[]
>;

export class GetEntityAttachmentsUseCase implements IGetEntityAttachmentUseCase {
  constructor(
    private readonly attachmentRepository: IAttachmentRepository,
    private readonly attachmentLinkRepository: IAttachmentLinkRepository,
    private readonly authorizationService: IAuthorizationService,
  ) {}

  async execute(request: GetEntityAttachmentsRequest): Promise<GetEntityAttachmentsResponse[]> {
    const {
      data: { entityType, entityId },
      context: { principal, tenantId },
    } = request;
    await this.enforceEntityAttachmentsRead(principal, entityType, entityId, tenantId);

    const links = await this.attachmentLinkRepository.findByEntity(entityType, entityId, tenantId);

    // Group links by attachment ID
    const attachmentMap = new Map<string, { attachment: Attachment; links: AttachmentLink[] }>();

    for (const link of links) {
      const attachmentIdStr = link.attributes.attachmentId.attributes.value;

      if (!attachmentMap.has(attachmentIdStr)) {
        const attachment = await this.attachmentRepository.findById(
          link.attributes.attachmentId,
          tenantId,
        );
        if (attachment) {
          attachmentMap.set(attachmentIdStr, {
            attachment,
            links: [],
          });
        }
      }

      const entry = attachmentMap.get(attachmentIdStr);
      if (entry) {
        entry.links.push(link);
      }
    }

    return Array.from(attachmentMap.values());
  }

  private async enforceEntityAttachmentsRead(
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
    await this.authorizationService.enforceOrThrow(principal, 'attachment-link:read', resource);
  }
}
