import type { INotificationHistoryRepository } from '@domain/repositories';
import type { NotificationHistory } from '@domain/types/jobs';
import type { ProximityDatabase } from '@infrastructure/database';
import type { Kysely, Selectable, Insertable } from 'kysely';

export class PgNotificationHistoryRepository implements INotificationHistoryRepository {
  constructor(private readonly _client: Kysely<ProximityDatabase>) {}

  async create(history: NotificationHistory): Promise<void> {
    // id and createdAt are generated automatically by the database
    // Kysely's Insertable type requires all fields including Generated ones, but at runtime
    // Kysely accepts objects without Generated fields. This assertion is safe because we're
    // omitting only database-generated fields that Kysely will handle automatically.
    await this._client
      .insertInto('proximity.notification_history')
      .values({
        userId: history.userId,
        incidentId: history.incidentId,
        deliveredAt: new Date(history.deliveredAt),
        provider: history.provider,
        status: history.status,
        errorMessage: history.errorMessage ?? null,
        metadata: history.metadata ?? null,
      } as unknown as Insertable<ProximityDatabase['proximity.notification_history']>)
      .returningAll()
      .execute();
  }

  async get(userId: string, incidentId: string): Promise<NotificationHistory | null> {
    const row = await this._client
      .selectFrom('proximity.notification_history')
      .where('userId', '=', userId)
      .where('incidentId', '=', incidentId)
      .selectAll()
      .orderBy('deliveredAt', 'desc')
      .limit(1)
      .executeTakeFirst();
    return row != null ? PgNotificationHistoryRepository.mapToNotificationHistory(row) : null;
  }

  async exists(userId: string, incidentId: string): Promise<boolean> {
    const result = await this._client
      .selectFrom('proximity.notification_history')
      .select('id')
      .where('userId', '=', userId)
      .where('incidentId', '=', incidentId)
      .limit(1)
      .executeTakeFirst();
    return result != null;
  }

  private static mapToNotificationHistory(
    row: Selectable<ProximityDatabase['proximity.notification_history']>,
  ): NotificationHistory {
    const history: NotificationHistory = {
      id: row.id,
      userId: row.userId,
      incidentId: row.incidentId,
      deliveredAt: row.deliveredAt.toISOString(),
      provider: row.provider,
      status: row.status,
    };

    // Add optional fields if present
    if (row.errorMessage != null) {
      history.errorMessage = row.errorMessage;
    }
    if (row.metadata != null) {
      history.metadata = row.metadata;
    }

    return history;
  }
}
