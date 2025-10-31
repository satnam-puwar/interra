import {
  AttachmentLink,
  type AttachmentLinkAttributes,
} from '@domain/entities/attachment-link.entity';
import { Attachment, type AttachmentAttributes } from '@domain/entities/attachment.entity';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Principal } from '@intterra/authz';
import type { EntityMetadata } from '@intterra/shared-domain/entities';

export function createMockPrincipal(overrides: Partial<Principal> = {}): Principal {
  return {
    authenticated: true,
    userId: new UUID(),
    tenantId: new UUID(),
    ...overrides,
  };
}

export function createMockAttachment(
  overrides?: Partial<AttachmentAttributes>,
  metadataOverrides: Partial<EntityMetadata> = {},
): Attachment {
  const now = new Date();
  return Attachment.create(
    {
      tenantId: new UUID(),
      storageUri: 'https://storage.blob.core.windows.net/attachments/test.pdf',
      fileName: 'test.pdf',
      fileDescription: 'Test file',
      fileSize: 1024,
      fileHash: 'abc123def456',
      contentType: 'application/pdf',
      version: 1,
      ...overrides,
    },
    {
      createdAt: now,
      createdBy: new UUID(),
      updatedAt: now,
      updatedBy: new UUID(),
      isDeleted: false,
      ...metadataOverrides,
    },
  );
}

export function createMockAttachmentLink(
  overrides?: Partial<AttachmentLinkAttributes>,
  metadataOverrides: Partial<EntityMetadata> = {},
): AttachmentLink {
  return AttachmentLink.create(
    {
      tenantId: new UUID(),
      attachmentId: new UUID(),
      entityType: 'IncidentReport',
      entityId: new UUID(),
      metadata: { priority: 'high' },
      version: 1,
      ...overrides,
    },
    {
      id: new UUID(),
      createdAt: new Date(),
      createdBy: new UUID(),
      updatedAt: new Date(),
      updatedBy: new UUID(),
      ...metadataOverrides,
    },
  );
}
