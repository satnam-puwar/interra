import { Type } from '@sinclair/typebox';

const incidentTypeItemSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  value: Type.String(),
  description: Type.Union([Type.String(), Type.Null()]),
});

export const incidentTypeListResponseSchema = Type.Object({
  incidentTypes: Type.Array(incidentTypeItemSchema),
});
