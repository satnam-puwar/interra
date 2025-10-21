import type { UUID } from '@intterra/shared-domain/value-objects';

export interface Attachment {
  id: UUID;
  tenantId: UUID;
  storageUri: string;
  fileName: string;
  fileDescription?: string;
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
  fileDescription?: string;
  fileBuffer: Buffer;
  contentType: string;
  createdBy: UUID;
  entityType?: string;
  entityId?: UUID;
  linkMetadata?: Record<string, unknown>;
}

export interface AttachmentSearchCriteria {
  tenantId: UUID;
  entityType?: string;
  entityId?: UUID;
  contentType?: string;
  fromDate?: Date;
  toDate?: Date;
  includeDeleted?: boolean;
  limit: number;
  cursor?: string;
  sortOrder: 'asc' | 'desc';
}
