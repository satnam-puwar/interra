import type { CommandTeam } from '@domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { CommandTeamDetails } from './incident-repo.interface';

export interface ICommandTeamRepository {
  getByTenantId(tenantId: UUID): Promise<CommandTeam[]>;
  getById(id: UUID, tenantId: UUID): Promise<CommandTeamDetails | null>;
}
