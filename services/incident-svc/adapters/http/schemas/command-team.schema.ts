import { Type } from '@sinclair/typebox';

export const commandTeamItemSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  name: Type.String(),
  description: Type.Union([Type.String(), Type.Null()]),
});

export const commandTeamDetailsSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  name: Type.String(),
  description: Type.Union([Type.String(), Type.Null()]),
  tenantId: Type.String({ format: 'uuid' }),
});

export const commandTeamListResponseSchema = Type.Object({
  commandTeams: Type.Array(commandTeamItemSchema),
});
