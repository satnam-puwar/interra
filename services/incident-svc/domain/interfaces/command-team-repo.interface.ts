import type { CommandTeam } from '@domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface ICommandTeamRepository {
  getByTenantId(tenantId: UUID): Promise<CommandTeam[]>;
  getById(id: UUID, tenantId: UUID): Promise<CommandTeam | null>;
}
