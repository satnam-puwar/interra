import { BadValueError } from '@intterra/errors';
import { Entity, type EntityMetadata } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface AttachmentLinkAttributes {
  tenantId: UUID;
  attachmentId: UUID;
  entityType: string;
  entityId: UUID;
  metadata?: Record<string, unknown> | null;
  version: number;
}

export class AttachmentLink extends Entity<AttachmentLinkAttributes> {
  static create(
    attributes: {
      tenantId: UUID;
      attachmentId: UUID;
      entityType: string;
      entityId: UUID;
      metadata?: Record<string, unknown> | null;
      version?: number;
    },
    entityMetadata: EntityMetadata,
  ): AttachmentLink {
    if (attributes.entityType.trim().length === 0) {
      throw new BadValueError('Entity type cannot be empty');
    }

    return new AttachmentLink(
      {
        ...attributes,
        version: attributes.version ?? 1,
      },
      entityMetadata,
    );
  }
}

export interface CreateAttachmentLinkRequest {
  tenantId: UUID;
  attachmentId: UUID;
  entityType: string;
  entityId: UUID;
  metadata?: Record<string, unknown> | null | undefined;
  createdBy: UUID;
}
