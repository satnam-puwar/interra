import type {
  IIncidentRepository,
  CreateIncidentPayload,
  UpdateIncidentPayload,
} from '@domain/interfaces';
import { Incident } from '@domain/entities';
import type { ProximityDatabase } from '@infrastructure/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { sql, type Kysely, type Selectable } from 'kysely';
import { QueryResultMapper } from '@infrastructure/utils/query-result-mapper';

export class PgIncidentRepository implements IIncidentRepository {
  private readonly _client: Kysely<ProximityDatabase>;

  constructor(client: Kysely<ProximityDatabase>) {
    this._client = client;
  }

  async findActiveWithinPerimeter(
    pointWkt: string,
    radiusMeters: number,
  ): Promise<Array<{ incidentId: UUID; distanceMeters: number; incidentCreationTimestamp: Date }>> {
    const rows = await this._client
      .selectFrom('proximity.incidents as i')
      .select(eb => [
        eb.ref('i.incidentId').as('incidentId'),
        sql<Date>`COALESCE(i.incident_creation_timestamp, i.created_at)`.as(
          'incidentCreationTimestamp',
        ),
        sql<number>`ST_Distance(i.location, ST_GeogFromText(${pointWkt}))`.as('distanceMeters'),
      ])
      .where(eb => eb.or([eb('i.endedAt', 'is', null), eb('i.endedAt', '>', new Date())]))
      .where(sql<boolean>`ST_DWithin(i.location, ST_GeogFromText(${pointWkt}), ${radiusMeters})`)
      .execute();

    return rows.map(r => {
      const incidentId = QueryResultMapper.extractField(r, 'incidentId');
      const distanceMeters = QueryResultMapper.extractField(r, 'distanceMeters');
      const incidentCreationTimestamp = QueryResultMapper.extractField(
        r,
        'incidentCreationTimestamp',
      );

      if (incidentId === undefined) {
        throw new Error('Missing required field: incidentId');
      }
      if (distanceMeters === undefined) {
        throw new Error('Missing required field: distanceMeters');
      }
      if (incidentCreationTimestamp === undefined) {
        throw new Error('Missing required field: incidentCreationTimestamp');
      }

      return {
        incidentId: new UUID(incidentId as string),
        distanceMeters: distanceMeters as number,
        incidentCreationTimestamp: incidentCreationTimestamp as Date,
      };
    });
  }

  async findRecentActiveWithinPerimeter(
    pointWkt: string,
    radiusMeters: number,
    since: Date,
  ): Promise<Array<{ incidentId: UUID; distanceMeters: number; incidentCreationTimestamp: Date }>> {
    const rows = await this._client
      .selectFrom('proximity.incidents as i')
      .select(eb => [
        eb.ref('i.incidentId').as('incidentId'),
        sql<Date>`COALESCE(i.incident_creation_timestamp, i.created_at)`.as(
          'incidentCreationTimestamp',
        ),
        sql<number>`ST_Distance(i.location, ST_GeogFromText(${pointWkt}))`.as('distanceMeters'),
      ])
      .where(eb => eb.or([eb('i.endedAt', 'is', null), eb('i.endedAt', '>', new Date())]))
      .where(sql<boolean>`ST_DWithin(i.location, ST_GeogFromText(${pointWkt}), ${radiusMeters})`)
      .where(sql<boolean>`i.incident_creation_timestamp > ${since}`)
      .execute();

    return rows.map(r => {
      const incidentId = QueryResultMapper.extractField(r, 'incidentId');
      const distanceMeters = QueryResultMapper.extractField(r, 'distanceMeters');
      const incidentCreationTimestamp = QueryResultMapper.extractField(
        r,
        'incidentCreationTimestamp',
      );

      if (incidentId === undefined) {
        throw new Error('Missing required field: incidentId');
      }
      if (distanceMeters === undefined) {
        throw new Error('Missing required field: distanceMeters');
      }
      if (incidentCreationTimestamp === undefined) {
        throw new Error('Missing required field: incidentCreationTimestamp');
      }

      return {
        incidentId: new UUID(incidentId as string),
        distanceMeters: distanceMeters as number,
        incidentCreationTimestamp: incidentCreationTimestamp as Date,
      };
    });
  }

  async create(incident: CreateIncidentPayload): Promise<Incident> {
    // Extract UUID values upfront
    const tenantIdValue = incident.tenantId.attributes.value;

    // Handle location
    const locationValue =
      incident.location != null
        ? sql<string>`ST_GeogFromText(${incident.location})`
        : sql<string>`NULL`;

    // Build clean values object
    const values = {
      tenantId: tenantIdValue,
      name: incident.name,
      description: incident.description ?? null,
      radiusMeters: incident.radiusMeters,
      status: incident.status,
      incidentCreationTimestamp: incident.incidentCreationTimestamp ?? new Date(),
      endedAt: incident.endedAt ?? null,
      metadata: incident.metadata ?? null,
      location: locationValue,
    };

    const [created] = await this._client
      .insertInto('proximity.incidents')
      .values(values)
      .returningAll()
      .execute();

    return PgIncidentRepository.mapToIncident(created);
  }

  async getById(incidentId: UUID): Promise<Incident | null> {
    const incident = await this._client
      .selectFrom('proximity.incidents')
      .where('incidentId', '=', incidentId.attributes.value)
      .selectAll()
      .executeTakeFirst();

    return incident != null ? PgIncidentRepository.mapToIncident(incident) : null;
  }

  async getByTenantId(tenantId: UUID): Promise<Incident[]> {
    const incidents = await this._client
      .selectFrom('proximity.incidents')
      .where('tenantId', '=', tenantId.attributes.value)
      .selectAll()
      .orderBy('createdAt', 'desc')
      .execute();

    return incidents.map(PgIncidentRepository.mapToIncident);
  }

  async getActiveByTenantId(tenantId: UUID): Promise<Incident[]> {
    const incidents = await this._client
      .selectFrom('proximity.incidents')
      .where('tenantId', '=', tenantId.attributes.value)
      .where('status', '=', 'active')
      .where(eb => eb.or([eb('endedAt', 'is', null), eb('endedAt', '>', new Date())]))
      .selectAll()
      .orderBy('createdAt', 'desc')
      .execute();

    return incidents.map(PgIncidentRepository.mapToIncident);
  }

  async update(incidentId: UUID, updates: UpdateIncidentPayload): Promise<Incident | null> {
    // Build update object cleanly
    const updateData: Record<string, unknown> = {
      updatedAt: new Date(),
    };

    if (updates.tenantId !== undefined) {
      updateData.tenantId = updates.tenantId.attributes.value;
    }
    if (updates.name !== undefined) {
      updateData.name = updates.name;
    }
    if (updates.description !== undefined) {
      updateData.description = updates.description ?? null;
    }
    if (updates.radiusMeters !== undefined) {
      updateData.radiusMeters = updates.radiusMeters;
    }
    if (updates.status !== undefined) {
      updateData.status = updates.status;
    }
    if (updates.incidentCreationTimestamp !== undefined) {
      updateData.incidentCreationTimestamp = updates.incidentCreationTimestamp;
    }
    if (updates.endedAt !== undefined) {
      updateData.endedAt = updates.endedAt ?? null;
    }
    if (updates.metadata !== undefined) {
      updateData.metadata = updates.metadata ?? null;
    }
    if ('location' in updates) {
      updateData.location =
        updates.location != null
          ? sql<string>`ST_GeogFromText(${updates.location})`
          : sql<string>`NULL`;
    }

    const [updated] = await this._client
      .updateTable('proximity.incidents')
      .set(updateData)
      .where('incidentId', '=', incidentId.attributes.value)
      .returningAll()
      .execute();

    return updated != null ? PgIncidentRepository.mapToIncident(updated) : null;
  }

  async delete(incidentId: UUID): Promise<boolean> {
    const result = await this._client
      .deleteFrom('proximity.incidents')
      .where('incidentId', '=', incidentId.attributes.value)
      .executeTakeFirst();

    // Kysely returns DeleteResult with numDeletedRows; coerce to number and compare
    const num = (result as { numDeletedRows?: bigint | number } | undefined)?.numDeletedRows;
    if (typeof num === 'bigint' || typeof num === 'number') {
      return Number(num) > 0;
    }
    // Fallback: if dialect/mock doesn't provide numDeletedRows, treat non-null result as success
    return result !== undefined && result !== null;
  }

  private static mapToIncident(
    data: Selectable<ProximityDatabase['proximity.incidents']>,
  ): Incident {
    return Incident.fromRepository({
      incidentId: new UUID(data.incidentId),
      tenantId: new UUID(data.tenantId),
      name: data.name,
      description: data.description ?? undefined,
      location: data.location,
      radiusMeters: data.radiusMeters,
      status: data.status as 'active' | 'inactive' | 'resolved',
      incidentCreationTimestamp: data.incidentCreationTimestamp ?? data.createdAt,
      endedAt: data.endedAt ?? undefined,
      metadata: data.metadata ?? undefined,
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
    });
  }
}
