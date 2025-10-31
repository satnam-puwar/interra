import type { AttachmentLink } from '@domain/entities/attachment-link.entity';
import type { Attachment } from '@domain/entities/attachment.entity';
import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface IAttachmentLinkService {
  createAttachmentLink(
    attachmentId: UUID,
    entityType: string,
    entityId: UUID,
    metadata: Record<string, unknown> | undefined,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<AttachmentLink>;

  getAttachmentLinks(
    attachmentId: UUID,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<AttachmentLink[]>;

  getEntityAttachments(
    entityType: string,
    entityId: UUID,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<Array<{ attachment: Attachment; links: AttachmentLink[] }>>;

  removeAttachmentLink(
    attachmentId: UUID,
    linkId: UUID,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<void>;
}
