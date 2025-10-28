import { attachmentLinkResponseSchema } from '@adapters/http/schemas';
import { createEntitySchema } from '@intterra/http';
import { Type } from '@sinclair/typebox';
import type { Attachment } from '@src/domain/entities';

export const entityParamsSchema = Type.Object({
  entityType: Type.String({ minLength: 1 }),
  entityId: Type.String({ format: 'uuid' }),
});

export const entityQuerySchema = Type.Object({
  generateLinks: Type.Optional(Type.Boolean({ default: false })),
  expiresIn: Type.Optional(Type.Integer({ minimum: 60, maximum: 86400, default: 3600 })),
  contentDisposition: Type.Optional(
    Type.Union([Type.Literal('inline'), Type.Literal('attachment')], { default: 'attachment' }),
  ),
});

export const entityAttachmentAttributes = Type.Object({
  tenantId: Type.String({ format: 'uuid' }),
  fileName: Type.String(),
  // fileDescription: Type.Union([Type.String(), Type.Null()]),
  fileDescription: Type.Optional(Type.String()),
  fileSize: Type.Number(),
  fileHash: Type.String(),
  contentType: Type.String(),
  version: Type.Number(),
  downloadUrl: Type.Optional(Type.String({ format: 'uri' })),
  expiresAt: Type.Optional(Type.String({ format: 'date-time' })),
});

export const entityDownloadResponseSchema = createEntitySchema(entityAttachmentAttributes);

export const entityAttachmentsResponseSchema = Type.Object({
  attachments: Type.Array(
    Type.Object({
      attachment: entityDownloadResponseSchema,
      links: Type.Array(attachmentLinkResponseSchema),
    }),
  ),
});

export interface AttachmentDownloadResponseDTO {
  id: string;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
  attributes: {
    tenantId: string;
    fileName: string;
    fileDescription?: string | undefined;
    fileSize: number;
    fileHash: string;
    contentType: string;
    version: number;
    downloadUrl?: string | undefined;
    expiresAt?: string | undefined;
  };
}

export function mapAttachmentToAttachmentDownloadResponseDTO(
  attachment: Attachment,
  downloadUrl?: string,
  expiresAt?: Date,
): AttachmentDownloadResponseDTO {
  return {
    id: attachment.id.attributes.value,
    createdAt: attachment.createdAt.toISOString(),
    createdBy: attachment.createdBy.attributes.value,
    updatedAt: attachment.updatedAt.toISOString(),
    updatedBy: attachment.updatedBy.attributes.value,
    attributes: {
      tenantId: attachment.attributes.tenantId.attributes.value,
      fileName: attachment.attributes.fileName,
      fileDescription: attachment.attributes.fileDescription ?? undefined,
      fileSize: attachment.attributes.fileSize,
      fileHash: attachment.attributes.fileHash,
      contentType: attachment.attributes.contentType,
      version: attachment.attributes.version,
      downloadUrl,
      expiresAt: expiresAt?.toISOString(),
    },
  };
}
