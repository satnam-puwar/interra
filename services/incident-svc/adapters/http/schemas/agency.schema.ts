import { Type } from '@sinclair/typebox';

export const agencyItemSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  name: Type.String(),
  description: Type.Union([Type.String(), Type.Null()]),
});

export const agencyDetailsSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  name: Type.String(),
  tenantId: Type.String({ format: 'uuid' }),
});

export const agencyListResponseSchema = Type.Object({
  agencies: Type.Array(agencyItemSchema),
});
