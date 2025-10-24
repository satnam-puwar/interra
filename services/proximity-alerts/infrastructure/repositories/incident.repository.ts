import type {
  IIncidentRepository,
  Incident,
  CreateIncidentPayload,
  UpdateIncidentPayload,
} from '@domain/interfaces';
import type { ProximityDatabase } from '@infrastructure/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { sql, type Kysely, type Selectable } from 'kysely';
import { QueryResultMapper } from '@domain/types';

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
      const incidentId = QueryResultMapper.extractField(r, 'incidentId') as string;
      const distanceMeters = QueryResultMapper.extractField(r, 'distanceMeters') as number;
      const incidentCreationTimestamp = QueryResultMapper.extractField(
        r,
        'incidentCreationTimestamp',
      ) as Date;

      return {
        incidentId: new UUID(incidentId),
        distanceMeters,
        incidentCreationTimestamp,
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
      .where('i.incidentCreationTimestamp', '>', since)
      .execute();

    return rows.map(r => {
      const incidentId = QueryResultMapper.extractField(r, 'incidentId') as string;
      const distanceMeters = QueryResultMapper.extractField(r, 'distanceMeters') as number;
      const incidentCreationTimestamp = QueryResultMapper.extractField(
        r,
        'incidentCreationTimestamp',
      ) as Date;

      return {
        incidentId: new UUID(incidentId),
        distanceMeters,
        incidentCreationTimestamp,
      };
    });
  }

  async create(incident: CreateIncidentPayload): Promise<Incident> {
    const [created] = await this._client
      .insertInto('proximity.incidents')
      .values(() => ({
        tenantId:
          QueryResultMapper.extractField(incident, 'tenantId') ??
          (incident.tenantId as UUID).attributes?.value ??
          (incident.tenantId as string),
        name: incident.name,
        description: incident.description ?? null,
        radiusMeters: incident.radiusMeters,
        status: incident.status,
        incidentCreationTimestamp: incident.incidentCreationTimestamp ?? new Date(),
        endedAt: incident.endedAt ?? null,
        metadata: incident.metadata ?? null,
        location:
          incident.location != null
            ? sql<string>`ST_GeogFromText(${incident.location})`
            : sql<string>`NULL`,
      }))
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
    const [updated] = await this._client
      .updateTable('proximity.incidents')
      .set(() => ({
        updatedAt: new Date(),
        ...(updates.tenantId !== undefined
          ? {
              tenantId:
                QueryResultMapper.extractField(updates, 'tenantId') ??
                (updates.tenantId as UUID)?.attributes?.value ??
                (updates.tenantId as string),
            }
          : {}),
        ...(updates.name !== undefined ? { name: updates.name } : {}),
        ...(updates.description !== undefined ? { description: updates.description ?? null } : {}),
        ...(updates.radiusMeters !== undefined ? { radiusMeters: updates.radiusMeters } : {}),
        ...(updates.status !== undefined ? { status: updates.status } : {}),
        ...(updates.incidentCreationTimestamp !== undefined
          ? { incidentCreationTimestamp: updates.incidentCreationTimestamp }
          : {}),
        ...(updates.endedAt !== undefined ? { endedAt: updates.endedAt ?? null } : {}),
        ...(updates.metadata !== undefined ? { metadata: updates.metadata ?? null } : {}),
        ...('location' in updates
          ? {
              location:
                updates.location != null
                  ? sql<string>`ST_GeogFromText(${updates.location})`
                  : sql<string>`NULL`,
            }
          : {}),
      }))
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
