import { createEntitySchema, polygonSchema } from '@intterra/http';
import { Type } from '@sinclair/typebox';

const perimeterAttributes = Type.Object({
  incidentId: Type.String({ format: 'uuid' }),
  active: Type.Boolean(),
  affectedArea: Type.Optional(Type.Number()),
  affectedAreaUnitOfMeasure: Type.Optional(Type.String()),
  geom: Type.Optional(polygonSchema),
  name: Type.Optional(Type.String()),
  description: Type.Optional(Type.String()),
});

export const perimeterSchema = createEntitySchema(perimeterAttributes);
