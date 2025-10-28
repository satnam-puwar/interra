import { Type, type Static } from '@sinclair/typebox';
import { attachmentResponseSchema, linkResponseSchema } from './shared.schema';

// Request schemas
export const attachmentIdParamsSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
});

export const downloadQuerySchema = Type.Object({
  expiresIn: Type.Optional(Type.Integer({ minimum: 60, maximum: 86400, default: 3600 })),
  contentDisposition: Type.Optional(
    Type.Union([Type.Literal('inline'), Type.Literal('attachment')], { default: 'attachment' }),
  ),
});

export const attachmentUploadFormSchema = Type.Object({
  file: Type.String({ format: 'binary', description: 'The file to upload' }),
  fileName: Type.String({ minLength: 1, maxLength: 255, description: 'Name for the attachment' }),
  fileDescription: Type.Optional(
    Type.String({ maxLength: 1000, description: 'Optional description of the file' }),
  ),
  entityType: Type.Optional(
    Type.String({
      minLength: 1,
      maxLength: 100,
      description: 'Optional entity type to link to (e.g., "incident")',
    }),
  ),
  entityId: Type.Optional(
    Type.String({ format: 'uuid', description: 'Optional entity UUID to link to' }),
  ),
  linkMetadata: Type.Optional(
    Type.String({ description: 'Optional JSON string containing link metadata' }),
  ), // JSON string, validate after parsing
});

export type AttachmentUploadForm = Static<typeof attachmentUploadFormSchema>;

// Response schemas
export const uploadResponseSchema = Type.Object({
  attachment: attachmentResponseSchema,
  link: Type.Optional(linkResponseSchema),
});

export const downloadUrlResponseSchema = Type.Object({
  downloadUrl: Type.String({ format: 'uri' }),
  expiresAt: Type.String({ format: 'date-time' }),
  attachment: attachmentResponseSchema,
});

export const searchQuerySchema = Type.Object({
  contentType: Type.Optional(Type.String()),
  fromDate: Type.Optional(Type.String({ format: 'date-time' })),
  toDate: Type.Optional(Type.String({ format: 'date-time' })),
  includeDeleted: Type.Optional(Type.Boolean({ default: false })),
  limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 1000, default: 100 })),
  cursor: Type.Optional(Type.String()),
  sortOrder: Type.Optional(
    Type.Union([Type.Literal('asc'), Type.Literal('desc')], { default: 'desc' }),
  ),
});

export const searchResponseSchema = Type.Object({
  data: Type.Array(attachmentResponseSchema),
  pagination: Type.Object({
    limit: Type.Number(),
    hasMore: Type.Boolean(),
    nextCursor: Type.Optional(Type.String()),
  }),
});
