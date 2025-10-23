import type { UUID } from '@intterra/shared-domain/value-objects';

export interface NotificationTransitionItem {
  userId: UUID;
  incidentId: UUID;
  notificationType: string;
}

export interface INotificationQueueService {
  enqueueTransitions(
    items: NotificationTransitionItem[],
  ): Promise<{ attempted: number; enqueued: number }>;
}
