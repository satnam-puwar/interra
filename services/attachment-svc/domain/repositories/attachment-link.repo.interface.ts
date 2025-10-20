import type { Principal } from '@intterra/authz';
import type { AttachmentLink, CreateAttachmentLinkRequest } from '../entities/attachment-link.entity';

export interface IAttachmentLinkRepository {
  create(request: CreateAttachmentLinkRequest, principal: Principal): Promise<AttachmentLink>;
  findById(id: string, principal: Principal): Promise<AttachmentLink | null>;
  findByEntity(
    entityType: string,
    entityId: string,
    tenantId: string,
    principal: Principal,
  ): Promise<AttachmentLink[]>;
  findByAttachment(attachmentId: string, principal: Principal): Promise<AttachmentLink[]>;
  softDelete(id: string, principal: Principal): Promise<void>;
}
