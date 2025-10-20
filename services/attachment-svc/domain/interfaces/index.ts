import type { Principal } from '@intterra/authz';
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
    tenantId?: string,
  ): Promise<{ attachment: Attachment; link?: AttachmentLink }>;

  getAttachment(id: string, principal: Principal, tenantId?: string): Promise<Attachment | null>;

  generateDownloadUrl(
    id: string,
    expiresInSeconds: number,
    principal: Principal,
    tenantId?: string,
  ): Promise<{ downloadUrl: string; expiresAt: Date; attachment: Attachment }>;

  deleteAttachment(id: string, principal: Principal, tenantId?: string): Promise<void>;

  searchAttachments(
    criteria: AttachmentSearchCriteria,
    principal: Principal,
    tenantId?: string,
  ): Promise<PaginatedResult<Attachment>>;
}

export interface IAttachmentLinkService {
  createAttachmentLink(
    attachmentId: string,
    entityType: string,
    entityId: string,
    metadata: Record<string, unknown> | undefined,
    principal: Principal,
    tenantId?: string,
  ): Promise<AttachmentLink>;

  getEntityAttachments(
    entityType: string,
    entityId: string,
    principal: Principal,
    tenantId?: string,
  ): Promise<Array<{ attachment: Attachment; link: AttachmentLink }>>;

  removeAttachmentLink(
    attachmentId: string,
    linkId: string,
    principal: Principal,
    tenantId?: string,
  ): Promise<void>;
}

export interface IFileValidationService {
  validateFile(request: {
    buffer: Buffer;
    filename: string;
    mimetype: string;
    size: number;
    tenantId?: string;
  }): Promise<void>;
}
