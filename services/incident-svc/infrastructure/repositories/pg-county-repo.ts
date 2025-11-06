import { type Kysely, type Selectable } from 'kysely';
import type { ICountyRepository } from '@domain/interfaces';
import { County } from '@domain/entities';
import type { IncidentDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';

function reconstructCounty(countyData: Selectable<IncidentDatabase['lookup.counties']>): County {
  return new County(new UUID(countyData.id), {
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
    const counties = await this._client.selectFrom('lookup.counties').selectAll().orderBy('name', 'asc').execute();

    return counties.map(reconstructCounty);
  }

  async getByIncidentId(incidentId: UUID, tenantId: UUID): Promise<County[]> {
    const countyDetails = await this._client
      .selectFrom('core.incident_counties as ic')
      .innerJoin('lookup.counties as c', 'c.id', 'ic.countyId')
      .selectAll('c')
      .where('ic.incidentId', '=', incidentId.attributes.value)
      .where('ic.tenantId', '=', tenantId.attributes.value)
      .where('ic.deletedAt', 'is', null)
      .execute();

    return countyDetails.map(reconstructCounty);
  }

  async addCountiesToIncident(incidentId: UUID, countyIds: UUID[], tenantId: UUID, createdBy: UUID): Promise<void> {
    if (countyIds.length === 0) return;

    await this._client
      .insertInto('core.incident_counties')
      .values(
        countyIds.map(countyId => ({
          tenantId: tenantId.attributes.value,
          incidentId: incidentId.attributes.value,
          countyId: countyId.attributes.value,
          createdBy: createdBy.attributes.value,
          updatedBy: createdBy.attributes.value,
        })),
      )
      .execute();
  }

  async removeAllCountiesFromIncident(incidentId: UUID, tenantId: UUID): Promise<void> {
    await this._client
      .deleteFrom('core.incident_counties')
      .where('incidentId', '=', incidentId.attributes.value)
      .where('tenantId', '=', tenantId.attributes.value)
      .execute();
  }

  async replaceIncidentCounties(incidentId: UUID, countyIds: UUID[], tenantId: UUID, userId: UUID): Promise<void> {
    // Remove existing counties
    await this._client.transaction().execute(async trx => {
      // Remove existing counties
      await trx
        .deleteFrom('core.incident_counties')
        .where('incidentId', '=', incidentId.attributes.value)
        .where('tenantId', '=', tenantId.attributes.value)
        .execute();

      // Add new counties
      if (countyIds.length > 0) {
        await trx
          .insertInto('core.incident_counties')
          .values(
            countyIds.map(countyId => ({
              tenantId: tenantId.attributes.value,
              incidentId: incidentId.attributes.value,
              countyId: countyId.attributes.value,
              createdBy: userId.attributes.value,
              updatedBy: userId.attributes.value,
            })),
          )
          .execute();
      }
    });
  }
}
