import type { Principal } from '@intterra/authz';

export interface CommandTeamListResponse {
  commandTeams: {
    id: string;
    name: string;
    description: string | null;
  }[];
}

export interface ICommandTeamService {
  getCommandTeams(tenantId: string, principal: Principal): Promise<CommandTeamListResponse>;
}
