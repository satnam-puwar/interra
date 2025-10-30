import { Type } from '@sinclair/typebox';
import { uuidString } from './common';

export const loiUpdateEventSchema = Type.Object({
  loiId: uuidString(),
  userId: uuidString(),
  lat: Type.Number({ minimum: -90, maximum: 90 }),
  lon: Type.Number({ minimum: -180, maximum: 180 }),
  radiusMeters: Type.Number({ exclusiveMinimum: 0, maximum: 10_000_000 }),
  enabled: Type.Boolean(),
  incidentCreationTimestamp: Type.Optional(Type.String()),
  eventType: Type.Optional(Type.Union([Type.Literal('upsert'), Type.Literal('reindex')])),
});

export type LoiUpdateEventSchemaType = typeof loiUpdateEventSchema;
