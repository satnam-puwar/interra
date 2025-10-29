import type { CommandTeam } from '@domain/entities';

export interface CommandTeamDTO {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
  attributes: {
    tenantId: string;
    name: string;
    description?: string | undefined;
  };
}

export function transformCommandTeamToDTO(commandTeam: CommandTeam): CommandTeamDTO {
  return {
    id: commandTeam.id.attributes.value,
    createdAt: commandTeam.createdAt.toISOString(),
    updatedAt: commandTeam.updatedAt.toISOString(),
    createdBy: commandTeam.createdBy.attributes.value,
    updatedBy: commandTeam.updatedBy.attributes.value,
    attributes: {
      tenantId: commandTeam.attributes.tenantId.attributes.value,
      name: commandTeam.attributes.name,
      description: commandTeam.attributes.description,
    },
  };
}
