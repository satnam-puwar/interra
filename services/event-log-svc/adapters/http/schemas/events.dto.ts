import { Type } from '@sinclair/typebox';

export const tenantHeaderSchema = Type.Object({
  'x-tenant-id': Type.Optional(Type.String({
    format: 'uuid',
    description: 'Optional tenant UUID. If not provided, uses authenticated user\'s tenant.',
  })),
});

export const eventIdParamsSchema = Type.Object({
  id: Type.String({
    format: 'uuid',
    description: 'Event UUID',
  }),
});

export const eventSearchQuerySchema = Type.Object({
  userId: Type.Optional(Type.String({ format: 'uuid' })),
  service: Type.Optional(Type.String()),
  eventType: Type.Optional(Type.String()),
  fromDate: Type.Optional(Type.String({ format: 'date-time' })),
  toDate: Type.Optional(Type.String({ format: 'date-time' })),
  correlationId: Type.Optional(Type.String({ format: 'uuid' })),
  limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 1000, default: 100 })),
  cursor: Type.Optional(Type.String()),
  sort: Type.Optional(Type.Union([Type.Literal('createdAt:desc'), Type.Literal('createdAt:asc')], { default: 'createdAt:desc' })),
});

export const aggregationQuerySchema = Type.Object({
  aggregationType: Type.Union([
    Type.Literal('dailyCounts'),
    Type.Literal('hourlyCounts'),
    Type.Literal('serviceSummary'),
    Type.Literal('eventTypeSummary'),
  ]),
  service: Type.Optional(Type.String()),
  eventType: Type.Optional(Type.String()),
  fromDate: Type.String({ format: 'date-time' }),
  toDate: Type.String({ format: 'date-time' }),
  groupBy: Type.Optional(Type.Union([Type.Literal('service'), Type.Literal('eventType'), Type.Literal('userId')])),
});

export const eventLogSchema = Type.Object({
  id: Type.String(),
  userId: Type.String(),
  tenantId: Type.String(),
  service: Type.String(),
  eventType: Type.String(),
  eventData: Type.Record(Type.String(), Type.Unknown()),
  correlationId: Type.Optional(Type.String()),
  sessionId: Type.Optional(Type.String()),
  ipAddress: Type.Optional(Type.String()),
  userAgent: Type.Optional(Type.String()),
  occurredAt: Type.String({ format: 'date-time' }),
  createdAt: Type.String({ format: 'date-time' }),
  createdBy: Type.String(),
});

export const eventListResponseSchema = Type.Object({
  success: Type.Literal(true),
  data: Type.Array(eventLogSchema),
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

export const eventResponseSchema = Type.Object({
  success: Type.Literal(true),
  data: eventLogSchema,
  meta: Type.Object({
    timestamp: Type.String({ format: 'date-time' }),
    correlationId: Type.String(),
  }),
});

export const aggregationResponseSchema = Type.Object({
  success: Type.Literal(true),
  data: Type.Object({
    aggregationType: Type.String(),
    period: Type.Object({
      from: Type.String({ format: 'date-time' }),
      to: Type.String({ format: 'date-time' }),
    }),
    results: Type.Array(Type.Object({
      date: Type.Optional(Type.String()),
      totalEvents: Type.Integer(),
      breakdown: Type.Optional(Type.Record(Type.String(), Type.Integer())),
    }, { additionalProperties: false })),
    summary: Type.Object({
      totalEvents: Type.Integer(),
      averagePerDay: Type.Optional(Type.Number()),
      peakDay: Type.Optional(Type.String()),
      peakEvents: Type.Optional(Type.Integer()),
    }),
  }),
  meta: Type.Object({
    timestamp: Type.String({ format: 'date-time' }),
    correlationId: Type.String(),
  }),
});

export const errorResponseSchema = Type.Object({
  success: Type.Literal(false),
  error: Type.Object({
    code: Type.String(),
    message: Type.String(),
    details: Type.Optional(Type.Record(Type.String(), Type.Unknown())),
  }),
  meta: Type.Object({
    timestamp: Type.String({ format: 'date-time' }),
    correlationId: Type.String(),
  }),
});