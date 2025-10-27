import { Type } from '@sinclair/typebox';
import type { AttachmentLink } from '@domain/entities';

// Request schemas
export const attachmentIdParamsSchema = Type.Object({
  attachmentId: Type.String({ format: 'uuid' }),
});

export const attachmentLinkParamsSchema = Type.Object({
  attachmentId: Type.String({ format: 'uuid' }),
  linkId: Type.String({ format: 'uuid' }),
});

export const createLinkSchema = Type.Object({
  entityType: Type.String({ minLength: 1, maxLength: 100 }),
  entityId: Type.String({ format: 'uuid' }),
  metadata: Type.Optional(Type.Any()),
});

// Response schemas
export const linkResponseSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  tenantId: Type.String({ format: 'uuid' }),
  attachmentId: Type.String({ format: 'uuid' }),
  entityType: Type.String(),
  entityId: Type.String({ format: 'uuid' }),
  metadata: Type.Optional(Type.Any()),
  createdAt: Type.String({ format: 'date-time' }),
  createdBy: Type.String({ format: 'uuid' }),
});

export const attachmentWithLinksSchema = Type.Object({
  attachment: Type.Object({
    id: Type.String({ format: 'uuid' }),
    tenantId: Type.String({ format: 'uuid' }),
    fileName: Type.String(),
    fileDescription: Type.Union([Type.String(), Type.Null()]),
    fileSize: Type.Number(),
    fileHash: Type.String(),
    contentType: Type.String(),
    createdAt: Type.String({ format: 'date-time' }),
    createdBy: Type.String({ format: 'uuid' }),
    updatedAt: Type.String({ format: 'date-time' }),
    updatedBy: Type.String({ format: 'uuid' }),
    version: Type.Number(),
    isDeleted: Type.Boolean(),
  }),
  links: Type.Array(linkResponseSchema),
});

export interface LinkResponse {
  id: string;
  tenantId: string;
  attachmentId: string;
  entityType: string;
  entityId: string;
  metadata?: unknown;
  createdAt: string;
  createdBy: string;
}

export function mapLinkToResponse(link: AttachmentLink): LinkResponse {
  return {
    id: link.id.attributes.value,
    tenantId: link.attributes.tenantId.attributes.value,
    attachmentId: link.attributes.attachmentId.attributes.value,
    entityType: link.attributes.entityType,
    entityId: link.attributes.entityId.attributes.value,
    metadata: link.attributes.metadata,
    createdAt: link.createdAt.toISOString(),
    createdBy: link.createdBy.attributes.value,
  };
}
