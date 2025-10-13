import { type Kysely, type Selectable, sql } from 'kysely';
import type {
  IIncidentRepository,
  ILocationOfInterestRepository,
  IReverseGeofenceIndexRepository,
  Incident,
  LocationOfInterest,
  ReverseGeofenceIndex,
} from '../../domain/interfaces/index.js';
import type { ProximityDatabase } from '../../infrastructure/database/database.js';

export class PgIncidentRepository implements IIncidentRepository {
  private readonly _client: Kysely<ProximityDatabase>;

  constructor(client: Kysely<ProximityDatabase>) {
    this._client = client;
  }

  async create(
    incident: Omit<Incident, 'incidentId' | 'createdAt' | 'updatedAt'>,
  ): Promise<Incident> {
    const values: any = {
      tenantId: incident.tenantId,
      name: incident.name,
      description: incident.description,
      radiusMeters: incident.radiusMeters,
      status: incident.status,
      incidentCreationTimestamp: incident.incidentCreationTimestamp,
      endedAt: incident.endedAt,
      metadata: incident.metadata,
    };
    
    // Handle location field specially for geography column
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

  async getById(incidentId: string): Promise<Incident | null> {
    const incident = await this._client
      .selectFrom('proximity.incidents')
      .where('incidentId', '=', incidentId)
      .selectAll()
      .executeTakeFirst();

    return incident != null ? PgIncidentRepository.mapToIncident(incident) : null;
  }

  async getByTenantId(tenantId: string): Promise<Incident[]> {
    const incidents = await this._client
      .selectFrom('proximity.incidents')
      .where('tenantId', '=', tenantId)
      .selectAll()
      .orderBy('createdAt', 'desc')
      .execute();

    return incidents.map(PgIncidentRepository.mapToIncident);
  }

  async getActiveByTenantId(tenantId: string): Promise<Incident[]> {
    const incidents = await this._client
      .selectFrom('proximity.incidents')
      .where('tenantId', '=', tenantId)
      .where('status', '=', 'active')
      .where(eb => eb('endedAt', 'is', null).or('endedAt', '>', new Date()))
      .selectAll()
      .orderBy('createdAt', 'desc')
      .execute();

    return incidents.map(PgIncidentRepository.mapToIncident);
  }

  async update(incidentId: string, updates: Partial<Incident>): Promise<Incident | null> {
    const updateData: any = {
      ...updates,
      updatedAt: new Date(),
    };
    
    // Handle location field specially for geography column
    if ('location' in updates) {
      updateData.location = updates.location != null ? sql`ST_GeogFromText(${updates.location})` : null;
    }
    
    const [updated] = await this._client
      .updateTable('proximity.incidents')
      .set(updateData)
      .where('incidentId', '=', incidentId)
      .returningAll()
      .execute();

    return updated != null ? PgIncidentRepository.mapToIncident(updated) : null;
  }

  async delete(incidentId: string): Promise<boolean> {
    const result = await this._client
      .deleteFrom('proximity.incidents')
      .where('incidentId', '=', incidentId)
      .execute();

    return result.length > 0;
  }

  private static mapToIncident(
    data: Selectable<ProximityDatabase['proximity.incidents']>,
  ): Incident {
    return {
      incidentId: data.incidentId,
      tenantId: data.tenantId,
      name: data.name,
      description: data.description ?? undefined,
      location: data.location,
      radiusMeters: data.radiusMeters,
      status: data.status as 'active' | 'inactive' | 'resolved',
      incidentCreationTimestamp: data.incidentCreationTimestamp ?? undefined,
      endedAt: data.endedAt ?? undefined,
      metadata: data.metadata ?? undefined,
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
    };
  }
}

export class PgLocationOfInterestRepository implements ILocationOfInterestRepository {
  private readonly _client: Kysely<ProximityDatabase>;

  constructor(client: Kysely<ProximityDatabase>) {
    this._client = client;
  }

  async create(
    loi: Omit<LocationOfInterest, 'loiId' | 'createdAt' | 'updatedAt'>,
  ): Promise<LocationOfInterest> {
    const values: any = {
      userId: loi.userId,
      name: loi.name,
      description: loi.description,
      radiusMeters: loi.radiusMeters,
      enabled: loi.enabled,
    };
    
    // Handle location field specially for geography column
    if (loi.location != null) {
      values.location = sql`ST_GeogFromText(${loi.location})`;
    } else {
      values.location = null;
    }
    
    const [created] = await this._client
      .insertInto('proximity.locations_of_interest')
      .values(values)
      .returningAll()
      .execute();

    return PgLocationOfInterestRepository.mapToLocationOfInterest(created);
  }

  async getById(loiId: string): Promise<LocationOfInterest | null> {
    const loi = await this._client
      .selectFrom('proximity.locations_of_interest')
      .where('loiId', '=', loiId)
      .selectAll()
      .executeTakeFirst();

    return loi != null ? PgLocationOfInterestRepository.mapToLocationOfInterest(loi) : null;
  }

  async getByUserId(userId: string): Promise<LocationOfInterest[]> {
    const lois = await this._client
      .selectFrom('proximity.locations_of_interest')
      .where('userId', '=', userId)
      .selectAll()
      .orderBy('createdAt', 'desc')
      .execute();

    return lois.map(PgLocationOfInterestRepository.mapToLocationOfInterest);
  }

  async getEnabledByUserId(userId: string): Promise<LocationOfInterest[]> {
    const lois = await this._client
      .selectFrom('proximity.locations_of_interest')
      .where('userId', '=', userId)
      .where('enabled', '=', true)
      .selectAll()
      .orderBy('createdAt', 'desc')
      .execute();

    return lois.map(PgLocationOfInterestRepository.mapToLocationOfInterest);
  }

  async update(
    loiId: string,
    updates: Partial<LocationOfInterest>,
  ): Promise<LocationOfInterest | null> {
    const updateData: any = {
      ...updates,
      updatedAt: new Date(),
    };
    
    // Handle location field specially for geography column
    if ('location' in updates) {
      updateData.location = updates.location != null ? sql`ST_GeogFromText(${updates.location})` : null;
    }
    
    const [updated] = await this._client
      .updateTable('proximity.locations_of_interest')
      .set(updateData)
      .where('loiId', '=', loiId)
      .returningAll()
      .execute();

    return updated != null ? PgLocationOfInterestRepository.mapToLocationOfInterest(updated) : null;
  }

  async delete(loiId: string): Promise<boolean> {
    const result = await this._client
      .deleteFrom('proximity.locations_of_interest')
      .where('loiId', '=', loiId)
      .execute();

    return result.length > 0;
  }

  private static mapToLocationOfInterest(
    data: Selectable<ProximityDatabase['proximity.locations_of_interest']>,
  ): LocationOfInterest {
    return {
      loiId: data.loiId,
      userId: data.userId,
      name: data.name,
      description: data.description ?? undefined,
      location: data.location,
      radiusMeters: data.radiusMeters,
      enabled: data.enabled,
      incidentCreationTimestamp: data.incidentCreationTimestamp ?? undefined,
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
    };
  }
}

export class PgReverseGeofenceIndexRepository implements IReverseGeofenceIndexRepository {
  private readonly _client: Kysely<ProximityDatabase>;

  constructor(client: Kysely<ProximityDatabase>) {
    this._client = client;
  }

  async create(
    rgi: Omit<ReverseGeofenceIndex, 'createdAt' | 'updatedAt'>,
  ): Promise<ReverseGeofenceIndex> {
    const [created] = await this._client
      .insertInto('proximity.reverse_geofence_index')
      .values({
        incidentId: rgi.incidentId,
        loiId: rgi.loiId,
        userId: rgi.userId,
        distanceMeters: rgi.distanceMeters,
        incidentCreationTimestamp: new Date(), // Use current timestamp for partitioning
      })
      .returningAll()
      .execute();

    return PgReverseGeofenceIndexRepository.mapToReverseGeofenceIndex(created);
  }

  async getByUserId(userId: string): Promise<ReverseGeofenceIndex[]> {
    const rgiEntries = await this._client
      .selectFrom('proximity.reverse_geofence_index')
      .where('userId', '=', userId)
      .selectAll()
      .orderBy('createdAt', 'desc')
      .execute();

    return rgiEntries.map(PgReverseGeofenceIndexRepository.mapToReverseGeofenceIndex);
  }

  async getByIncidentId(incidentId: string): Promise<ReverseGeofenceIndex[]> {
    const rgiEntries = await this._client
      .selectFrom('proximity.reverse_geofence_index')
      .where('incidentId', '=', incidentId)
      .selectAll()
      .orderBy('createdAt', 'desc')
      .execute();

    return rgiEntries.map(PgReverseGeofenceIndexRepository.mapToReverseGeofenceIndex);
  }

  async getByLoiId(loiId: string): Promise<ReverseGeofenceIndex[]> {
    const rgiEntries = await this._client
      .selectFrom('proximity.reverse_geofence_index')
      .where('loiId', '=', loiId)
      .selectAll()
      .orderBy('createdAt', 'desc')
      .execute();

    return rgiEntries.map(PgReverseGeofenceIndexRepository.mapToReverseGeofenceIndex);
  }

  async deleteByIncidentId(incidentId: string): Promise<number> {
    const result = await this._client
      .deleteFrom('proximity.reverse_geofence_index')
      .where('incidentId', '=', incidentId)
      .execute();

    return result.length;
  }

  async deleteByLoiId(loiId: string): Promise<number> {
    const result = await this._client
      .deleteFrom('proximity.reverse_geofence_index')
      .where('loiId', '=', loiId)
      .execute();

    return result.length;
  }

  async deleteByUserId(userId: string): Promise<number> {
    const result = await this._client
      .deleteFrom('proximity.reverse_geofence_index')
      .where('userId', '=', userId)
      .execute();

    return result.length;
  }

  private static mapToReverseGeofenceIndex(
    data: Selectable<ProximityDatabase['proximity.reverse_geofence_index']>,
  ): ReverseGeofenceIndex {
    return {
      incidentId: data.incidentId,
      loiId: data.loiId,
      userId: data.userId,
      distanceMeters: data.distanceMeters,
      createdAt: data.createdAt,
      updatedAt: data.createdAt, // RGI doesn't have updatedAt, use createdAt
    };
  }
}
