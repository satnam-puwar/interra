import { createEntitySchema } from '@intterra/http';
import { Type } from '@sinclair/typebox';

const incidentTypeAttributes = Type.Object({
  value: Type.String(),
  description: Type.Optional(Type.String()),
  active: Type.Boolean(),
  tenantId: Type.String({ format: 'uuid' }),
});

export const incidentTypeSchema = createEntitySchema(incidentTypeAttributes);

export const incidentTypeListResponseSchema = Type.Array(incidentTypeSchema);
