import type { Kysely } from 'kysely';
import { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError } from '@intterra/errors';
import type { ETLDatabase } from '../database/database';
import type {
  IIncidentWarehouseRepository,
  IncidentSearchCriteria,
  IncidentListResult,
} from '@src/domain/repositories/incident-warehouse.repo.interface';
import { WarehouseIncident } from '@src/domain/entities/warehouse-incident.entity';

interface WarehouseIncidentRow {
  id: string;
  tenantId: string;
  externalId: string;
  externalSource: string;
  incidentNumber: string;
  description: string | null;
  status: string;
  locationAddress: string | null;
  locationLatitude: number | null;
  locationLongitude: number | null;
  occurredAt: Date;
  rawData: unknown;
  syncedToIncidentSvc: boolean;
  syncedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  updatedBy: string;
  isDeleted: boolean;
}

export class PgIncidentWarehouseRepository implements IIncidentWarehouseRepository {
  constructor(private readonly db: Kysely<ETLDatabase>) {}

  async save(incident: WarehouseIncident): Promise<WarehouseIncident> {
    // Check if incident exists
    const existing = await this.db
      .selectFrom('warehouse.incidents')
      .select(['id', 'tenantId'])
      .where('id', '=', incident.id.attributes.value)
      .executeTakeFirst();

    if (existing) {
      // Verify tenant matches
      if (existing.tenantId !== incident.attributes.tenantId.attributes.value) {
        throw new BadValueError('Tenant mismatch: cannot save entity for a different tenant');
      }

      // Update existing
      const result = await this.db
        .updateTable('warehouse.incidents')
        .set({
          externalId: incident.attributes.externalId,
          externalSource: incident.attributes.externalSource,
          incidentNumber: incident.attributes.incidentNumber,
          description: incident.attributes.description,
          status: incident.attributes.status,
          locationAddress: incident.attributes.locationAddress,
          locationLatitude: incident.attributes.locationLatitude,
          locationLongitude: incident.attributes.locationLongitude,
          occurredAt: incident.attributes.occurredAt,
          rawData: JSON.stringify(incident.attributes.rawData),
          syncedToIncidentSvc: incident.attributes.syncedToIncidentSvc,
          syncedAt: incident.attributes.syncedAt,
          updatedAt: incident.updatedAt,
          updatedBy: incident.updatedBy.attributes.value,
          isDeleted: incident.isDeleted,
        })
        .where('id', '=', incident.id.attributes.value)
        .where('tenantId', '=', incident.attributes.tenantId.attributes.value)
        .returningAll()
        .executeTakeFirstOrThrow();

      return this.mapToEntity(result);
    } else {
      // Insert new
      const result = await this.db
        .insertInto('warehouse.incidents')
        .values({
          id: incident.id.attributes.value,
          tenantId: incident.attributes.tenantId.attributes.value,
          externalId: incident.attributes.externalId,
          externalSource: incident.attributes.externalSource,
          incidentNumber: incident.attributes.incidentNumber,
          description: incident.attributes.description,
          status: incident.attributes.status,
          locationAddress: incident.attributes.locationAddress,
          locationLatitude: incident.attributes.locationLatitude,
          locationLongitude: incident.attributes.locationLongitude,
          occurredAt: incident.attributes.occurredAt,
          rawData: JSON.stringify(incident.attributes.rawData),
          syncedToIncidentSvc: incident.attributes.syncedToIncidentSvc,
          syncedAt: incident.attributes.syncedAt,
          createdAt: incident.createdAt,
          updatedAt: incident.updatedAt,
          createdBy: incident.createdBy.attributes.value,
          updatedBy: incident.updatedBy.attributes.value,
          isDeleted: incident.isDeleted,
        })
        .returningAll()
        .executeTakeFirstOrThrow();

      return this.mapToEntity(result);
    }
  }

  async bulkSave(incidents: WarehouseIncident[]): Promise<WarehouseIncident[]> {
    if (incidents.length === 0) {
      return [];
    }

    // Use bulk insert with ON CONFLICT for efficient upsert
    const values = incidents.map(incident => ({
      id: incident.id.attributes.value,
      tenantId: incident.attributes.tenantId.attributes.value,
      externalId: incident.attributes.externalId,
      externalSource: incident.attributes.externalSource,
      incidentNumber: incident.attributes.incidentNumber,
      description: incident.attributes.description,
      status: incident.attributes.status,
      locationAddress: incident.attributes.locationAddress,
      locationLatitude: incident.attributes.locationLatitude,
      locationLongitude: incident.attributes.locationLongitude,
      occurredAt: incident.attributes.occurredAt,
      rawData: JSON.stringify(incident.attributes.rawData),
      syncedToIncidentSvc: incident.attributes.syncedToIncidentSvc,
      syncedAt: incident.attributes.syncedAt,
      createdAt: incident.createdAt,
      updatedAt: incident.updatedAt,
      createdBy: incident.createdBy.attributes.value,
      updatedBy: incident.updatedBy.attributes.value,
      isDeleted: incident.isDeleted,
    }));

    const results = await this.db
      .insertInto('warehouse.incidents')
      .values(values)
      .onConflict(oc =>
        oc.columns(['tenantId', 'externalSource', 'externalId']).doUpdateSet(eb => ({
          incidentNumber: eb.ref('excluded.incidentNumber'),
          description: eb.ref('excluded.description'),
          status: eb.ref('excluded.status'),
          locationAddress: eb.ref('excluded.locationAddress'),
          locationLatitude: eb.ref('excluded.locationLatitude'),
          locationLongitude: eb.ref('excluded.locationLongitude'),
          occurredAt: eb.ref('excluded.occurredAt'),
          rawData: eb.ref('excluded.rawData'),
          syncedToIncidentSvc: eb.ref('excluded.syncedToIncidentSvc'),
          syncedAt: eb.ref('excluded.syncedAt'),
          updatedAt: eb.ref('excluded.updatedAt'),
          updatedBy: eb.ref('excluded.updatedBy'),
          isDeleted: eb.ref('excluded.isDeleted'),
        })),
      )
      .returningAll()
      .execute();

    return results.map(row => this.mapToEntity(row));
  }

  async findById(id: UUID, tenantId: UUID): Promise<WarehouseIncident | null> {
    const result = await this.db
      .selectFrom('warehouse.incidents')
      .selectAll()
      .where('id', '=', id.attributes.value)
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isDeleted', '=', false)
      .executeTakeFirst();

    return result ? this.mapToEntity(result) : null;
  }

  async findByExternalId(
    externalId: string,
    externalSource: string,
    tenantId: UUID,
  ): Promise<WarehouseIncident | null> {
    const result = await this.db
      .selectFrom('warehouse.incidents')
      .selectAll()
      .where('externalId', '=', externalId)
      .where('externalSource', '=', externalSource)
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isDeleted', '=', false)
      .executeTakeFirst();

    return result ? this.mapToEntity(result) : null;
  }

  async findMany(criteria: IncidentSearchCriteria, tenantId: UUID): Promise<IncidentListResult> {
    const { limit = 100, offset = 0, externalSource, synced, since } = criteria;

    let query = this.db
      .selectFrom('warehouse.incidents')
      .selectAll()
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isDeleted', '=', false);

    if (externalSource !== undefined) {
      query = query.where('externalSource', '=', externalSource);
    }

    if (synced !== undefined) {
      query = query.where('syncedToIncidentSvc', '=', synced);
    }

    if (since !== undefined) {
      query = query.where('createdAt', '>=', since);
    }

    const [results, countResult] = await Promise.all([
      query.orderBy('createdAt', 'desc').limit(limit).offset(offset).execute(),
      this.db
        .selectFrom('warehouse.incidents')
        .select((eb) => eb.fn.countAll<number>().as('count'))
        .where('tenantId', '=', tenantId.attributes.value)
        .where('isDeleted', '=', false)
        .$if(externalSource !== undefined, (qb) => qb.where('externalSource', '=', externalSource!))
        .$if(synced !== undefined, (qb) => qb.where('syncedToIncidentSvc', '=', synced!))
        .$if(since !== undefined, (qb) => qb.where('createdAt', '>=', since!))
        .executeTakeFirstOrThrow(),
    ]);

    return {
      incidents: results.map((row) => this.mapToEntity(row)),
      total: countResult.count,
      limit,
      offset,
    };
  }

  async markAsSynced(incidentIds: UUID[], tenantId: UUID, principal: UUID): Promise<number> {
    const result = await this.db
      .updateTable('warehouse.incidents')
      .set({
        syncedToIncidentSvc: true,
        syncedAt: new Date(),
        updatedAt: new Date(),
        updatedBy: principal.attributes.value,
      })
      .where('tenantId', '=', tenantId.attributes.value)
      .where(
        'id',
        'in',
        incidentIds.map((id) => id.attributes.value),
      )
      .execute();

    return Number(result[0]?.numUpdatedRows ?? 0);
  }

  async countUnsynced(tenantId: UUID): Promise<number> {
    const result = await this.db
      .selectFrom('warehouse.incidents')
      .select((eb) => eb.fn.countAll<number>().as('count'))
      .where('tenantId', '=', tenantId.attributes.value)
      .where('syncedToIncidentSvc', '=', false)
      .where('isDeleted', '=', false)
      .executeTakeFirstOrThrow();

    return result.count;
  }

  private mapToEntity(row: WarehouseIncidentRow): WarehouseIncident {
    // Parse rawData from JSON string
    let rawData: Record<string, unknown> = {};
    if (typeof row.rawData === 'string') {
      try {
        rawData = JSON.parse(row.rawData) as Record<string, unknown>;
      } catch {
        rawData = {};
      }
    } else if (typeof row.rawData === 'object' && row.rawData !== null) {
      rawData = row.rawData as Record<string, unknown>;
    }

    return WarehouseIncident.create(
      {
        tenantId: new UUID(row.tenantId),
        externalId: row.externalId,
        externalSource: row.externalSource,
        incidentNumber: row.incidentNumber,
        description: row.description,
        status: row.status,
        locationAddress: row.locationAddress,
        locationLatitude: row.locationLatitude,
        locationLongitude: row.locationLongitude,
        occurredAt: row.occurredAt,
        rawData,
        syncedToIncidentSvc: row.syncedToIncidentSvc,
        syncedAt: row.syncedAt,
      },
      {
        id: new UUID(row.id),
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        createdBy: new UUID(row.createdBy),
        updatedBy: new UUID(row.updatedBy),
        isDeleted: row.isDeleted,
      },
    );
  }
}
