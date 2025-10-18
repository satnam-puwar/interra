import { type Kysely, type Selectable } from 'kysely';
import { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError } from '@intterra/errors';
import type { ProximityDatabase } from '../database/database.js';
import type {
  IUserPerimeterStateRepository,
  UserPerimeterState,
} from '../../domain/interfaces/user-perimeter-state.interface.js';

export class PgUserPerimeterStateRepository implements IUserPerimeterStateRepository {
  private readonly _client: Kysely<ProximityDatabase>;

  constructor(client: Kysely<ProximityDatabase>) {
    this._client = client;
  }

  async getState(userId: UUID, incidentId: UUID): Promise<UserPerimeterState | null> {
    const state = await this._client
      .selectFrom('proximity.user_perimeter_state')
      .where('userId', '=', userId.attributes.value as string)
      .where('incidentId', '=', incidentId.attributes.value as string)
      .selectAll()
      .executeTakeFirst();

    return state != null ? PgUserPerimeterStateRepository.mapToUserPerimeterState(state) : null;
  }

  async upsertState(state: Partial<UserPerimeterState>): Promise<UserPerimeterState> {
    if (state.userId == null || state.incidentId == null) {
      throw new BadValueError('userId and incidentId are required for upsertState');
    }

    const upsertData = {
      userId: (state.userId as UUID).attributes.value as string,
      incidentId: (state.incidentId as UUID).attributes.value as string,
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

  async deleteState(userId: UUID, incidentId: UUID): Promise<boolean> {
    const result = await this._client
      .deleteFrom('proximity.user_perimeter_state')
      .where('userId', '=', userId.attributes.value as string)
      .where('incidentId', '=', incidentId.attributes.value as string)
      .executeTakeFirst();

    // Rely on Kysely's DeleteResult
    return (
      Number((result as { numDeletedRows?: bigint | number } | undefined)?.numDeletedRows ?? 0) > 0
    );
  }

  async getActiveStatesForUser(userId: UUID): Promise<UserPerimeterState[]> {
    const states = await this._client
      .selectFrom('proximity.user_perimeter_state')
      .where('userId', '=', userId.attributes.value as string)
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
