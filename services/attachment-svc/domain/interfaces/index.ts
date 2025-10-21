import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type {
  Attachment,
  CreateAttachmentRequest,
  AttachmentSearchCriteria,
} from '../entities/attachment.entity';
import type { AttachmentLink } from '../entities/attachment-link.entity';
import type { PaginatedResult } from '../entities/paginated-result';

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

export interface IAttachmentLinkService {
  createAttachmentLink(
    attachmentId: UUID,
    entityType: string,
    entityId: UUID,
    metadata: Record<string, unknown> | undefined,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<AttachmentLink>;

  getEntityAttachments(
    entityType: string,
    entityId: UUID,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<Array<{ attachment: Attachment; link: AttachmentLink }>>;

  removeAttachmentLink(
    attachmentId: UUID,
    linkId: UUID,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<void>;
}

export interface IFileValidationService {
  validateFile(request: {
    buffer: Buffer;
    filename: string;
    mimetype: string;
    size: number;
    tenantId?: UUID;
  }): Promise<void>;
}
