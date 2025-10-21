import type { UUID } from '@intterra/shared-domain/value-objects';

export interface Attachment {
  id: UUID;
  tenantId: UUID;
  storageUri: string;
  fileName: string;
  fileDescription?: string | null;
  fileSize: number;
  fileHash: string;
  contentType: string;
  createdAt: Date;
  createdBy: UUID;
  modifiedAt: Date;
  modifiedBy: UUID;
  version: number;
  deleted: boolean;
}

export interface CreateAttachmentRequest {
  tenantId: UUID;
  fileName: string;
  fileDescription?: string | null | undefined;
  fileBuffer: Buffer;
  contentType: string;
  createdBy: UUID;
  entityType?: string | null | undefined;
  entityId?: UUID | null | undefined;
  linkMetadata?: Record<string, unknown> | null | undefined;
}

export interface AttachmentSearchCriteria {
  tenantId: UUID;
  entityType?: string | undefined;
  entityId?: UUID | undefined;
  contentType?: string | undefined;
  fromDate?: Date | undefined;
  toDate?: Date | undefined;
  includeDeleted?: boolean | undefined;
  limit: number;
  cursor?: string | undefined;
  sortOrder: 'asc' | 'desc';
}
