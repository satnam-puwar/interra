import { Type } from '@sinclair/typebox';
import { errorResponseSchemas } from '@intterra/http/schemas/error-response-schema';

export const eventTypeIdParamsSchema = Type.Object({
  id: Type.String({
    format: 'uuid',
    description: 'Event type UUID',
  }),
});

export const createEventTypeSchema = Type.Object({
  service: Type.String({ maxLength: 100 }),
  eventType: Type.String({ maxLength: 200 }),
  description: Type.String(),
  schemaVersion: Type.String({ default: '1.0' }),
  jsonSchema: Type.Optional(Type.Record(Type.String(), Type.Unknown())),
});

export const updateEventTypeSchema = Type.Object({
  description: Type.Optional(Type.String()),
  schemaVersion: Type.Optional(Type.String()),
  jsonSchema: Type.Optional(Type.Record(Type.String(), Type.Unknown())),
});

export const eventTypeQuerySchema = Type.Object({
  service: Type.Optional(Type.String()),
  isActive: Type.Optional(Type.Boolean({ default: true })),
  limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 100, default: 50 })),
  cursor: Type.Optional(Type.String()),
});

export const eventTypeSchema = Type.Object({
  id: Type.String(),
  tenantId: Type.String(),
  service: Type.String(),
  eventType: Type.String(),
  description: Type.String(),
  schemaVersion: Type.String(),
  jsonSchema: Type.Optional(Type.Record(Type.String(), Type.Unknown())),
  isActive: Type.Boolean(),
  createdAt: Type.String({ format: 'date-time' }),
  createdBy: Type.String(),
  updatedAt: Type.String({ format: 'date-time' }),
  updatedBy: Type.String(),
});

export const eventTypeResponseSchema = Type.Object({
  success: Type.Literal(true),
  data: eventTypeSchema,
  meta: Type.Object({
    timestamp: Type.String({ format: 'date-time' }),
    correlationId: Type.String(),
  }),
});

export const eventTypeListResponseSchema = Type.Object({
  success: Type.Literal(true),
  data: Type.Array(eventTypeSchema),
  pagination: Type.Object({
    limit: Type.Integer(),
    hasMore: Type.Boolean(),
    nextCursor: Type.Optional(Type.String()),
    totalCount: Type.Optional(Type.Integer()),
  }),
  meta: Type.Object({
    timestamp: Type.String({ format: 'date-time' }),
    correlationId: Type.String(),
  }),
});