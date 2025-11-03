import { type Kysely, type Selectable } from 'kysely';
import type { IAgencyRepository } from '@domain/interfaces';
import { Agency } from '@domain/entities';
import type { IncidentDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';

function reconstructAgency(agencyData: Selectable<IncidentDatabase['core.agencies']>): Agency {
  return new Agency(
    {
      tenantId: new UUID(agencyData.tenantId),
      name: agencyData.name,
      description: agencyData.description ?? undefined,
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

  async getByIncidentId(incidentId: UUID, tenantId: UUID): Promise<Agency[]> {
    const agencyDetails = await this._client
      .selectFrom('core.incident_agencies as ia')
      .innerJoin('core.agencies as a', 'a.id', 'ia.agencyId')
      .selectAll('a')
      .where('ia.incidentId', '=', incidentId.attributes.value)
      .where('ia.tenantId', '=', tenantId.attributes.value)
      .where('ia.deletedAt', 'is', null)
      .execute();

    return agencyDetails.map(reconstructAgency);
  }

  async addAgenciesToIncident(
    incidentId: UUID,
    agencyIds: UUID[],
    tenantId: UUID,
    createdBy: UUID,
  ): Promise<void> {
    if (agencyIds.length === 0) return;

    await this._client
      .insertInto('core.incident_agencies')
      .values(
        agencyIds.map(agencyId => ({
          tenantId: tenantId.attributes.value,
          incidentId: incidentId.attributes.value,
          agencyId: agencyId.attributes.value,
          createdBy: createdBy.attributes.value,
          updatedBy: createdBy.attributes.value,
        })),
      )
      .execute();
  }

  async removeAllAgenciesFromIncident(incidentId: UUID, tenantId: UUID): Promise<void> {
    await this._client
      .deleteFrom('core.incident_agencies')
      .where('incidentId', '=', incidentId.attributes.value)
      .where('tenantId', '=', tenantId.attributes.value)
      .execute();
  }

  async replaceIncidentAgencies(
    incidentId: UUID,
    agencyIds: UUID[],
    tenantId: UUID,
    createdBy: UUID,
  ): Promise<void> {
    // Remove existing agencies
    await this._client.transaction().execute(async trx => {
      await trx
        .deleteFrom('core.incident_agencies')
        .where('incidentId', '=', incidentId.attributes.value)
        .where('tenantId', '=', tenantId.attributes.value)
        .execute();

      // Add new agencies
      if (agencyIds.length > 0) {
        await trx
          .insertInto('core.incident_agencies')
          .values(
            agencyIds.map(agencyId => ({
              tenantId: tenantId.attributes.value,
              incidentId: incidentId.attributes.value,
              agencyId: agencyId.attributes.value,
              createdBy: createdBy.attributes.value,
              updatedBy: createdBy.attributes.value,
            })),
          )
          .execute();
      }
    });
  }
}
