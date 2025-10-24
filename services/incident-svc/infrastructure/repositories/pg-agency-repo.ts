import { type Kysely, type Selectable } from 'kysely';
import type { IAgencyRepository, AgencyDetails } from '@domain/interfaces';
import { Agency } from '@domain/entities';
import type { IncidentDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';

function reconstructAgency(agencyData: Selectable<IncidentDatabase['core.agencies']>): Agency {
  return new Agency(
    {
      tenantId: new UUID(agencyData.tenantId),
      name: agencyData.name,
      description: agencyData.description,
    },
    {
      id: new UUID(agencyData.id),
      createdAt: agencyData.createdAt,
      updatedAt: agencyData.updatedAt,
      createdBy: new UUID(agencyData.createdBy),
      updatedBy: new UUID(agencyData.updatedBy),
    },
  );
}

export class PgAgencyRepo implements IAgencyRepository {
  private readonly _client: Kysely<IncidentDatabase>;

  constructor(client: Kysely<IncidentDatabase>) {
    this._client = client;
  }

  async getByTenantId(tenantId: UUID): Promise<Agency[]> {
    const agencies = await this._client
      .selectFrom('core.agencies')
      .where('tenantId', '=', tenantId.attributes.value)
      .where('deletedAt', 'is', null)
      .selectAll()
      .orderBy('name', 'asc')
      .execute();

    return agencies.map(reconstructAgency);
  }

  async getByIncidentId(incidentId: UUID, tenantId: UUID): Promise<AgencyDetails[]> {
    const agencyDetails = await this._client
      .selectFrom('core.incident_agencies as ia')
      .innerJoin('core.agencies as a', 'a.id', 'ia.agencyId')
      .select(['a.id', 'a.name', 'a.tenantId'])
      .where('ia.incidentId', '=', incidentId.attributes.value)
      .where('ia.tenantId', '=', tenantId.attributes.value)
      .execute();

    return agencyDetails.map(agency => ({
      id: new UUID(agency.id),
      name: agency.name,
      tenantId: new UUID(agency.tenantId),
    }));
  }
}
