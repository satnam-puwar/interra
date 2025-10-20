export interface AttachmentLink {
  id: string;
  tenantId: string;
  attachmentId: string;
  entityType: string;
  entityId: string;
  metadata?: Record<string, unknown>;
  createdAt: Date;
  createdBy: string;
  modifiedAt: Date;
  modifiedBy: string;
  version: number;
  deleted: boolean;
}

export interface CreateAttachmentLinkRequest {
  tenantId: string;
  attachmentId: string;
  entityType: string;
  entityId: string;
  metadata?: Record<string, unknown>;
  createdBy: string;
}
