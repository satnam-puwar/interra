import { Type } from '@sinclair/typebox';

const commandTeamItemSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  name: Type.String(),
  description: Type.Union([Type.String(), Type.Null()]),
});

export const commandTeamListResponseSchema = Type.Object({
  commandTeams: Type.Array(commandTeamItemSchema),
});
