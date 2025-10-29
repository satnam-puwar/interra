import type { CommandTeam } from '@domain/entities';
import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface ICommandTeamService {
  getCommandTeams(tenantId: UUID, principal: Principal): Promise<CommandTeam[]>;
}
