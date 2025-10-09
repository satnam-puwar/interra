import { Type } from '@sinclair/typebox';

const agencyItemSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  name: Type.String(),
  description: Type.Union([Type.String(), Type.Null()]),
});

export const agencyListResponseSchema = Type.Object({
  agencies: Type.Array(agencyItemSchema),
});
