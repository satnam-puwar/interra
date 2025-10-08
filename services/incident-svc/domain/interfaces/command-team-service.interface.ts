import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface CommandTeamListResponse {
  commandTeams: {
    id: UUID;
    name: string;
    description: string | null;
  }[];
}

export interface ICommandTeamService {
  getCommandTeams(tenantId: UUID, principal: Principal): Promise<CommandTeamListResponse>;
}
