import type { AttachmentLink } from '@domain/entities/attachment-link.entity';
import type {
  Attachment,
  AttachmentSearchCriteria,
  CreateAttachmentRequest,
} from '@domain/entities/attachment.entity';
import type { PaginatedResult } from '@domain/entities/paginated-result';
import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface IAttachmentService {
  createAttachment(
    request: CreateAttachmentRequest,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<{ attachment: Attachment; link?: AttachmentLink }>;

  getAttachment(id: UUID, principal: Principal, tenantId?: UUID): Promise<Attachment | null>;

  generateDownloadUrl(
    id: UUID,
    expiresInSeconds: number,
    contentDisposition: 'inline' | 'attachment',
    principal: Principal,
    tenantId?: UUID,
  ): Promise<{ downloadUrl: string; expiresAt: Date; attachment: Attachment }>;

  deleteAttachment(id: UUID, principal: Principal, tenantId?: UUID): Promise<void>;

  searchAttachments(
    criteria: AttachmentSearchCriteria,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<PaginatedResult<Attachment>>;
}
