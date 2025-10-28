import { Type } from '@sinclair/typebox';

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
