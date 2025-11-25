import type { Kysely, Selectable } from 'kysely';
import { sql } from 'kysely';
import type { CadDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { IStationRepository } from '@domain/repositories/station.repo.interface';
import { Station } from '@domain/entities/station.entity';
import type { StationTable } from '@infrastructure/database/schemas/station-table';
import type { StationStatus } from '@domain/entities/station.entity';

export class PgStationRepository implements IStationRepository {
  constructor(private readonly db: Kysely<CadDatabase>) {}

  async save(station: Station): Promise<Station> {
    const tenantIdValue = station.attributes.tenantId.attributes.value;
    const jurisdictionIdVOs = station.attributes.jurisdictions;
    // Normalize desired region ids to array of strings (no nulls)
    const desiredjurisdictionIds = jurisdictionIdVOs?.map(r => {
      return r.attributes.value;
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
        geom:
          station.attributes.latitude != null && station.attributes.longitude != null
            ? sql`ST_SetSRID(ST_MakePoint(${station.attributes.longitude}, ${station.attributes.latitude}), 4326)`
            : null,
        createdBy: station.createdBy.attributes.value,
        updatedBy: station.updatedBy.attributes.value,
      } as const;

      const upserted = await trx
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
          geom: row.geom,
          createdBy: row.createdBy,
          updatedBy: row.updatedBy,
        })
        .onConflict(oc =>
          oc.column('id').doUpdateSet({
            title: row.title,
            description: row.description,
            identifier: row.identifier,
            version: sql`${sql.ref('cad_core.stations.version')} + 1`,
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
            geom: row.geom,
            updatedBy: row.updatedBy,
            updatedAt: sql`now()`,
          }),
        )
        .returningAll()
        .executeTakeFirstOrThrow();

      const saved: Selectable<StationTable> = upserted;

      // saved should always be set to either updated or inserted row
      const stationId = saved.id;

      // handle stations_regions mappings
      // fetch current active mappings for this station/tenant
      const existingMaps = await trx
        .selectFrom('cad_core.stations_jurisdictions')
        .selectAll()
        .where('stationId', '=', stationId)
        .where('tenantId', '=', tenantIdValue)
        .where('active', '=', true)
        .execute();

      const existingJurisdictionIds = existingMaps.map(m => m.jurisdictionId);
      const normalizedDesired = desiredjurisdictionIds?.filter((id): id is string => id != null) ?? [];

      // if the desired set is different from existing set, replace mappings
      const existingSet = new Set(existingJurisdictionIds);
      const desiredSet = new Set(normalizedDesired);
      const haveSame = existingSet.size === desiredSet.size && normalizedDesired.every(id => existingSet.has(id));
      if (!haveSame) {
        if (existingJurisdictionIds.length > 0) {
          // soft-deactivate existing mappings
          await trx
            .updateTable('cad_core.stations_jurisdictions')
            .set({
              active: false,
              updatedBy: station.updatedBy.attributes.value,
              updatedAt: sql`now()`,
              version: sql`${sql.ref('cad_core.stations_jurisdictions.version')} + 1`,
              isDeleted: true,
            })
            .where('stationId', '=', stationId)
            .where('tenantId', '=', tenantIdValue)
            .where('active', '=', true)
            .execute();
        }

        if (normalizedDesired.length > 0) {
          const newValues = [];
          for (const jurisdictionId of normalizedDesired) {
            newValues.push({
              tenantId: tenantIdValue,
              version: 1,
              active: true,
              stationId,
              jurisdictionId,
              createdBy: station.createdBy.attributes.value,
              updatedBy: station.updatedBy.attributes.value,
            });
          }
          await trx.insertInto('cad_core.stations_jurisdictions').values(newValues).execute();
        }
      }

      // after persisting mappings, fetch current active mapping ids in deterministic order
      const activeMaps = await trx
        .selectFrom('cad_core.stations_jurisdictions')
        .selectAll()
        .where('stationId', '=', stationId)
        .where('tenantId', '=', tenantIdValue)
        .where('active', '=', true)
        .orderBy('createdAt', 'asc')
        .execute();

      const jurisdictionIds = activeMaps.map(m => m.jurisdictionId);

      // also fetch geometry as numeric lon/lat (if any)
      const geomRow = await trx
        .selectFrom('cad_core.stations')
        .select([sql`ST_X(geom)`.as('lon'), sql`ST_Y(geom)`.as('lat')])
        .where('id', '=', stationId)
        .where('tenantId', '=', tenantIdValue)
        .executeTakeFirst();

      const lon = geomRow?.lon ?? null;
      const lat = geomRow?.lat ?? null;

      return { station: saved, jurisdictionIds, lat, lon };
    });

    // Map savedRow back to domain Station, include jurisdiction ids
    const { station: s, jurisdictionIds = [], lat = null, lon = null } = savedRow;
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
        ...(s.description != null && { description: s.description }),
        identifier: s.identifier,
        agencyId: new UUID(s.agencyId),
        jurisdictions: jurisdictionIds.map(rid => new UUID(rid)),
        ...(s.address1 != null && { address1: s.address1 }),
        ...(s.address2 != null && { address2: s.address2 }),
        ...(s.city != null && { city: s.city }),
        ...(s.state != null && { state: new UUID(s.state) }),
        ...(s.postalCode != null && { postalCode: s.postalCode }),
        ...(s.country != null && { country: new UUID(s.country) }),
        ...(lat != null && { latitude: Number(lat) }),
        ...(lon != null && { longitude: Number(lon) }),
        ...(s.startDate != null && { startDate: parseDateOnly(s.startDate) }),
        ...(s.endDate != null && { endDate: parseDateOnly(s.endDate) }),
        version: s.version,
        active: s.active,
        status: s.status as StationStatus,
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
