import { createEntitySchema } from '@intterra/http';
import { Type } from '@sinclair/typebox';

const incidentStatusAttributes = Type.Object({
  value: Type.String(),
  tenantId: Type.String({ format: 'uuid' }),
  active: Type.Boolean(),
});

export const incidentStatusSchema = createEntitySchema(incidentStatusAttributes);

export const incidentStatusListResponseSchema = Type.Array(incidentStatusSchema);
