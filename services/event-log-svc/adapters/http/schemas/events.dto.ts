import { Type } from '@sinclair/typebox';

export const TenantHeaderSchema = Type.Object({
  'x-tenant-id': Type.Optional(Type.String({
    format: 'uuid',
    description: 'Optional tenant UUID. If not provided, uses authenticated user\'s tenant.',
  })),
});

export const EventIdParamsSchema = Type.Object({
  id: Type.String({
    format: 'uuid',
    description: 'Event UUID',
  }),
});

export const EventSearchQuerySchema = Type.Object({
  user_id: Type.Optional(Type.String({ format: 'uuid' })),
  service: Type.Optional(Type.String()),
  event_type: Type.Optional(Type.String()),
  from_date: Type.Optional(Type.String({ format: 'date-time' })),
  to_date: Type.Optional(Type.String({ format: 'date-time' })),
  correlation_id: Type.Optional(Type.String({ format: 'uuid' })),
  limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 1000, default: 100 })),
  cursor: Type.Optional(Type.String()),
  sort: Type.Optional(Type.Union([Type.Literal('created_at:desc'), Type.Literal('created_at:asc')], { default: 'created_at:desc' })),
});

export const AggregationQuerySchema = Type.Object({
  aggregation_type: Type.Union([
    Type.Literal('daily_counts'),
    Type.Literal('hourly_counts'),
    Type.Literal('service_summary'),
    Type.Literal('event_type_summary'),
  ]),
  service: Type.Optional(Type.String()),
  event_type: Type.Optional(Type.String()),
  from_date: Type.String({ format: 'date-time' }),
  to_date: Type.String({ format: 'date-time' }),
  group_by: Type.Optional(Type.Union([Type.Literal('service'), Type.Literal('event_type'), Type.Literal('user_id')])),
});

export const EventLogSchema = Type.Object({
  id: Type.String(),
  user_id: Type.String(),
  tenant_id: Type.String(),
  service: Type.String(),
  event_type: Type.String(),
  event_data: Type.Record(Type.String(), Type.Unknown()),
  correlation_id: Type.Optional(Type.String()),
  session_id: Type.Optional(Type.String()),
  ip_address: Type.Optional(Type.String()),
  user_agent: Type.Optional(Type.String()),
  occurred_at: Type.String({ format: 'date-time' }),
  created_at: Type.String({ format: 'date-time' }),
  created_by: Type.String(),
});

export const EventListResponseSchema = Type.Object({
  success: Type.Literal(true),
  data: Type.Array(EventLogSchema),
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

export const EventResponseSchema = Type.Object({
  success: Type.Literal(true),
  data: EventLogSchema,
  meta: Type.Object({
    timestamp: Type.String({ format: 'date-time' }),
    correlation_id: Type.String(),
  }),
});

export const AggregationResponseSchema = Type.Object({
  success: Type.Literal(true),
  data: Type.Object({
    aggregation_type: Type.String(),
    period: Type.Object({
      from: Type.String({ format: 'date-time' }),
      to: Type.String({ format: 'date-time' }),
    }),
    results: Type.Array(Type.Object({
      date: Type.Optional(Type.String()),
      total_events: Type.Integer(),
      breakdown: Type.Optional(Type.Record(Type.String(), Type.Integer())),
    }, { additionalProperties: false })),
    summary: Type.Object({
      total_events: Type.Integer(),
      average_per_day: Type.Optional(Type.Number()),
      peak_day: Type.Optional(Type.String()),
      peak_events: Type.Optional(Type.Integer()),
    }),
  }),
  meta: Type.Object({
    timestamp: Type.String({ format: 'date-time' }),
    correlation_id: Type.String(),
  }),
});

export const ErrorResponseSchema = Type.Object({
  success: Type.Literal(false),
  error: Type.Object({
    code: Type.String(),
    message: Type.String(),
    details: Type.Optional(Type.Record(Type.String(), Type.Unknown())),
  }),
  meta: Type.Object({
    timestamp: Type.String({ format: 'date-time' }),
    correlation_id: Type.String(),
  }),
});