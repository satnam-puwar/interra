import { Type } from '@sinclair/typebox';

export const incidentEventSchema = Type.Object({
  incidentId: Type.Optional(Type.String({ format: 'uuid' })),
  tenantId: Type.String({ format: 'uuid' }),
  name: Type.String(),
  description: Type.Optional(Type.String()),
  lat: Type.Number({ minimum: -90, maximum: 90 }),
  lon: Type.Number({ minimum: -180, maximum: 180 }),
  radiusMeters: Type.Number({ exclusiveMinimum: 0, maximum: 10_000_000 }),
  status: Type.Optional(
    Type.Union([Type.Literal('active'), Type.Literal('inactive'), Type.Literal('resolved')]),
  ),
  incidentCreationTimestamp: Type.Optional(Type.String()),
  endedAt: Type.Optional(Type.String()),
  metadata: Type.Optional(Type.Record(Type.String(), Type.Unknown())),
  eventType: Type.Optional(
    Type.Union([Type.Literal('create'), Type.Literal('update'), Type.Literal('reindex')]),
  ),
});

export type IncidentEventSchemaType = typeof incidentEventSchema;
