import { Type } from '@sinclair/typebox';

const causeOfFireItemSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  value: Type.String(),
  description: Type.Union([Type.String(), Type.Null()]),
  active: Type.Boolean(),
});

export const causeOfFireListResponseSchema = Type.Object({
  causeOfFires: Type.Array(causeOfFireItemSchema),
});
