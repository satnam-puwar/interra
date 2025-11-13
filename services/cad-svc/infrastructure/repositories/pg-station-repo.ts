import type { Kysely, Selectable } from 'kysely';
import { sql } from 'kysely';
import type { CadDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { IStationRepository, StationStatus } from '@domain/repositories/station.repo.interface';
import { Station } from '@domain/entities/station.entity';
import type { StationTable } from '@infrastructure/database/schemas/station-table';
import type { StationRegionMapTable } from '@infrastructure/database/schemas/station-region-map-table';

export class PgStationRepository implements IStationRepository {
  constructor(private readonly db: Kysely<CadDatabase>) {}

  async agencyExists(agencyId: UUID, tenantId: UUID): Promise<boolean> {
    const row = await this.db
      .selectFrom('core.agencies')
      .select('id')
      .where('id', '=', agencyId.attributes.value)
      .where('tenantId', '=', tenantId.attributes.value)
      .executeTakeFirst();
    return row != null;
  }

  async regionExists(regionId: UUID, tenantId: UUID): Promise<boolean> {
    const row = await this.db
      .selectFrom('cad_core.regions')
      .select('id')
      .where('id', '=', regionId.attributes.value)
      .where('tenantId', '=', tenantId.attributes.value)
      .executeTakeFirst();
    return row != null;
  }

  async stateExists(stateId: UUID): Promise<boolean> {
    const row = await this.db
      .selectFrom('lookup.states')
      .select('id')
      .where('id', '=', stateId.attributes.value)
      .executeTakeFirst();
    return row != null;
  }

  async save(station: Station, tenantId: UUID, regionIdVOs?: Array<UUID | null>): Promise<Station> {
    const tenantIdValue = tenantId.attributes.value;

    // Normalize desired region ids to array of strings (no nulls)
    const desiredRegionIds = (regionIdVOs ?? []).map(r => {
      if (r instanceof UUID) return r.attributes.value;
      return null;
    });

    // Execute update/insert + mapping changes in a single transaction
    const savedRow = await this.db.transaction().execute(async trx => {
      const id = station.id.attributes.value;
      const statusValue = (station.attributes.status ?? 'Operational') as StationStatus;

      const row = {
        id,
        tenantId: tenantIdValue,
        title: station.attributes.title,
        description: station.attributes.description ?? null,
        identifier: station.attributes.identifier ?? null,
        version: station.attributes.version ?? 1,
        active: station.attributes.active ?? true,
        status: statusValue,
        startDate:
          station.attributes.startDate != null ? station.attributes.startDate.toISOString().split('T')[0] : null,
        endDate: station.attributes.endDate != null ? station.attributes.endDate.toISOString().split('T')[0] : null,
        agencyId: station.attributes.agencyId.attributes.value,
        latitude: station.attributes.latitude ?? null,
        longitude: station.attributes.longitude ?? null,
        address1: station.attributes.address1 ?? null,
        address2: station.attributes.address2 ?? null,
        city: station.attributes.city ?? null,
        state: station.attributes.state?.attributes?.value ?? null,
        postalCode: station.attributes.postalCode ?? null,
        county: null,
        country: station.attributes.country?.attributes?.value ?? null,
        geom: null,
        createdBy: station.createdBy.attributes.value,
        updatedBy: station.updatedBy.attributes.value,
      } as const;

      // First check if the record is present in the DB or not.
      const existing = await trx
        .selectFrom('cad_core.stations')
        .select('id')
        .where('id', '=', row.id)
        .where('tenantId', '=', row.tenantId)
        .executeTakeFirst();

      let saved: Selectable<StationTable> | null = null;

      if (existing == null) {
        // insert
        const inserted = await trx
          .insertInto('cad_core.stations')
          .values({
            id: row.id,
            tenantId: row.tenantId,
            title: row.title,
            description: row.description,
            identifier: row.identifier,
            version: row.version,
            active: row.active,
            status: row.status,
            startDate: row.startDate,
            endDate: row.endDate,
            agencyId: row.agencyId,
            address1: row.address1,
            address2: row.address2,
            city: row.city,
            state: row.state,
            postalCode: row.postalCode,
            country: row.country,
            geom:
              row.latitude != null && row.longitude != null
                ? sql`ST_SetSRID(ST_MakePoint(${row.longitude}, ${row.latitude}), 4326)`
                : null,
            createdBy: row.createdBy,
            updatedBy: row.updatedBy,
          })
          .returningAll()
          .executeTakeFirstOrThrow();
        saved = inserted;
      } else {
        const updated = await trx
          .updateTable('cad_core.stations')
          .set({
            title: row.title,
            description: row.description,
            identifier: row.identifier,
            version: sql`version + 1`,
            active: row.active,
            status: row.status,
            startDate: row.startDate,
            endDate: row.endDate,
            agencyId: row.agencyId,
            address1: row.address1,
            address2: row.address2,
            city: row.city,
            state: row.state,
            postalCode: row.postalCode,
            country: row.country,
            geom:
              row.latitude != null && row.longitude != null
                ? sql`ST_SetSRID(ST_MakePoint(${row.longitude}, ${row.latitude}), 4326)`
                : null,
            updatedBy: row.updatedBy,
            updatedAt: sql`now()`,
          })
          .where('id', '=', id)
          .where('tenantId', '=', tenantIdValue)
          .returningAll()
          .executeTakeFirst();
        if (updated !== null && updated !== undefined) saved = updated;
      }

      // saved should always be set to either updated or inserted row
      const stationId = (saved as Selectable<StationTable>).id;

      // handle stations_regions mappings
      // fetch current active mappings for this station/tenant
      const existingMaps = await trx
        .selectFrom('cad_core.stations_regions')
        .selectAll()
        .where('stationId', '=', stationId)
        .where('tenantId', '=', tenantIdValue)
        .where('active', '=', true)
        .execute();

      const existingRegionIds = (existingMaps as Selectable<StationRegionMapTable>[]).map(m => m.regionId);
      const normalizedDesired = desiredRegionIds.filter((id): id is string => id != null);

      // if the desired set is different from existing set, replace mappings
      const haveSame =
        normalizedDesired.length === existingRegionIds.length &&
        normalizedDesired.every((id, idx) => id === existingRegionIds[idx]);

      if (!haveSame) {
        if (existingRegionIds.length > 0) {
          // soft-deactivate existing mappings
          await trx
            .updateTable('cad_core.stations_regions')
            .set({
              active: false,
              updatedBy: station.updatedBy.attributes.value,
              updatedAt: sql`now()`,
              version: sql`version + 1`,
              isDeleted: true,
            })
            .where('stationId', '=', stationId)
            .where('tenantId', '=', tenantIdValue)
            .where('active', '=', true)
            .execute();
        }

        if (normalizedDesired.length > 0) {
          for (const regionId of normalizedDesired) {
            await trx
              .insertInto('cad_core.stations_regions')
              .values({
                id: new UUID().attributes.value,
                tenantId: tenantIdValue,
                version: 1,
                active: true,
                stationId,
                regionId,
                createdBy: station.createdBy.attributes.value,
                updatedBy: station.updatedBy.attributes.value,
              })
              .execute();
          }
        }
      }

      // after persisting mappings, fetch current active mapping ids in deterministic order
      const activeMaps = await trx
        .selectFrom('cad_core.stations_regions')
        .selectAll()
        .where('stationId', '=', stationId)
        .where('tenantId', '=', tenantIdValue)
        .where('active', '=', true)
        .orderBy('createdAt', 'asc')
        .execute();

      const regionIds = (activeMaps as Selectable<StationRegionMapTable>[]).map(m => m.regionId);

      // also fetch geometry as numeric lon/lat (if any)
      const geomRow = await trx
        .selectFrom('cad_core.stations')
        .select([sql`ST_X(geom)`.as('lon'), sql`ST_Y(geom)`.as('lat')])
        .where('id', '=', stationId)
        .where('tenantId', '=', tenantIdValue)
        .executeTakeFirst();

      const lon = geomRow?.lon ?? null;
      const lat = geomRow?.lat ?? null;

      return { station: saved as Selectable<StationTable>, regionIds, lat, lon };
    });

    // Map savedRow back to domain Station, include jurisdiction ids
    const {
      station: s,
      regionIds = [],
      lat = null,
      lon = null,
    } = savedRow as { station: Selectable<StationTable>; regionIds: string[]; lat: number | null; lon: number | null };
    const parseDateOnly = (d: string | Date): Date => {
      if (typeof d === 'string') {
        const [y, m, day] = d.split('-').map(Number);
        return new Date(Date.UTC(y, m - 1, day));
      }
      // If driver returned a Date object, use its local Y/M/D components to preserve the
      // original calendar date rather than relying on toISOString which shifts by timezone.
      const y = d.getFullYear();
      const m = d.getMonth() + 1;
      const day = d.getDate();
      return new Date(Date.UTC(y, m - 1, day));
    };

    return Station.create(
      {
        tenantId: new UUID(s.tenantId),
        title: s.title,
        description: s.description ?? null,
        identifier: s.identifier ?? null,
        agencyId: new UUID(s.agencyId),
        jurisdictionLevel1Id: regionIds.length > 0 ? new UUID(regionIds[0]) : null,
        jurisdictionLevel2Id: regionIds.length > 1 ? new UUID(regionIds[1]) : null,
        jurisdictionLevel3Id: regionIds.length > 2 ? new UUID(regionIds[2]) : null,
        jurisdictionLevel4Id: regionIds.length > 3 ? new UUID(regionIds[3]) : null,
        address1: s.address1 ?? null,
        address2: s.address2 ?? null,
        city: s.city ?? null,
        state: s.state != null ? new UUID(s.state) : null,
        postalCode: s.postalCode ?? null,
        country: s.country != null ? new UUID(s.country) : null,
        latitude: lat != null ? Number(lat) : null,
        longitude: lon != null ? Number(lon) : null,
        staffingLevel: null,
        version: s.version,
        active: s.active,
        status: s.status as unknown as StationStatus,
        startDate: s.startDate != null ? parseDateOnly(s.startDate) : null,
        endDate: s.endDate != null ? parseDateOnly(s.endDate) : null,
      },
      {
        id: new UUID(s.id),
        createdAt: s.createdAt,
        updatedAt: s.updatedAt,
        createdBy: new UUID(s.createdBy),
        updatedBy: new UUID(s.updatedBy),
        isDeleted: s.isDeleted,
      },
    );
  }
}
