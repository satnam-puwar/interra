import { Type } from '@sinclair/typebox';

export const locationEventSchema = Type.Object({
  userId: Type.String({ format: 'uuid' }),
  lat: Type.Number({ minimum: -90, maximum: 90 }),
  lon: Type.Number({ minimum: -180, maximum: 180 }),
  proximityKm: Type.Optional(Type.Number({ exclusiveMinimum: 0, maximum: 10_000 })),
  timestamp: Type.Optional(Type.Number()),
  metadata: Type.Optional(Type.Record(Type.String(), Type.Unknown())),
});

export type LocationEventSchemaType = typeof locationEventSchema;
