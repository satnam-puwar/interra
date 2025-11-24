import { createEntitySchema } from '@intterra/http';
import { Type } from '@sinclair/typebox';

export const commandTeamAttributes = Type.Object({
  name: Type.String(),
  description: Type.Optional(Type.String()),
  tenantId: Type.String({ format: 'uuid' }),
});

export const commandTeamSchema = createEntitySchema(commandTeamAttributes);

export const commandTeamListResponseSchema = Type.Array(commandTeamSchema);
