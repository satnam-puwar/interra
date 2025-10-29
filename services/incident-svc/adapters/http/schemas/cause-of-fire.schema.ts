import { createEntitySchema } from '@intterra/http';
import { Type } from '@sinclair/typebox';

const causeOfFireAttributes = Type.Object({
  value: Type.String(),
  tenantId: Type.String({ format: 'uuid' }),
  description: Type.Optional(Type.String()),
  active: Type.Boolean(),
});

// TODO: This probably shouldn't be an entity
export const causeOfFireSchema = createEntitySchema(causeOfFireAttributes);

export const causeOfFireListResponseSchema = Type.Array(causeOfFireSchema);
