import type { Kysely } from 'kysely';
import type { CadDatabase } from '@infrastructure/database/database';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { IStationRepository, CreateStationData, StationData } from '@domain/repositories/station.repo.interface';

export class PgStationRepository implements IStationRepository {
  constructor(private readonly db: Kysely<CadDatabase>) {}

  async createStation(data: CreateStationData, tenantId: UUID, createdBy: UUID): Promise<StationData> {
    // Defensive input validation: ensure UUID value objects are provided
    if (!tenantId || typeof tenantId.attributes?.value !== 'string') {
      throw new Error('Invalid tenantId provided to PgStationRepository.createStation');
    }

    if (!createdBy || typeof createdBy.attributes?.value !== 'string') {
      throw new Error('Invalid createdBy provided to PgStationRepository.createStation');
    }

    if (!data.agencyId || typeof data.agencyId.attributes?.value !== 'string') {
      throw new Error('Invalid agencyId provided to PgStationRepository.createStation');
    }

    const tenantIdValue = tenantId.attributes.value;
    const agencyIdValue = data.agencyId.attributes.value;
    const createdByValue = createdBy.attributes.value;

    try {
      const inserted = await this.db
        .insertInto('cad_core.stations')
        .values({
          tenantId: tenantIdValue,
          title: data.title,
          description: data.description ?? null,
          identifier: data.identifier ?? null,
          version: 1,
          active: true,
          status: 'Operational',
          startDate: null,
          endDate: null,
          agencyId: agencyIdValue,
          address1: data.address1 ?? null,
          address2: data.address2 ?? null,
          city: data.city ?? null,
          state: data.state ?? null,
          postalCode: data.postalCode ?? null,
          county: null,
          country: data.country ?? null,
          staffingLevel: data.staffingLevel ?? null,
          geom: null,
          createdBy: createdByValue,
          updatedBy: createdByValue,
        })
        .returningAll()
        .executeTakeFirstOrThrow();

      return {
        id: inserted.id,
        title: inserted.title,
        description: inserted.description ?? null,
        agencyId: inserted.agencyId,
      };
    } catch (error) {
      // Log and rethrow so centralized error handler can map DB errors appropriately.
      // Keep logging limited to avoid leaking sensitive fields.
      console.error('PgStationRepository.createStation error:', (error as Error).message ?? error);
      throw error;
    }
  }
}
