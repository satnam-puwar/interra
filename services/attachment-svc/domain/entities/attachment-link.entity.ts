import type { UUID } from '@intterra/shared-domain/value-objects';

export interface AttachmentLink {
  id: UUID;
  tenantId: UUID;
  attachmentId: UUID;
  entityType: string;
  entityId: UUID;
  metadata?: Record<string, unknown> | null;
  createdAt: Date;
  createdBy: UUID;
  modifiedAt: Date;
  modifiedBy: UUID;
  version: number;
  deleted: boolean;
}

export interface CreateAttachmentLinkRequest {
  tenantId: UUID;
  attachmentId: UUID;
  entityType: string;
  entityId: UUID;
  metadata?: Record<string, unknown> | null | undefined;
  createdBy: UUID;
}
