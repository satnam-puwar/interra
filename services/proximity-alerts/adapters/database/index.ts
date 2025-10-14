import { type Kysely, type Selectable, sql } from 'kysely';
import type {
  IIncidentRepository,
  ILocationOfInterestRepository,
  IReverseGeofenceIndexRepository,
  IUserPerimeterStateRepository,
  Incident,
  LocationOfInterest,
  ReverseGeofenceIndex,
  UserPerimeterState,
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
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const values: any = {
      tenantId: incident.tenantId,
      name: incident.name,
      description: incident.description ?? null,
      radiusMeters: incident.radiusMeters,
      status: incident.status,
      incidentCreationTimestamp: incident.incidentCreationTimestamp ?? new Date(),
      endedAt: incident.endedAt ?? null,
      metadata: incident.metadata ?? null,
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
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const updateData: any = {
      updatedAt: new Date(),
    };

    // Only include fields that are actually being updated
    if (updates.tenantId !== undefined) updateData.tenantId = updates.tenantId;
    if (updates.name !== undefined) updateData.name = updates.name;
    if (updates.description !== undefined) updateData.description = updates.description ?? null;
    if (updates.radiusMeters !== undefined) updateData.radiusMeters = updates.radiusMeters;
    if (updates.status !== undefined) updateData.status = updates.status;
    if (updates.incidentCreationTimestamp !== undefined)
      updateData.incidentCreationTimestamp = updates.incidentCreationTimestamp;
    if (updates.endedAt !== undefined) updateData.endedAt = updates.endedAt ?? null;
    if (updates.metadata !== undefined) updateData.metadata = updates.metadata ?? null;

    // Handle location field specially for geography column
    if ('location' in updates) {
      updateData.location =
        updates.location != null ? sql`ST_GeogFromText(${updates.location})` : null;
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
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const values: any = {
      userId: loi.userId,
      name: loi.name,
      description: loi.description ?? null,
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
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const updateData: any = {
      updatedAt: new Date(),
    };

    // Only include fields that are actually being updated
    if (updates.userId !== undefined) updateData.userId = updates.userId;
    if (updates.name !== undefined) updateData.name = updates.name;
    if (updates.description !== undefined) updateData.description = updates.description ?? null;
    if (updates.radiusMeters !== undefined) updateData.radiusMeters = updates.radiusMeters;
    if (updates.enabled !== undefined) updateData.enabled = updates.enabled;
    if (updates.incidentCreationTimestamp !== undefined)
      updateData.incidentCreationTimestamp = updates.incidentCreationTimestamp ?? null;

    // Handle location field specially for geography column
    if ('location' in updates) {
      updateData.location =
        updates.location != null ? sql`ST_GeogFromText(${updates.location})` : null;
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

export class PgUserPerimeterStateRepository implements IUserPerimeterStateRepository {
  private readonly _client: Kysely<ProximityDatabase>;

  constructor(client: Kysely<ProximityDatabase>) {
    this._client = client;
  }

  async getState(userId: string, incidentId: string): Promise<UserPerimeterState | null> {
    const state = await this._client
      .selectFrom('proximity.user_perimeter_state')
      .where('userId', '=', userId)
      .where('incidentId', '=', incidentId)
      .selectAll()
      .executeTakeFirst();

    return state != null ? PgUserPerimeterStateRepository.mapToUserPerimeterState(state) : null;
  }

  async upsertState(state: Partial<UserPerimeterState>): Promise<UserPerimeterState> {
    if (
      state.userId == null ||
      state.userId === '' ||
      state.incidentId == null ||
      state.incidentId === ''
    ) {
      throw new Error('userId and incidentId are required for upsertState');
    }

    const upsertData = {
      userId: state.userId,
      incidentId: state.incidentId,
      isInside: state.isInside ?? false,
      distanceMeters: state.distanceMeters ?? null,
      enteredAt: state.enteredAt ?? null,
      lastNotifiedAt: state.lastNotifiedAt ?? null,
      notificationCount: state.notificationCount ?? 0,
      updatedAt: new Date(),
    };

    const [upserted] = await this._client
      .insertInto('proximity.user_perimeter_state')
      .values(upsertData)
      .onConflict(oc =>
        oc.columns(['userId', 'incidentId']).doUpdateSet({
          isInside: upsertData.isInside,
          distanceMeters: upsertData.distanceMeters,
          enteredAt: upsertData.enteredAt,
          lastNotifiedAt: upsertData.lastNotifiedAt,
          notificationCount: upsertData.notificationCount,
          updatedAt: upsertData.updatedAt,
        }),
      )
      .returningAll()
      .execute();

    return PgUserPerimeterStateRepository.mapToUserPerimeterState(upserted);
  }

  async deleteState(userId: string, incidentId: string): Promise<boolean> {
    const result = await this._client
      .deleteFrom('proximity.user_perimeter_state')
      .where('userId', '=', userId)
      .where('incidentId', '=', incidentId)
      .execute();

    return result.length > 0;
  }

  async getActiveStatesForUser(userId: string): Promise<UserPerimeterState[]> {
    const states = await this._client
      .selectFrom('proximity.user_perimeter_state')
      .where('userId', '=', userId)
      .where('isInside', '=', true)
      .selectAll()
      .orderBy('updatedAt', 'desc')
      .execute();

    return states.map(PgUserPerimeterStateRepository.mapToUserPerimeterState);
  }

  private static mapToUserPerimeterState(
    data: Selectable<ProximityDatabase['proximity.user_perimeter_state']>,
  ): UserPerimeterState {
    return {
      userId: data.userId,
      incidentId: data.incidentId,
      isInside: data.isInside,
      distanceMeters: data.distanceMeters,
      enteredAt: data.enteredAt,
      lastNotifiedAt: data.lastNotifiedAt,
      notificationCount: data.notificationCount,
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
    };
  }
}
