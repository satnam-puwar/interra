import { Type } from '@sinclair/typebox';

// Request schema for creating a station
export const createStationRequestSchema = Type.Object({
  name: Type.String({ minLength: 1, maxLength: 255 }),
  description: Type.Optional(Type.String({ maxLength: 2000 })),
  identifier: Type.String({ maxLength: 100 }),
  status: Type.Optional(Type.String({ enum: ['Operational', 'Under Construction', 'Out of Service'] })),
  agencyId: Type.String({ format: 'uuid' }),
  jurisdictionLevel1Id: Type.Optional(Type.String({ format: 'uuid' })),
  jurisdictionLevel2Id: Type.Optional(Type.String({ format: 'uuid' })),
  jurisdictionLevel3Id: Type.Optional(Type.String({ format: 'uuid' })),
  jurisdictionLevel4Id: Type.Optional(Type.String({ format: 'uuid' })),
  startDate: Type.Optional(Type.String({ format: 'date-time' })),
  endDate: Type.Optional(Type.String({ format: 'date-time' })),
  address1: Type.Optional(Type.String()),
  address2: Type.Optional(Type.String()),
  city: Type.Optional(Type.String()),
  state: Type.Optional(Type.String({ format: 'uuid' })),
  postalCode: Type.Optional(Type.String()),
  country: Type.Optional(Type.String({ format: 'uuid' })),
  latitude: Type.Optional(Type.Number({ minimum: -90, maximum: 90 })),
  longitude: Type.Optional(Type.Number({ minimum: -180, maximum: 180 })),
});

export const stationResponseSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  title: Type.String(),
  description: Type.Optional(Type.String()),
  agencyId: Type.String({ format: 'uuid' }),
});
