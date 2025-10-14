export interface NotificationTransitionItem {
  userId: string;
  incidentId: string;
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
    for (const item of items) {
      const ok = await this.cosmosService.shouldEnqueue(item.userId, item.incidentId);
      if (!ok) {
        continue;
      }
      await this.cosmosService.enqueueNotification(
        item.userId,
        item.incidentId,
        item.notificationType,
      );
      enqueued += 1;
    }
    return { attempted: items.length, enqueued };
  }
}
