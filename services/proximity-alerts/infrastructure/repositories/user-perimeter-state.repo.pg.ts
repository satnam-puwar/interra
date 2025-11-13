import type { IUserPerimeterStateRepository } from '@domain/repositories';
import type {
  UpsertUserPerimeterStatePayload,
  UserPerimeterState,
} from '@domain/interfaces/user-perimeter-state.interface';
import type { ProximityDatabase } from '@infrastructure/database';
import { BadValueError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';
import { sql, type Kysely, type Selectable } from 'kysely';

export class PgUserPerimeterStateRepository implements IUserPerimeterStateRepository {
  private readonly _client: Kysely<ProximityDatabase>;

  constructor(client: Kysely<ProximityDatabase>) {
    this._client = client;
  }

  async getState(userId: UUID, incidentId: UUID): Promise<UserPerimeterState | null> {
    const state = await this._client
      .selectFrom('proximity.user_perimeter_state')
      .where('userId', '=', userId.attributes.value)
      .where('incidentId', '=', incidentId.attributes.value)
      .selectAll()
      .executeTakeFirst();
    return state != null ? PgUserPerimeterStateRepository.mapToUserPerimeterState(state) : null;
  }

  async upsertState(state: UpsertUserPerimeterStatePayload): Promise<UserPerimeterState> {
    if (state.userId == null || state.incidentId == null) {
      throw new BadValueError('userId and incidentId are required for upsertState');
    }
    const userIdValue = state.userId.attributes.value;
    const incidentIdValue = state.incidentId.attributes.value;
    const bump = !!state.bumpNotification;
    const now = state.now ?? new Date();
    // Detect explicit overrides, including explicit nulls
    const hasExplicitCount = Object.prototype.hasOwnProperty.call(state, 'notificationCount');
    const hasExplicitLast = Object.prototype.hasOwnProperty.call(state, 'lastNotifiedAt');
    const hasExplicitEntered = Object.prototype.hasOwnProperty.call(state, 'enteredAt');
    const explicitCount = hasExplicitCount ? state.notificationCount : undefined;
    const explicitLast = hasExplicitLast ? state.lastNotifiedAt : undefined;
    const explicitEntered = hasExplicitEntered ? state.enteredAt : undefined;
    const upsertData = {
      userId: userIdValue,
      incidentId: incidentIdValue,
      isInside: state.isInside,
      distanceMeters: state.distanceMeters,
      // Respect explicit null to clear enteredAt; otherwise leave null for insert
      enteredAt: hasExplicitEntered ? (explicitEntered ?? null) : null,
      lastNotifiedAt: hasExplicitLast ? (explicitLast ?? null) : bump ? now : null,
      notificationCount: hasExplicitCount ? (explicitCount ?? 0) : bump ? 1 : 0,
      updatedAt: now,
    };
    const [upserted] = await this._client
      .insertInto('proximity.user_perimeter_state')
      .values(upsertData)
      .onConflict(oc =>
        oc.columns(['userId', 'incidentId']).doUpdateSet({
          isInside: upsertData.isInside,
          distanceMeters: upsertData.distanceMeters,
          // If caller explicitly provided enteredAt (including null), use EXCLUDED to allow clearing.
          // Otherwise, preserve existing value when EXCLUDED.entered_at is null.
          enteredAt: hasExplicitEntered
            ? sql`EXCLUDED.entered_at`
            : sql`COALESCE(EXCLUDED.entered_at, "proximity"."user_perimeter_state".entered_at)`,
          lastNotifiedAt: hasExplicitLast
            ? sql`EXCLUDED.last_notified_at`
            : sql`CASE WHEN ${bump} THEN ${now} ELSE "proximity"."user_perimeter_state".last_notified_at END`,
          notificationCount: hasExplicitCount
            ? sql`EXCLUDED.notification_count`
            : sql`CASE WHEN ${bump} THEN COALESCE("proximity"."user_perimeter_state".notification_count, 0) + 1 ELSE "proximity"."user_perimeter_state".notification_count END`,
          updatedAt: sql`EXCLUDED.updated_at`,
        }),
      )
      .returningAll()
      .execute();
    return PgUserPerimeterStateRepository.mapToUserPerimeterState(upserted);
  }

  async deleteState(userId: UUID, incidentId: UUID): Promise<boolean> {
    const result = await this._client
      .deleteFrom('proximity.user_perimeter_state')
      .where('userId', '=', userId.attributes.value)
      .where('incidentId', '=', incidentId.attributes.value)
      .executeTakeFirst();
    return Number(result?.numDeletedRows ?? 0) > 0;
  }

  async getActiveStatesForUser(userId: UUID): Promise<UserPerimeterState[]> {
    const states = await this._client
      .selectFrom('proximity.user_perimeter_state')
      .where('userId', '=', userId.attributes.value)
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
      userId: new UUID(data.userId),
      incidentId: new UUID(data.incidentId),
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
