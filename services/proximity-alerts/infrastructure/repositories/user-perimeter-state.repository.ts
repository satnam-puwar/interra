import type {
  IUserPerimeterStateRepository,
  UpsertUserPerimeterStatePayload,
  UserPerimeterState,
} from '@domain/interfaces';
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

    // Extract UUID values upfront
    const userIdValue = state.userId.attributes.value;
    const incidentIdValue = state.incidentId.attributes.value;

    // Handle notification logic
    const bump = !!state.bumpNotification;
    const now = state.now ?? new Date();
    const explicitCount = (state.notificationCount ?? null) as number | null;
    const explicitLast = (state.lastNotifiedAt ?? null) as Date | null;

    // Build clean upsert data object
    const upsertData = {
      userId: userIdValue,
      incidentId: incidentIdValue,
      isInside: state.isInside,
      distanceMeters: state.distanceMeters,
      // When null, preserve existing enteredAt on update via COALESCE
      enteredAt: state.enteredAt ?? null,
      // For insert path: explicit overrides take precedence; otherwise derive from bump
      lastNotifiedAt: explicitLast ?? (bump ? now : null),
      notificationCount: explicitCount ?? (bump ? 1 : 0),
      updatedAt: now,
    };

    const [upserted] = await this._client
      .insertInto('proximity.user_perimeter_state')
      .values(upsertData)
      .onConflict(oc =>
        oc.columns(['userId', 'incidentId']).doUpdateSet({
          isInside: upsertData.isInside,
          distanceMeters: upsertData.distanceMeters,
          enteredAt: sql`COALESCE(EXCLUDED.entered_at, "proximity"."user_perimeter_state".entered_at)`,
          lastNotifiedAt:
            explicitLast ??
            sql`CASE WHEN ${bump} THEN ${now} ELSE "proximity"."user_perimeter_state".last_notified_at END`,
          notificationCount:
            explicitCount ??
            sql`CASE WHEN ${bump} THEN COALESCE("proximity"."user_perimeter_state".notification_count, 0) + 1 ELSE "proximity"."user_perimeter_state".notification_count END`,
          updatedAt: sql`GREATEST(EXCLUDED.updated_at, "proximity"."user_perimeter_state".updated_at)`,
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

    // Rely on Kysely's DeleteResult
    return (
      Number((result as { numDeletedRows?: bigint | number } | undefined)?.numDeletedRows ?? 0) > 0
    );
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
