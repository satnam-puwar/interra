import type { IIncidentRepository } from '@domain/repositories';
import type { CreateIncidentPayload, UpdateIncidentPayload } from '@domain/interfaces/incident-service';
import { Incident, type IncidentAttributes } from '@domain/entities';
import type { ProximityDatabase } from '@infrastructure/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { EntityMetadata } from '@intterra/shared-domain/entities';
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
        sql<Date>`COALESCE(i.incident_creation_timestamp, i.created_at)`.as('incidentCreationTimestamp'),
        sql<number>`ST_Distance(i.location, ST_GeogFromText(${pointWkt}))`.as('distanceMeters'),
      ])
      .where('i.status', '=', 'active')
      .where(eb => eb.or([eb('i.endedAt', 'is', null), eb('i.endedAt', '>', new Date())]))
      .where(sql<boolean>`ST_DWithin(i.location, ST_GeogFromText(${pointWkt}), ${radiusMeters})`)
      .execute();

    return rows.map(r => ({
      incidentId: new UUID(r.incidentId),
      distanceMeters: r.distanceMeters,
      incidentCreationTimestamp: r.incidentCreationTimestamp,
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
        sql<Date>`COALESCE(i.incident_creation_timestamp, i.created_at)`.as('incidentCreationTimestamp'),
        sql<number>`ST_Distance(i.location, ST_GeogFromText(${pointWkt}))`.as('distanceMeters'),
      ])
      .where('i.status', '=', 'active')
      .where(eb => eb.or([eb('i.endedAt', 'is', null), eb('i.endedAt', '>', new Date())]))
      .where(sql<boolean>`ST_DWithin(i.location, ST_GeogFromText(${pointWkt}), ${radiusMeters})`)
      .where(sql<boolean>`i.incident_creation_timestamp > ${since}`)
      .execute();

    return rows.map(r => ({
      incidentId: new UUID(r.incidentId),
      distanceMeters: r.distanceMeters,
      incidentCreationTimestamp: r.incidentCreationTimestamp,
    }));
  }

  async create(incident: CreateIncidentPayload, actorId: UUID): Promise<Incident> {
    const tenantIdValue = incident.tenantId.attributes.value;
    const actorIdValue = actorId.attributes.value;
    const locationValue =
      incident.location != null ? sql<string>`ST_GeogFromText(${incident.location})` : sql<string>`NULL`;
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
      createdBy: actorIdValue,
      updatedBy: actorIdValue,
    };
    const [created] = await this._client.insertInto('proximity.incidents').values(values).returningAll().execute();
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

  async update(incidentId: UUID, updates: UpdateIncidentPayload, actorId: UUID): Promise<Incident | null> {
    const updateData: Record<string, unknown> = {
      updatedAt: new Date(),
      updatedBy: actorId.attributes.value,
    };
    if (updates.tenantId !== undefined) updateData.tenantId = updates.tenantId.attributes.value;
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
        updates.location != null ? sql<string>`ST_GeogFromText(${updates.location})` : sql<string>`NULL`;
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
    return Number(result?.numDeletedRows ?? 0) > 0;
  }

  private static mapToIncident(data: Selectable<ProximityDatabase['proximity.incidents']>): Incident {
    const attributes: IncidentAttributes = {
      tenantId: new UUID(data.tenantId),
      name: data.name,
      ...(data.description !== undefined && data.description !== null ? { description: data.description } : {}),
      location: data.location,
      radiusMeters: data.radiusMeters,
      status: data.status,
      incidentCreationTimestamp: data.incidentCreationTimestamp ?? data.createdAt,
      ...(data.endedAt !== undefined && data.endedAt !== null ? { endedAt: data.endedAt } : {}),
      ...(data.metadata !== undefined && data.metadata !== null ? { metadata: data.metadata } : {}),
    };

    const metadata: EntityMetadata = {
      id: new UUID(data.incidentId),
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
      createdBy: new UUID(data.createdBy),
      updatedBy: new UUID(data.updatedBy),
    };

    return new Incident(attributes, metadata);
  }
}
