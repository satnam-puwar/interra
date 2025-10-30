import { type Kysely, type Selectable } from 'kysely';
import type { IIncidentTypeRepository } from '@domain/interfaces';
import { IncidentType } from '@domain/entities';
import type { IncidentDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';

function reconstructIncidentType(
  incidentTypeData: Selectable<IncidentDatabase['core.incident_type']>,
): IncidentType {
  return new IncidentType(
    {
      tenantId: new UUID(incidentTypeData.tenantId),
      value: incidentTypeData.value,
      description: incidentTypeData.description ?? undefined,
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

  async getByTenantId(tenantId: UUID): Promise<IncidentType[]> {
    const incidentTypes = await this._client
      .selectFrom('core.incident_type')
      .where('tenantId', '=', tenantId.attributes.value)
      .where('active', '=', true)
      .where('deletedAt', 'is', null)
      .selectAll()
      .orderBy('value', 'asc')
      .execute();

    return incidentTypes.map(reconstructIncidentType);
  }

  async getById(id: UUID): Promise<IncidentType | null> {
    const incidentType = await this._client
      .selectFrom('core.incident_type')
      .where('id', '=', id.attributes.value)
      .where('deletedAt', 'is', null)
      .selectAll()
      .executeTakeFirst();

    if (!incidentType) {
      return null;
    }

    return reconstructIncidentType(incidentType);
  }
}
