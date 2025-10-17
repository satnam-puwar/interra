import type { UUID } from '@intterra/shared-domain/value-objects';
export interface NotificationTransitionItem {
  userId: UUID;
  incidentId: UUID;
  notificationType: string;
}

export class NotificationQueueService {
  constructor(
    private readonly cosmosService: {
      shouldEnqueue: (userId: string, incidentId: string) => Promise<boolean>;
      enqueueNotification: (
        userId: string,
        incidentId: string,
        notificationType: string,
      ) => Promise<void>;
    },
  ) {}

  async enqueueTransitions(
    items: NotificationTransitionItem[],
  ): Promise<{ attempted: number; enqueued: number }> {
    let enqueued = 0;
    let failed = 0;
    for (const item of items) {
      const userIdStr = item.userId.attributes.value;
      const incidentIdStr = item.incidentId.attributes.value;
      try {
        const ok = await this.cosmosService.shouldEnqueue(userIdStr, incidentIdStr);
        if (!ok) {
          continue;
        }
        await this.cosmosService.enqueueNotification(
          userIdStr,
          incidentIdStr,
          item.notificationType,
        );
        enqueued += 1;
      } catch (error) {
        failed += 1;
        console.error('Failed to enqueue notification transition', {
          userId: userIdStr,
          incidentId: incidentIdStr,
          notificationType: item.notificationType,
          error,
        });
        // continue to next item
      }
    }
    if (failed > 0) {
      console.warn('Notification enqueue summary', {
        attempted: items.length,
        enqueued,
        failed,
      });
    }
    return { attempted: items.length, enqueued };
  }
}
