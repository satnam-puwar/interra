import { Type } from '@sinclair/typebox';

export const EventTypeIdParamsSchema = Type.Object({
  id: Type.String({
    format: 'uuid',
    description: 'Event type UUID',
  }),
});

export const CreateEventTypeSchema = Type.Object({
  service: Type.String({ maxLength: 100 }),
  event_type: Type.String({ maxLength: 200 }),
  description: Type.String(),
  schema_version: Type.String({ default: '1.0' }),
  json_schema: Type.Optional(Type.Record(Type.String(), Type.Unknown())),
});

export const UpdateEventTypeSchema = Type.Object({
  description: Type.Optional(Type.String()),
  schema_version: Type.Optional(Type.String()),
  json_schema: Type.Optional(Type.Record(Type.String(), Type.Unknown())),
});

export const EventTypeQuerySchema = Type.Object({
  service: Type.Optional(Type.String()),
  is_active: Type.Optional(Type.Boolean({ default: true })),
  limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 100, default: 50 })),
  cursor: Type.Optional(Type.String()),
});

export const EventTypeSchema = Type.Object({
  id: Type.String(),
  tenant_id: Type.String(),
  service: Type.String(),
  event_type: Type.String(),
  description: Type.String(),
  schema_version: Type.String(),
  json_schema: Type.Optional(Type.Record(Type.String(), Type.Unknown())),
  is_active: Type.Boolean(),
  created_at: Type.String({ format: 'date-time' }),
  created_by: Type.String(),
  updated_at: Type.String({ format: 'date-time' }),
  updated_by: Type.String(),
});

export const EventTypeResponseSchema = Type.Object({
  success: Type.Literal(true),
  data: EventTypeSchema,
  meta: Type.Object({
    timestamp: Type.String({ format: 'date-time' }),
    correlation_id: Type.String(),
  }),
});

export const EventTypeListResponseSchema = Type.Object({
  success: Type.Literal(true),
  data: Type.Array(EventTypeSchema),
  pagination: Type.Object({
    limit: Type.Integer(),
    has_more: Type.Boolean(),
    next_cursor: Type.Optional(Type.String()),
    total_count: Type.Optional(Type.Integer()),
  }),
  meta: Type.Object({
    timestamp: Type.String({ format: 'date-time' }),
    correlation_id: Type.String(),
  }),
});