import { createEntitySchema } from '@intterra/http';
import { Type } from '@sinclair/typebox';

export const wildfireMetadataAttributes = Type.Object({
  incidentId: Type.String({ format: 'uuid' }),
  cause: Type.Optional(Type.String()),
  acresBurned: Type.Optional(Type.Number()),
  fuelType: Type.Optional(Type.String()),
  containmentPercentage: Type.Number(),
  expectedFullContainmentDate: Type.Optional(Type.String({ format: 'date-time' })),
  controlDate: Type.Optional(Type.String({ format: 'date-time' })),
});

// TODO: this probably shouldn't be an entity
export const wildfireMetadataSchema = createEntitySchema(wildfireMetadataAttributes);
