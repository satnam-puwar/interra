import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type {
  AttachmentLink,
  CreateAttachmentLinkRequest,
} from '@domain/entities/attachment-link.entity';

export interface IAttachmentLinkRepository {
  create(request: CreateAttachmentLinkRequest, principal: Principal): Promise<AttachmentLink>;
  findById(id: UUID, principal: Principal): Promise<AttachmentLink | null>;
  findByEntity(
    entityType: string,
    entityId: UUID,
    tenantId: UUID,
    principal: Principal,
  ): Promise<AttachmentLink[]>;
  findByAttachment(attachmentId: UUID, principal: Principal): Promise<AttachmentLink[]>;
  softDelete(id: UUID, principal: Principal): Promise<void>;
}
