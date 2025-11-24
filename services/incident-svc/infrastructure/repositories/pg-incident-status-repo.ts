import { type Kysely, type Selectable } from 'kysely';
import type { IIncidentStatusRepository } from '@domain/interfaces';
import { IncidentStatus } from '@domain/entities';
import type { IncidentDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';

function reconstructIncidentStatus(
  incidentStatusData: Selectable<IncidentDatabase['core.incident_status']>,
): IncidentStatus {
  return new IncidentStatus(
    {
      tenantId: new UUID(incidentStatusData.tenantId),
      value: incidentStatusData.value,
      active: incidentStatusData.active,
    },
    {
      id: new UUID(incidentStatusData.id),
      createdAt: incidentStatusData.createdAt,
      updatedAt: incidentStatusData.updatedAt,
      createdBy: new UUID(incidentStatusData.createdBy),
      updatedBy: new UUID(incidentStatusData.updatedBy),
    },
  );
}

export class PgIncidentStatusRepo implements IIncidentStatusRepository {
  private readonly _client: Kysely<IncidentDatabase>;

  constructor(client: Kysely<IncidentDatabase>) {
    this._client = client;
  }

  async getByTenantId(tenantId: UUID): Promise<IncidentStatus[]> {
    const incidentStatuses = await this._client
      .selectFrom('core.incident_status')
      .where('tenantId', '=', tenantId.attributes.value)
      .where('active', '=', true)
      .where('deletedAt', 'is', null)
      .selectAll()
      .orderBy('value', 'asc')
      .execute();

    return incidentStatuses.map(reconstructIncidentStatus);
  }

  async getById(id: UUID): Promise<IncidentStatus | null> {
    const incidentStatus = await this._client
      .selectFrom('core.incident_status')
      .where('id', '=', id.attributes.value)
      .where('deletedAt', 'is', null)
      .selectAll()
      .executeTakeFirst();

    if (!incidentStatus) {
      return null;
    }

    return reconstructIncidentStatus(incidentStatus);
  }
}
