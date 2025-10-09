import { type Kysely, type Selectable } from 'kysely';
import type { ICountyRepository } from '@domain/interfaces';
import { County } from '@domain/entities';
import type { IncidentDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';

function reconstructCounty(countyData: Selectable<IncidentDatabase['lookup.counties']>): County {
  return new County(
    {
      stateId: new UUID(countyData.stateId),
      fipsCounty: countyData.fipsCounty,
      fipsCode: countyData.fipsCode,
      name: countyData.name,
    },
    {
      id: new UUID(countyData.id),
      createdAt: new Date(),
      updatedAt: new Date(),
      createdBy: new UUID(countyData.id),
      updatedBy: new UUID(countyData.id),
    },
  );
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
}
