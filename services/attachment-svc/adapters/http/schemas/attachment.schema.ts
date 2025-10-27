import { Type } from '@sinclair/typebox';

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

// Response schemas
export const attachmentResponseSchema = Type.Object({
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
});

export const uploadResponseSchema = Type.Object({
  attachment: attachmentResponseSchema,
  link: Type.Optional(
    Type.Object({
      id: Type.String({ format: 'uuid' }),
      tenantId: Type.String({ format: 'uuid' }),
      attachmentId: Type.String({ format: 'uuid' }),
      entityType: Type.String(),
      entityId: Type.String({ format: 'uuid' }),
      metadata: Type.Optional(Type.Any()),
      createdAt: Type.String({ format: 'date-time' }),
      createdBy: Type.String({ format: 'uuid' }),
    }),
  ),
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
