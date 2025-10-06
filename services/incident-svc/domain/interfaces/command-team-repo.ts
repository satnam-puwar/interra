import type { CommandTeam } from '@domain/entities';

export interface ICommandTeamRepository {
  getByTenantId(tenantId: string): Promise<CommandTeam[]>;
}
