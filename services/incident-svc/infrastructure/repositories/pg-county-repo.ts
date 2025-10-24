import { type Kysely, type Selectable } from 'kysely';
import type { ICountyRepository, CountyDetails } from '@domain/interfaces';
import { County } from '@domain/entities';
import type { IncidentDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';

function reconstructCounty(countyData: Selectable<IncidentDatabase['lookup.counties']>): County {
  return new County({
    id: new UUID(countyData.id),
    stateId: new UUID(countyData.stateId),
    fipsCounty: countyData.fipsCounty,
    fipsCode: countyData.fipsCode,
    name: countyData.name,
  });
}

export class PgCountyRepo implements ICountyRepository {
  private readonly _client: Kysely<IncidentDatabase>;

  constructor(client: Kysely<IncidentDatabase>) {
    this._client = client;
  }

  async getAll(): Promise<County[]> {
    const counties = await this._client
      .selectFrom('lookup.counties')
      .selectAll()
      .orderBy('name', 'asc')
      .execute();

    return counties.map(reconstructCounty);
  }

  async getByIncidentId(incidentId: UUID, tenantId: UUID): Promise<CountyDetails[]> {
    const countyDetails = await this._client
      .selectFrom('core.incident_counties as ic')
      .innerJoin('lookup.counties as c', 'c.id', 'ic.countyId')
      .select(['c.id', 'c.name', 'c.stateId'])
      .where('ic.incidentId', '=', incidentId.attributes.value)
      .where('ic.tenantId', '=', tenantId.attributes.value)
      .execute();

    return countyDetails.map(county => ({
      id: new UUID(county.id),
      name: county.name,
      stateId: new UUID(county.stateId),
    }));
  }
}
