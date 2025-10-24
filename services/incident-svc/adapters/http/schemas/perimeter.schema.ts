import { Type } from '@sinclair/typebox';

export const perimeterSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  incidentId: Type.String({ format: 'uuid' }),
  active: Type.Boolean(),
  affectedArea: Type.Union([Type.Number(), Type.Null()]),
  affectedAreaUnitOfMeasure: Type.Union([Type.String(), Type.Null()]),
  geom: Type.Union([Type.Unknown(), Type.Null()]),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' }),
});
