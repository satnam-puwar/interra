import { Type } from '@sinclair/typebox';

export const wildfireMetadataSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  incidentId: Type.String({ format: 'uuid' }),
  cause: Type.Union([Type.String(), Type.Null()]),
  acresBurned: Type.Union([Type.Number(), Type.Null()]),
  fuelType: Type.Union([Type.String(), Type.Null()]),
  containmentPercentage: Type.Number(),
  expectedFullContainmentDate: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' }),
});
