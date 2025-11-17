import { type Kysely, sql } from 'kysely';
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

  // Unified save method (handles both insert and update)
  async save(perimeter: Perimeter): Promise<Perimeter> {
    const upserted = await this._client
      .insertInto('core.incident_perimeters')
      .values({
        id: perimeter.id?.attributes.value,
        tenantId: perimeter.attributes.tenantId.attributes.value,
        incidentId: perimeter.attributes.incidentId.attributes.value,
        active: perimeter.attributes.active,
        affectedArea: perimeter.attributes.affectedArea,
        affectedAreaUnitOfMeasure: perimeter.attributes.affectedAreaUnitOfMeasure,
        geom: perimeter.attributes.geom,
        name: perimeter.attributes.name,
        description: perimeter.attributes.description,
        createdBy: perimeter.createdBy.attributes.value,
        updatedBy: perimeter.updatedBy.attributes.value,
      })
      .onConflict(oc =>
        oc.column('id').doUpdateSet({
          active: perimeter.attributes.active,
          affectedArea: perimeter.attributes.affectedArea,
          affectedAreaUnitOfMeasure: perimeter.attributes.affectedAreaUnitOfMeasure,
          geom: perimeter.attributes.geom,
          name: perimeter.attributes.name,
          description: perimeter.attributes.description,
          updatedBy: perimeter.updatedBy.attributes.value,
          updatedAt: new Date(),
        }),
      )
      .returning([
        'id',
        'tenantId',
        'incidentId',
        'active',
        'affectedArea',
        'affectedAreaUnitOfMeasure',
        'name',
        'description',
        'createdAt',
        'updatedAt',
        'createdBy',
        'updatedBy',
        sql<Polygon | null>`ST_AsGeoJSON(geom::geometry)::json`.as('geom'),
      ])
      .executeTakeFirstOrThrow();

    const attributes: PerimeterAttributes = {
      tenantId: new UUID(upserted.tenantId),
      incidentId: new UUID(upserted.incidentId ?? ''),
      active: upserted.active,
      affectedArea: upserted.affectedArea ?? undefined,
      affectedAreaUnitOfMeasure: upserted.affectedAreaUnitOfMeasure ?? undefined,
      geom: upserted.geom ?? undefined,
      name: upserted.name ?? undefined,
      description: upserted.description ?? undefined,
    };

    return new Perimeter(attributes, {
      id: new UUID(upserted.id),
      createdAt: upserted.createdAt,
      updatedAt: upserted.updatedAt,
      createdBy: new UUID(upserted.createdBy),
      updatedBy: new UUID(upserted.updatedBy),
    });
  }

  async getByIncidentId(incidentId: UUID, tenantId: UUID): Promise<Perimeter[]> {
    const perimeterRows = await this._client
      .selectFrom('core.incident_perimeters')
      .select([
        'id',
        'tenantId',
        'incidentId',
        'active',
        'affectedArea',
        'affectedAreaUnitOfMeasure',
        'name',
        'description',
        'createdAt',
        'updatedAt',
        'createdBy',
        'updatedBy',
        sql<Polygon | null>`ST_AsGeoJSON(geom::geometry)::json`.as('geom'),
      ])
      .where('incidentId', '=', incidentId.attributes.value)
      .where('tenantId', '=', tenantId.attributes.value)
      .where('deletedAt', 'is', null)
      .execute();

    return perimeterRows.map(row => {
      const attributes: PerimeterAttributes = {
        tenantId: new UUID(row.tenantId),
        incidentId: new UUID(row.incidentId ?? ''),
        active: row.active,
        affectedArea: row.affectedArea ?? undefined,
        affectedAreaUnitOfMeasure: row.affectedAreaUnitOfMeasure ?? undefined,
        geom: row.geom ?? undefined,
        name: row.name ?? undefined,
        description: row.description ?? undefined,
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
