import type { CommandTeamListResponse } from '@domain/interfaces';

export interface SerializeCommandTeamListResponse {
  commandTeams: {
    id: string;
    name: string;
    description: string | null;
  }[];
}

export function serializeCommandTeamListResponseDTO(
  response: CommandTeamListResponse,
): SerializeCommandTeamListResponse {
  return {
    commandTeams: response.commandTeams.map(commandTeam => ({
      id: commandTeam.id.attributes.value,
      name: commandTeam.name,
      description: commandTeam.description,
    })),
  };
}
