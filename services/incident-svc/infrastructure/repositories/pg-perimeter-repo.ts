import { type Kysely } from 'kysely';
import type { IPerimeterRepository } from '@domain/interfaces';
import { Perimeter, type PerimeterAttributes } from '@domain/entities';
import type { IncidentDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Polygon } from 'geojson';

export class PgPerimeterRepo implements IPerimeterRepository {
  private readonly _client: Kysely<IncidentDatabase>;

  constructor(client: Kysely<IncidentDatabase>) {
    this._client = client;
  }

  async getByIncidentId(incidentId: UUID, tenantId: UUID): Promise<Perimeter[]> {
    const perimeterRows = await this._client
      .selectFrom('core.incident_perimeters')
      .selectAll()
      .where('incidentId', '=', incidentId.attributes.value)
      .where('tenantId', '=', tenantId.attributes.value)
      .where('deletedAt', 'is', null)
      .execute();

    return perimeterRows.map(row => {
      const attributes: PerimeterAttributes = {
        tenantId: new UUID(row.tenantId),
        incidentId: new UUID(row.incidentId ?? ''),
        active: row.active,
        affectedArea: row.affectedArea,
        affectedAreaUnitOfMeasure: row.affectedAreaUnitOfMeasure,
        geom: row.geom as Polygon | null,
      };

      return new Perimeter(attributes, {
        id: new UUID(row.id),
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        createdBy: new UUID(row.createdBy),
        updatedBy: new UUID(row.updatedBy),
      });
    });
  }
}
