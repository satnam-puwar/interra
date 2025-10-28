import { createEntitySchema } from '@intterra/http';
import { Type } from '@sinclair/typebox';

const agencyAttributes = Type.Object({
  name: Type.String(),
  tenantId: Type.String({ format: 'uuid' }),
  description: Type.Optional(Type.String()),
});

export const agencySchema = createEntitySchema(agencyAttributes);

export const agencyListResponseSchema = Type.Array(agencySchema);
