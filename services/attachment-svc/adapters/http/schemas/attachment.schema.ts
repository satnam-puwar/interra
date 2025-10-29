import { createEntitySchema } from '@intterra/http';
import { Type } from '@sinclair/typebox';
import {
  attachmentAttributes,
  attachmentResponseSchema,
  attachmentLinkResponseSchema,
} from './shared.schema';

// Request schemas
export const attachmentDownloadQuerySchema = Type.Object({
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

// Response schemas
export const attachmentUploadResponseSchema = Type.Object({
  attachment: attachmentResponseSchema,
  link: Type.Optional(attachmentLinkResponseSchema),
});

export const downloadAttributes = Type.Object({
  downloadUrl: Type.String({ format: 'uri' }),
  expiresAt: Type.String({ format: 'date-time' }),
});

export const attachmentDownloadAttributes = Type.Intersect([
  attachmentAttributes,
  downloadAttributes,
]);

export const attachmentDownloadResponseSchema = Type.Object({
  attachment: createEntitySchema(attachmentDownloadAttributes),
});

export const attachmentSearchResponseSchema = Type.Object({
  data: Type.Array(attachmentResponseSchema),
  pagination: Type.Object({
    limit: Type.Number(),
    hasMore: Type.Boolean(),
    nextCursor: Type.Optional(Type.String()),
  }),
});
