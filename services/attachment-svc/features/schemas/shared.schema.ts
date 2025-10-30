import { createEntitySchema } from '@intterra/http';
import { Type } from '@sinclair/typebox';
import type { Attachment, AttachmentLink } from '@src/domain/entities';

// Attachment Attributes Schema
export const attachmentIdParamsSchema = Type.Object({
  attachmentId: Type.String({ format: 'uuid' }),
});

// Attachment Response Schema and DTO Mapper
export const attachmentAttributes = Type.Object({
  tenantId: Type.String({ format: 'uuid' }),
  fileName: Type.String(),
  fileDescription: Type.Optional(Type.String()),
  fileSize: Type.Number(),
  fileHash: Type.String(),
  contentType: Type.String(),
  version: Type.Number(),
});

export const attachmentResponseSchema = createEntitySchema(attachmentAttributes);

export interface AttachmentResponseSchemaDTO {
  id: string;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
  attributes: {
    tenantId: string;
    fileName: string;
    fileDescription: string | null;
    fileSize: number;
    fileHash: string;
    contentType: string;
    version: number;
  };
}

export function mapAttachmentToDTO(attachment: Attachment): AttachmentResponseSchemaDTO {
  return {
    id: attachment.id.attributes.value,
    createdAt: attachment.createdAt.toISOString(),
    createdBy: attachment.createdBy.attributes.value,
    updatedAt: attachment.updatedAt.toISOString(),
    updatedBy: attachment.updatedBy.attributes.value,
    attributes: {
      tenantId: attachment.attributes.tenantId.attributes.value,
      fileName: attachment.attributes.fileName,
      fileDescription: attachment.attributes.fileDescription ?? null,
      fileSize: attachment.attributes.fileSize,
      fileHash: attachment.attributes.fileHash,
      contentType: attachment.attributes.contentType,
      version: attachment.attributes.version,
    },
  };
}

// Attachment Links Response Schema and DTO Mapper
export const attachmentLinkResponseSchema = createEntitySchema(
  Type.Object({
    tenantId: Type.String({ format: 'uuid' }),
    attachmentId: Type.String({ format: 'uuid' }),
    entityType: Type.String(),
    entityId: Type.String({ format: 'uuid' }),
    metadata: Type.Optional(Type.Any()),
  }),
);

export interface AttachmentLinkResponseDTO {
  id: string;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
  attributes: {
    tenantId: string;
    attachmentId: string;
    entityType: string;
    entityId: string;
    metadata?: Record<string, unknown> | null | undefined;
  };
}

export function mapAttachmentLinkToAttachmentLinkResponseDTO(
  link: AttachmentLink,
): AttachmentLinkResponseDTO {
  return {
    id: link.id.attributes.value,
    createdBy: link.createdBy.attributes.value,
    createdAt: link.createdAt.toISOString(),
    updatedBy: link.updatedBy.attributes.value,
    updatedAt: link.updatedAt.toISOString(),
    attributes: {
      tenantId: link.attributes.tenantId.attributes.value,
      attachmentId: link.attributes.attachmentId.attributes.value,
      entityType: link.attributes.entityType,
      entityId: link.attributes.entityId.attributes.value,
      metadata: link.attributes.metadata,
    },
  };
}
