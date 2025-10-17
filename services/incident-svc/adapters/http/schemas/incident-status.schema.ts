import { Type } from '@sinclair/typebox';

const incidentStatusItemSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  value: Type.String(),
});

export const incidentStatusListResponseSchema = Type.Object({
  incidentStatuses: Type.Array(incidentStatusItemSchema),
});
