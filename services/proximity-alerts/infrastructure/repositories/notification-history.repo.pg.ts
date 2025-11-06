import type { INotificationHistoryRepository } from '@domain/repositories';
import type { NotificationHistory } from '@domain/types/jobs';
import type { CosmosService } from '@infrastructure/services/cosmos.service';

export class CosmosNotificationHistoryRepository implements INotificationHistoryRepository {
  constructor(private readonly cosmos: CosmosService) {}

  async create(history: NotificationHistory): Promise<void> {
    const db = this.cosmos.getDatabase();
    await db.container<NotificationHistory>('notification_history').create(history);
  }

  async get(userId: string, incidentId: string): Promise<NotificationHistory | null> {
    const db = this.cosmos.getDatabase();
    const { resources } = await db.container<NotificationHistory>('notification_history').query({
      query: 'SELECT TOP 1 * FROM c WHERE c.userId = @userId AND c.incidentId = @incidentId',
      parameters: [
        { name: '@userId', value: userId },
        { name: '@incidentId', value: incidentId },
      ],
      maxItemCount: 1,
    });
    return resources.length > 0 ? (resources[0] as NotificationHistory) : null;
  }

  async exists(userId: string, incidentId: string): Promise<boolean> {
    const db = this.cosmos.getDatabase();
    const { resources } = await db.container<NotificationHistory>('notification_history').query({
      query: 'SELECT TOP 1 c.id FROM c WHERE c.userId = @userId AND c.incidentId = @incidentId',
      parameters: [
        { name: '@userId', value: userId },
        { name: '@incidentId', value: incidentId },
      ],
      maxItemCount: 1,
    });
    return (resources?.length ?? 0) > 0;
  }
}
