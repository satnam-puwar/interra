import type { NotificationHistory } from '@domain/types/jobs';

export interface INotificationHistoryRepository {
  create(history: NotificationHistory): Promise<void>;
  get(userId: string, incidentId: string): Promise<NotificationHistory | null>;
  exists(userId: string, incidentId: string): Promise<boolean>;
}
