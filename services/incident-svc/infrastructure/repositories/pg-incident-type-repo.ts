import { type Kysely, type Selectable } from 'kysely';
import type { IIncidentTypeRepository } from '@domain/interfaces';
import { IncidentType } from '@domain/entities';
import type { IncidentDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';

function reconstructIncidentType(
  incidentTypeData: Selectable<IncidentDatabase['incident.incident_type']>,
): IncidentType {
  return new IncidentType(
    {
      tenantId: new UUID(incidentTypeData.tenantId),
      value: incidentTypeData.value,
      description: incidentTypeData.description,
      active: incidentTypeData.active,
    },
    {
      id: new UUID(incidentTypeData.id),
      createdAt: incidentTypeData.createdAt,
      updatedAt: incidentTypeData.updatedAt,
      createdBy: new UUID(incidentTypeData.createdBy),
      updatedBy: new UUID(incidentTypeData.updatedBy),
    },
  );
}

export class PgIncidentTypeRepo implements IIncidentTypeRepository {
  private readonly _client: Kysely<IncidentDatabase>;

  constructor(client: Kysely<IncidentDatabase>) {
    this._client = client;
  }

  async getByTenantId(tenantId: string): Promise<IncidentType[]> {
    const incidentTypes = await this._client
      .selectFrom('incident.incident_type')
      .where('tenantId', '=', tenantId)
      .where('active', '=', true)
      .where('deletedAt', 'is', null)
      .selectAll()
      .orderBy('value', 'asc')
      .execute();

    return incidentTypes.map(reconstructIncidentType);
  }
}
