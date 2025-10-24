import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { AttachmentLink } from '@domain/entities/attachment-link.entity';
import type {
  Attachment,
  AttachmentSearchCriteria,
  CreateAttachmentRequest,
} from '@domain/entities/attachment.entity';
import type { PaginatedResult } from '@domain/entities/paginated-result';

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

export interface IFileValidationService {
  validateFile(request: {
    buffer: Buffer;
    filename: string;
    mimetype: string;
    size: number;
    tenantId?: UUID;
  }): Promise<void>;
}

export interface UploadResult {
  storageUri: string;
  contentMd5: string;
  eTag?: string | undefined;
}

export interface DownloadUrlOptions {
  expiresInSeconds: number;
  contentType?: string;
  contentDisposition?: string;
}

export interface IStorageClient {
  uploadFile(
    tenantId: UUID,
    attachmentId: UUID,
    fileName: string,
    fileBuffer: Buffer,
    contentType: string,
  ): Promise<UploadResult>;

  generateDownloadUrl(storageUri: string, options: DownloadUrlOptions): Promise<string>;

  deleteFile(storageUri: string): Promise<void>;

  calculateSHA256(buffer: Buffer): Promise<string>;

  isHealthy(): Promise<boolean>;
}
