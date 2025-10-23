import type {
  IIncidentRepository,
  Incident,
  CreateIncidentPayload,
  UpdateIncidentPayload,
} from '@domain/interfaces';
import type { ProximityDatabase } from '@infrastructure/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { sql, type Kysely, type Selectable } from 'kysely';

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

    return rows.map(r => ({
      incidentId: new UUID(r.incidentId as unknown as string),
      distanceMeters: (r as unknown as { distanceMeters: number }).distanceMeters,
      incidentCreationTimestamp: (r as unknown as { incidentCreationTimestamp: Date })
        .incidentCreationTimestamp,
    }));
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
      .where('i.incidentCreationTimestamp', '>', since)
      .execute();

    return rows.map(r => ({
      incidentId: new UUID(r.incidentId as unknown as string),
      distanceMeters: (r as unknown as { distanceMeters: number }).distanceMeters,
      incidentCreationTimestamp: (r as unknown as { incidentCreationTimestamp: Date })
        .incidentCreationTimestamp,
    }));
  }

  async create(incident: CreateIncidentPayload): Promise<Incident> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const values: any = {
      tenantId:
        (incident.tenantId as unknown as UUID).attributes?.value ??
        (incident.tenantId as unknown as string as string),
      name: incident.name,
      description: incident.description ?? null,
      radiusMeters: incident.radiusMeters,
      status: incident.status,
      incidentCreationTimestamp: incident.incidentCreationTimestamp ?? new Date(),
      endedAt: incident.endedAt ?? null,
      metadata: incident.metadata ?? null,
    };

    if (incident.location != null) {
      values.location = sql`ST_GeogFromText(${incident.location})`;
    } else {
      values.location = null;
    }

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
      .where('incidentId', '=', incidentId.attributes.value as string)
      .selectAll()
      .executeTakeFirst();

    return incident != null ? PgIncidentRepository.mapToIncident(incident) : null;
  }

  async getByTenantId(tenantId: UUID): Promise<Incident[]> {
    const incidents = await this._client
      .selectFrom('proximity.incidents')
      .where('tenantId', '=', tenantId.attributes.value as string)
      .selectAll()
      .orderBy('createdAt', 'desc')
      .execute();

    return incidents.map(PgIncidentRepository.mapToIncident);
  }

  async getActiveByTenantId(tenantId: UUID): Promise<Incident[]> {
    const incidents = await this._client
      .selectFrom('proximity.incidents')
      .where('tenantId', '=', tenantId.attributes.value as string)
      .where('status', '=', 'active')
      .where(eb => eb('endedAt', 'is', null).or('endedAt', '>', new Date()))
      .selectAll()
      .orderBy('createdAt', 'desc')
      .execute();

    return incidents.map(PgIncidentRepository.mapToIncident);
  }

  async update(incidentId: UUID, updates: UpdateIncidentPayload): Promise<Incident | null> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const updateData: any = {
      updatedAt: new Date(),
    };

    if (updates.tenantId !== undefined)
      updateData.tenantId =
        (updates.tenantId as unknown as UUID)?.attributes?.value ??
        (updates.tenantId as unknown as string as string);
    if (updates.name !== undefined) updateData.name = updates.name;
    if (updates.description !== undefined) updateData.description = updates.description ?? null;
    if (updates.radiusMeters !== undefined) updateData.radiusMeters = updates.radiusMeters;
    if (updates.status !== undefined) updateData.status = updates.status;
    if (updates.incidentCreationTimestamp !== undefined)
      updateData.incidentCreationTimestamp = updates.incidentCreationTimestamp;
    if (updates.endedAt !== undefined) updateData.endedAt = updates.endedAt ?? null;
    if (updates.metadata !== undefined) updateData.metadata = updates.metadata ?? null;

    if ('location' in updates) {
      updateData.location =
        updates.location != null ? sql`ST_GeogFromText(${updates.location})` : null;
    }

    const [updated] = await this._client
      .updateTable('proximity.incidents')
      .set(updateData)
      .where('incidentId', '=', incidentId.attributes.value as string)
      .returningAll()
      .execute();

    return updated != null ? PgIncidentRepository.mapToIncident(updated) : null;
  }

  async delete(incidentId: UUID): Promise<boolean> {
    const result = await this._client
      .deleteFrom('proximity.incidents')
      .where('incidentId', '=', incidentId.attributes.value as string)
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
    return {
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
    };
  }
}
