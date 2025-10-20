export interface Attachment {
  id: string;
  tenantId: string;
  storageUri: string;
  fileName: string;
  fileDescription?: string;
  fileSize: number;
  fileHash: string;
  contentType: string;
  createdAt: Date;
  createdBy: string;
  modifiedAt: Date;
  modifiedBy: string;
  version: number;
  deleted: boolean;
}

export interface CreateAttachmentRequest {
  tenantId: string;
  fileName: string;
  fileDescription?: string;
  fileBuffer: Buffer;
  contentType: string;
  createdBy: string;
  entityType?: string;
  entityId?: string;
  linkMetadata?: Record<string, unknown>;
}

export interface AttachmentSearchCriteria {
  tenantId: string;
  entityType?: string;
  entityId?: string;
  contentType?: string;
  fromDate?: Date;
  toDate?: Date;
  includeDeleted?: boolean;
  limit: number;
  cursor?: string;
  sortOrder: 'asc' | 'desc';
}
