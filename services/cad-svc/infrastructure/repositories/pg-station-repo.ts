import type { Kysely } from 'kysely';
import { sql } from 'kysely';
import type { CadDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { IStationRepository, StationStatus } from '@domain/repositories/station.repo.interface';
import { Station } from '@domain/entities/station.entity';

export class PgStationRepository implements IStationRepository {
  constructor(private readonly db: Kysely<CadDatabase>) {}

  async save(station: Station, tenantId: UUID): Promise<Station> {
    const id = station.id.attributes.value;
    const tenantIdValue = tenantId.attributes.value;

    // Map entity to DB row (DB expects primitive types: strings, numbers, nulls)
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
      startDate: station.attributes.startDate != null ? station.attributes.startDate.toISOString().split('T')[0] : null,
      endDate: station.attributes.endDate != null ? station.attributes.endDate.toISOString().split('T')[0] : null,
      agencyId: station.attributes.agencyId.attributes.value,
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

    // Try update first (use row values only)
    const updated = await this.db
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
        geom: row.geom,
        updatedBy: row.updatedBy,
        updatedAt: sql`now()`,
      })
      .where('id', '=', id)
      .where('tenantId', '=', tenantIdValue)
      .returningAll()
      .executeTakeFirst();

    if (updated != null) {
      // Map DB row back to domain Station
      return Station.create(
        {
          title: updated.title,
          description: updated.description ?? null,
          identifier: updated.identifier ?? null,
          agencyId: new UUID(updated.agencyId),
          address1: updated.address1 ?? null,
          address2: updated.address2 ?? null,
          city: updated.city ?? null,
          state: updated.state != null ? new UUID(updated.state) : null,
          postalCode: updated.postalCode ?? null,
          country: updated.country != null ? new UUID(updated.country) : null,
          latitude: null,
          longitude: null,
          staffingLevel: null,
          version: updated.version,
          active: updated.active,
          status: updated.status,
          startDate: updated.startDate != null ? new Date(updated.startDate) : null,
          endDate: updated.endDate != null ? new Date(updated.endDate) : null,
        },
        {
          id: new UUID(updated.id),
          createdAt: updated.createdAt,
          updatedAt: updated.updatedAt,
          createdBy: new UUID(updated.createdBy),
          updatedBy: new UUID(updated.updatedBy),
          isDeleted: updated.isDeleted,
        },
      );
    }

    // Not updated -> insert
    const inserted = await this.db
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
      .returningAll()
      .executeTakeFirstOrThrow();

    return Station.create(
      {
        title: inserted.title,
        description: inserted.description ?? null,
        identifier: inserted.identifier ?? null,
        agencyId: new UUID(inserted.agencyId),
        address1: inserted.address1 ?? null,
        address2: inserted.address2 ?? null,
        city: inserted.city ?? null,
        state: inserted.state != null ? new UUID(inserted.state) : null,
        postalCode: inserted.postalCode ?? null,
        country: inserted.country != null ? new UUID(inserted.country) : null,
        latitude: null,
        longitude: null,
        staffingLevel: null,
        version: inserted.version,
        active: inserted.active,
        status: inserted.status as unknown as StationStatus,
        startDate: inserted.startDate != null ? new Date(inserted.startDate) : null,
        endDate: inserted.endDate != null ? new Date(inserted.endDate) : null,
      },
      {
        id: new UUID(inserted.id),
        createdAt: inserted.createdAt,
        updatedAt: inserted.updatedAt,
        createdBy: new UUID(inserted.createdBy),
        updatedBy: new UUID(inserted.updatedBy),
        isDeleted: inserted.isDeleted,
      },
    );
  }
}
