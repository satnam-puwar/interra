import { BadValueError } from '@intterra/errors';
import { Entity, type EntityMetadata } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface AttachmentAttributes {
  tenantId: UUID;
  storageUri: string;
  fileName: string;
  fileDescription?: string | null;
  fileSize: number;
  fileHash: string;
  contentType: string;
  version: number;
}

export class Attachment extends Entity<AttachmentAttributes> {
  static create(
    attributes: {
      tenantId: UUID;
      storageUri: string;
      fileName: string;
      fileDescription?: string | null;
      fileSize: number;
      fileHash: string;
      contentType: string;
      version?: number;
    },
    entityMetadata: EntityMetadata,
  ): Attachment {
    if (attributes.storageUri.trim().length === 0) {
      throw new BadValueError('storageUri cannot be empty');
    }

    return new Attachment(
      {
        ...attributes,
        version: attributes.version ?? 1,
        fileDescription: attributes.fileDescription ?? null,
      },
      entityMetadata,
    );
  }

  updateFileDescription(newDescription: string | null): void {
    this.attributes.fileDescription = newDescription;
  }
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
  storageUri: string;
  fileHash: string;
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
