import { type Kysely, type Selectable } from 'kysely';
import type { ICommandTeamRepository } from '@domain/interfaces';
import { CommandTeam } from '@domain/entities';
import type { IncidentDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';

function reconstructCommandTeam(
  commandTeamData: Selectable<IncidentDatabase['core.command_teams']>,
): CommandTeam {
  return new CommandTeam(
    {
      tenantId: new UUID(commandTeamData.tenantId),
      name: commandTeamData.name,
      description: commandTeamData.description ?? undefined,
    },
    {
      id: new UUID(commandTeamData.id),
      createdAt: commandTeamData.createdAt,
      updatedAt: commandTeamData.updatedAt,
      createdBy: new UUID(commandTeamData.createdBy),
      updatedBy: new UUID(commandTeamData.updatedBy),
    },
  );
}

export class PgCommandTeamRepo implements ICommandTeamRepository {
  private readonly _client: Kysely<IncidentDatabase>;

  constructor(client: Kysely<IncidentDatabase>) {
    this._client = client;
  }

  async getByTenantId(tenantId: UUID): Promise<CommandTeam[]> {
    const commandTeams = await this._client
      .selectFrom('core.command_teams')
      .where('tenantId', '=', tenantId.attributes.value)
      .where('deletedAt', 'is', null)
      .selectAll()
      .orderBy('name', 'asc')
      .execute();

    return commandTeams.map(reconstructCommandTeam);
  }

  async getById(id: UUID, tenantId: UUID): Promise<CommandTeam | null> {
    const commandTeam = await this._client
      .selectFrom('core.command_teams')
      .selectAll()
      .where('id', '=', id.attributes.value)
      .where('tenantId', '=', tenantId.attributes.value)
      .where('deletedAt', 'is', null)
      .executeTakeFirst();

    if (!commandTeam) {
      return null;
    }

    return reconstructCommandTeam(commandTeam);
  }
}
